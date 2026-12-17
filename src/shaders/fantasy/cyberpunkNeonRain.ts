import { GLSL_COMMON_HEADER } from '../common';

export const CYBERPUNK_NEON_RAIN_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Domain-repeated futuristic obsidian glass canyon skyline flanking a wet reflective avenue
float cityBlockSDF(vec3 p, out vec3 blockInfo) {
  float streetHalfW = 4.6;
  float sideDist = abs(p.x) - streetHalfW;

  // Repeat skyscraper parcels along Z and step back into depth along X
  float cellZ = 7.4;
  float cellX = 6.8;
  float sideSign = p.x >= 0.0 ? 1.0 : -1.0;

  float iz = floor(p.z / cellZ);
  float ix = floor(max(sideDist, 0.0) / cellX);
  float seed = hash12(vec2(iz * 1.7 + sideSign * 11.3, ix * 3.1 + 5.7));
  float seed2 = hash12(vec2(iz * 4.3 + 2.1, ix * 7.9 + sideSign * 1.9));

  vec3 localP = vec3(
    max(sideDist, 0.0) - (ix + 0.5) * cellX,
    p.y,
    mod(p.z, cellZ) - 0.5 * cellZ
  );

  // If still inside the open avenue corridor, return distance to nearest curb building facade
  float bWidth = 2.6 + seed * 0.7;
  float bDepth = 2.7 + seed2 * 0.7;
  float bHeight = 14.0 + seed * 22.0 + ix * 4.5;

  if (sideDist < 0.0) {
    // Inside the street canyon: distance to building wall at streetHalfW
    vec2 q = vec2(abs(p.x) - (streetHalfW + bWidth + 0.35), abs(localP.z) - bDepth);
    vec2 d = abs(vec2(p.x, localP.z)) - vec2(streetHalfW, bDepth);
    float wallDist = max(-sideDist, abs(localP.z) - bDepth);
    blockInfo = vec3(seed, seed2, iz);
    return max(streetHalfW - abs(p.x), abs(localP.z) - bDepth);
  }

  vec3 d = abs(localP - vec3(0.0, bHeight * 0.5, 0.0)) - vec3(bWidth, bHeight * 0.5, bDepth);
  float distBox = length(max(d, vec3(0.0))) + min(max(d.x, max(d.y, d.z)), 0.0);

  blockInfo = vec3(seed, seed2, iz);
  return distBox;
}

vec3 neonAccentColor(float id) {
  float k = fract(id * 0.6180339);
  if (k < 0.38) {
    return vec3(0.14, 0.88, 1.05); // crisp cyan
  }
  if (k < 0.74) {
    return vec3(1.05, 0.22, 0.64); // electric magenta
  }
  return vec3(1.12, 0.68, 0.22); // soft warm amber
}

vec3 shadeBuildingFacade(vec3 pos, vec3 n, vec3 rd, vec3 blockInfo) {
  float seed = blockInfo.x;
  float seed2 = blockInfo.y;
  float iz = blockInfo.z;

  // Sleek dark obsidian glass & architectural concrete
  vec3 obsidian = vec3(0.015, 0.020, 0.032);
  vec3 glassPanel = vec3(0.028, 0.038, 0.058);

  // Geometric recessed window grid along architectural faces
  vec2 faceUv = abs(n.x) > 0.5 ? pos.zy : pos.xy;
  vec2 winGrid = fract(faceUv * vec2(1.45, 1.15));
  vec2 winCell = floor(faceUv * vec2(1.45, 1.15));
  float inFrame = step(0.14, winGrid.x) * step(winGrid.x, 0.86) * step(0.18, winGrid.y) * step(winGrid.y, 0.82);

  float litChance = hash12(winCell + vec2(iz * 3.1, seed * 17.0));
  float isLit = step(0.74, litChance) * inFrame;
  vec3 winTint = mix(vec3(0.32, 0.66, 0.84), vec3(0.92, 0.64, 0.34), step(0.88, litChance));

  // Crisp restrained vertical neon light strip along building corners
  float stripPos = abs(mod(pos.z, 7.4) - 3.7);
  float isStrip = smoothstep(0.18, 0.06, abs(stripPos - 2.4)) * step(0.28, seed2) * step(1.6, pos.y);
  vec3 stripHue = neonAccentColor(seed + seed2 * 2.1);

  float fresnel = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 4.0);
  vec3 col = mix(obsidian, glassPanel, inFrame);
  col += winTint * isLit * 0.55;
  col += stripHue * isStrip * 1.45;
  col += vec3(0.05, 0.08, 0.14) * fresnel;
  return col;
}

// Animated raindrop concentric ripple normal perturbation on wet asphalt
vec3 wetAsphaltNormal(vec2 p, float dist) {
  float atten = exp(-dist * 0.042);
  if (atten < 0.02) {
    return vec3(0.0, 1.0, 0.0);
  }
  float t = uTime;
  vec2 cell = floor(p * 1.6);
  vec2 f = fract(p * 1.6) - 0.5;
  vec2 rnd = hash22(cell);
  float phase = fract(t * 0.85 + rnd.x * 3.7);
  vec2 center = (rnd - 0.5) * 0.55;
  vec2 delta = f - center;
  float r = length(delta);
  float ring = sin((r - phase * 0.45) * 34.0) * exp(-r * 8.5) * (1.0 - phase) * step(0.45, rnd.y);

  // Subtle asphalt grain + puddle edge smoothness
  float puddle = smoothstep(0.36, 0.64, fbm2(p * 0.35));
  float grain = (noise2D(p * 16.0) - 0.5) * 0.015 * (1.0 - puddle);
  vec2 ringDir = r > 0.001 ? delta / r : vec2(0.0);
  vec3 n = normalize(vec3(ringDir.x * ring * 0.18 + grain, 1.0, ringDir.y * ring * 0.18 + grain));
  return normalize(mix(vec3(0.0, 1.0, 0.0), n, atten));
}

// Multi-plane diagonal falling rain streaks softly backlit near neon canyon glow
vec3 fallingRainLayer(vec2 uv, float scale, float speed, float seedOff) {
  vec2 p = uv * vec2(scale, scale * 0.20);
  p.x += uv.y * 0.42;
  p.y += uTime * speed;

  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 rnd = hash22(id + seedOff);
  float exists = step(0.66, rnd.x);
  float dx = abs(f.x - (rnd.y - 0.5) * 0.55);
  float dy = max(abs(f.y) - 0.24, 0.0);
  float streak = exp(-dx * dx * 260.0) * exp(-dy * dy * 38.0) * exists;
  return vec3(0.48, 0.72, 0.92) * streak;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Ground-following street camera (~1.7m height) gliding calmly along the wet avenue
  float streetX = clamp(uCamPos.x, -3.4, 3.4);
  vec3 ro = vec3(streetX, 1.7 + uCamPos.y, uCamPos.z);

  // Deep midnight indigo-charcoal sky backdrop
  float skyH = clamp(rd.y, 0.0, 1.0);
  vec3 skyCol = mix(vec3(0.024, 0.032, 0.068), vec3(0.004, 0.006, 0.015), pow(max(skyH, 0.0001), 0.55));
  vec3 col = skyCol;

  // Street floor plane at y = 0.0
  float tStreet = -1.0;
  if (rd.y < -0.002) {
    float cand = (0.0 - ro.y) / rd.y;
    if (cand > 0.05 && cand < 90.0) {
      tStreet = cand;
    }
  }

  // Primary raymarch against sleek skyscraper canyon
  float t = 0.08;
  float maxT = 76.0;
  bool hitCity = false;
  vec3 hitBlockInfo = vec3(0.0);

  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t;
    vec3 bInfo;
    float d = cityBlockSDF(p, bInfo);
    if (d < 0.016) {
      hitCity = true;
      hitBlockInfo = bInfo;
      break;
    }
    t += clamp(d * 0.78, 0.05, 1.35);
    if (t > maxT) {
      break;
    }
  }

  float finalDist = hitCity ? t : maxT;

  if (tStreet > 0.0 && (!hitCity || tStreet < t)) {
    finalDist = tStreet;
    vec3 sPos = ro + rd * tStreet;
    vec3 sNorm = wetAsphaltNormal(sPos.xz, tStreet);
    vec3 reflRd = reflect(rd, sNorm);
    reflRd.y = max(reflRd.y, 0.005);

    // Secondary trace along wet asphalt reflection ray for crisp stretched neon tower reflections
    float rt = 0.12;
    bool rHit = false;
    vec3 rBlock = vec3(0.0);
    for (int j = 0; j < 28; j++) {
      vec3 rp = sPos + reflRd * rt;
      float rdDist = cityBlockSDF(rp, rBlock);
      if (rdDist < 0.04) {
        rHit = true;
        break;
      }
      rt += clamp(rdDist * 0.85, 0.12, 1.85);
      if (rt > 48.0) {
        break;
      }
    }

    vec3 reflCol = skyCol;
    if (rHit) {
      vec3 rPos = sPos + reflRd * rt;
      float e = 0.04;
      vec3 tmp;
      vec3 rNorm = normalize(vec3(
        cityBlockSDF(rPos + vec3(e, 0.0, 0.0), tmp) - cityBlockSDF(rPos - vec3(e, 0.0, 0.0), tmp),
        0.0,
        cityBlockSDF(rPos + vec3(0.0, 0.0, e), tmp) - cityBlockSDF(rPos - vec3(0.0, 0.0, e), tmp)
      ) + vec3(0.0, 0.0001, 0.0));
      reflCol = shadeBuildingFacade(rPos, rNorm, reflRd, rBlock);
      float rFog = 1.0 - exp(-rt * 0.032);
      reflCol = mix(reflCol, vec3(0.018, 0.024, 0.048), clamp(rFog, 0.0, 1.0));
    }

    // Crisp dark puddle mask vs wet asphalt
    float puddle = smoothstep(0.32, 0.66, fbm2(sPos.xz * 0.35));
    float fresnel = (0.14 + 0.86 * pow(max(1.0 - max(dot(sNorm, -rd), 0.0), 0.0001), 3.4)) * (0.55 + 0.45 * puddle);
    vec3 darkAsphalt = vec3(0.009, 0.011, 0.018);

    // Subtle colored neon curb spill along street edges
    float curbSide = smoothstep(2.2, 4.5, abs(sPos.x));
    float zId = floor(sPos.z / 7.4);
    vec3 curbGlow = neonAccentColor(hash12(vec2(zId * 1.7 + (sPos.x >= 0.0 ? 11.3 : -11.3), 5.7))) * curbSide * 0.14;

    col = mix(darkAsphalt, reflCol * 1.15, fresnel) + curbGlow;

    float fogAmt = 1.0 - exp(-pow(max(tStreet * 0.022, 0.0001), 1.45));
    col = mix(col, vec3(0.018, 0.024, 0.052), clamp(fogAmt * 0.90, 0.0, 0.90));
  } else if (hitCity) {
    vec3 pos = ro + rd * t;
    float e = 0.02;
    vec3 tmp;
    vec3 n = normalize(vec3(
      cityBlockSDF(pos + vec3(e, 0.0, 0.0), tmp) - cityBlockSDF(pos - vec3(e, 0.0, 0.0), tmp),
      cityBlockSDF(pos + vec3(0.0, e, 0.0), tmp) - cityBlockSDF(pos - vec3(0.0, e, 0.0), tmp),
      cityBlockSDF(pos + vec3(0.0, 0.0, e), tmp) - cityBlockSDF(pos - vec3(0.0, 0.0, e), tmp)
    ) + vec3(0.00001));

    col = shadeBuildingFacade(pos, n, rd, hitBlockInfo);
    float fogAmt = 1.0 - exp(-pow(max(t * 0.022, 0.0001), 1.45));
    col = mix(col, vec3(0.018, 0.024, 0.052), clamp(fogAmt * 0.90, 0.0, 0.90));
  }

  // Subtle street-level steam mist drifting upward near lower canyon
  float steamNoise = fbm2(vec2(rd.x * 2.5 + uTime * 0.08, rd.y * 4.5 - uTime * 0.12));
  float lowSteam = exp(-max(rd.y + 0.15, 0.0) * 5.2) * smoothstep(0.45, 0.85, steamNoise) * smoothstep(4.0, 22.0, finalDist);
  col += vec3(0.08, 0.14, 0.24) * lowSteam * 0.22;

  // Multi-plane falling diagonal rain streaks softly backlit
  vec2 rUv = vUv + vec2(uCamYawPitch.x * 0.22, uCamYawPitch.y * 0.16);
  vec3 rain = vec3(0.0);
  rain += fallingRainLayer(rUv, 28.0, 2.4, 2.3) * 0.22;
  rain += fallingRainLayer(rUv + vec2(0.41, 0.17), 46.0, 3.3, 8.9) * 0.14;
  col += rain;

  col = postProcessColor(col, 1.08, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
