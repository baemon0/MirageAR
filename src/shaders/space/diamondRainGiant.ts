import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const DIAMOND_RAIN_GIANT_FRAGMENT = `
${SPACE_GLSL_COMMON}

float stormDeckHeight(vec2 p) {
  vec2 wind = vec2(uTime * 0.92, uTime * 0.26);
  vec2 q = p * 0.042 + wind * 0.042;
  float band = sin(p.y * 0.09 + fbm2(q * 1.6) * 3.4) * 1.65;
  float billows = fbm2(q * 2.2) * 2.95;
  float turrets = pow(max(ridgedFbm2(q * 3.6), 0.0001), 1.45) * 1.65;
  return -2.2 + band + billows + turrets;
}

vec3 stormDeckNormal(vec2 p, float dist) {
  float eps = clamp(0.22 + dist * 0.008, 0.22, 1.25);
  float hL = stormDeckHeight(p - vec2(eps, 0.0));
  float hR = stormDeckHeight(p + vec2(eps, 0.0));
  float hD = stormDeckHeight(p - vec2(0.0, eps));
  float hU = stormDeckHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

// Ultra-thin crystalline diamond streaks that flash bright white-cyan only at crisp specular glint angles
vec3 diamondRainLayer(vec2 uv, float scale, float speed, float seedOffset) {
  vec2 p = uv * vec2(scale, scale * 0.18);
  p.x += uv.y * 1.22;
  p.y += uTime * speed;

  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 rnd = hash22(id + seedOffset);

  float exists = step(0.72, rnd.x);
  float xOff = (rnd.y - 0.5) * 0.58;
  float streakLen = 0.20 + 0.18 * rnd.x;

  float dx = abs(f.x - xOff);
  float dy = max(abs(f.y) - streakLen, 0.0);
  float streak = exp(-dx * dx * 520.0) * exp(-dy * dy * 58.0) * exists;

  // Sharp momentary specular facet flash as falling diamond crystals rotate through glint angle
  float facetWave = sin(uTime * (9.5 + rnd.y * 11.0) + rnd.x * 42.0);
  float tumbleFlash = pow(max(facetWave, 0.0001), 10.0);
  float intensity = 0.12 + 1.85 * tumbleFlash;
  vec3 crystalTint = mix(vec3(0.45, 0.78, 1.05), vec3(1.28, 1.36, 1.45), tumbleFlash);
  return crystalTint * streak * intensity;
}

vec3 renderMethaneAtmosphere(vec3 rd) {
  float h = clamp(rd.y, -0.2, 1.0);

  // Deep methane-absorbed gas-giant atmosphere: cobalt, Prussian blue, midnight indigo
  vec3 midnightIndigo = vec3(0.004, 0.010, 0.034);
  vec3 prussianCobalt = vec3(0.016, 0.044, 0.125);
  vec3 icyHorizonBand = vec3(0.18, 0.44, 0.72);

  float horizonGlow = exp(-abs(rd.y - 0.015) * 16.0);
  vec3 sky = mix(prussianCobalt, midnightIndigo, pow(max(clamp(h, 0.0, 1.0), 0.0001), 0.52));
  sky += icyHorizonBand * horizonGlow * 0.52;

  // Towering upper stacked dark methane storm bands overhead
  if (rd.y > 0.015) {
    vec2 cuv = rd.xz / max(rd.y + 0.18, 0.06) * 0.34 + vec2(uTime * 0.022, uTime * 0.006);
    float band = fbm2(cuv * vec2(1.1, 3.0));
    float mask = smoothstep(0.36, 0.82, band) * smoothstep(0.015, 0.22, rd.y);
    sky = mix(sky, vec3(0.004, 0.010, 0.028), mask * 0.88);
  }

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float hoverBob = sin(uTime * 0.45) * 0.18;
  vec3 ro = vec3(uCamPos.x, max(3.6 + uCamPos.y + hoverBob, 1.2), uCamPos.z);

  vec3 col = renderMethaneAtmosphere(rd);

  // Brief asynchronous internal sub-cloud lightning bursts (no cartoonish continuous blobs)
  float cycleA = fract(uTime * 0.23);
  float cycleB = fract(uTime * 0.17 + 0.47);
  float flashA = exp(-abs(cycleA - 0.12) * 58.0) + exp(-abs(cycleA - 0.17) * 72.0) * 0.65;
  float flashB = exp(-abs(cycleB - 0.24) * 64.0);

  float slotA = floor(uTime * 0.23);
  float slotB = floor(uTime * 0.17 + 0.47);
  vec2 boltPosA = (hash22(vec2(slotA, 3.7)) - 0.5) * vec2(52.0, 52.0) + vec2(0.0, 26.0);
  vec2 boltPosB = (hash22(vec2(slotB, 9.1)) - 0.5) * vec2(56.0, 56.0) + vec2(0.0, -24.0);

  if (rd.y < 0.10) {
    float t = 0.6;
    float maxT = 130.0;
    bool hitDeck = false;
    float prevT = t;

    for (int i = 0; i < 62; i++) {
      vec3 p = ro + rd * t;
      float h = p.y - stormDeckHeight(p.xz);
      if (h < 0.04 * (1.0 + t * 0.025)) {
        float lo = prevT;
        float hi = t;
        for (int j = 0; j < 3; j++) {
          float mid = 0.5 * (lo + hi);
          vec3 mp = ro + rd * mid;
          if (mp.y - stormDeckHeight(mp.xz) < 0.0) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        t = 0.5 * (lo + hi);
        hitDeck = true;
        break;
      }
      prevT = t;
      t += max(h * 0.52, 0.18 + t * 0.024);
      if (t > maxT) {
        break;
      }
    }

    if (hitDeck) {
      vec3 pos = ro + rd * t;
      vec3 n = stormDeckNormal(pos.xz, t);

      vec3 rimDir = normalize(vec3(0.35, 0.32, 0.88));
      float rimLit = max(dot(n, rimDir), 0.0);
      float valleyDepth = smoothstep(-2.4, 2.2, pos.y);

      vec3 darkValley = vec3(0.005, 0.012, 0.036);
      vec3 prussianDeck = vec3(0.018, 0.054, 0.145);
      vec3 cobaltCrest = vec3(0.12, 0.34, 0.58);

      vec3 cloudCol = mix(darkValley, prussianDeck, valleyDepth);
      cloudCol = mix(cloudCol, cobaltCrest, pow(max(rimLit, 0.0001), 1.45) * (0.30 + 0.70 * valleyDepth));

      // Multi-scattered internal sub-cloud lightning softly illuminating cloud interiors from deep beneath
      float distA = length(pos.xz - uCamPos.xz - boltPosA);
      float distB = length(pos.xz - uCamPos.xz - boltPosB);
      float thinCloudSpreadA = exp(-distA * 0.068) * (0.35 + 0.65 * (1.0 - valleyDepth));
      float thinCloudSpreadB = exp(-distB * 0.068) * (0.35 + 0.65 * (1.0 - valleyDepth));
      cloudCol += vec3(0.38, 0.68, 1.38) * thinCloudSpreadA * flashA * 1.45;
      cloudCol += vec3(0.58, 0.44, 1.38) * thinCloudSpreadB * flashB * 1.35;

      float horizonFog = 1.0 - exp(-pow(max(t * 0.0095, 0.0001), 1.5));
      col = mix(cloudCol, vec3(0.075, 0.18, 0.36), clamp(horizonFog * 0.88, 0.0, 0.88));
    }
  }

  // 3 parallax depth planes of ultra-thin falling crystalline diamond streaks
  vec2 rainUv = vUv + vec2(uCamYawPitch.x * 0.24, uCamYawPitch.y * 0.18);
  vec3 rain = vec3(0.0);
  rain += diamondRainLayer(rainUv, 28.0, 2.7, 1.7) * 0.88;
  rain += diamondRainLayer(rainUv + vec2(0.37, 0.19), 46.0, 4.0, 7.3) * 0.60;
  rain += diamondRainLayer(rainUv - vec2(0.21, 0.43), 72.0, 5.4, 13.9) * 0.38;

  col += rain;
  col = postProcessColor(col, 1.08, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
