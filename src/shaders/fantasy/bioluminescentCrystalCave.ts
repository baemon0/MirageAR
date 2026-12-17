import { GLSL_COMMON_HEADER } from '../common';

export const BIOLUMINESCENT_CRYSTAL_CAVE_FRAGMENT = `
${GLSL_COMMON_HEADER}

float corridorCenterX(float z) {
  return sin(z * 0.14) * 1.45 + cos(z * 0.075) * 0.65;
}

float sdHexPrismCrystal(vec3 p, float radius, float height) {
  float taper = clamp(1.0 - smoothstep(height * 0.52, height, p.y) * 0.94, 0.06, 1.0);
  float r = radius * taper;
  vec2 q = abs(p.xz);
  float hex = max(q.x * 0.8660254 + q.y * 0.5, q.y) - r;
  float vertical = max(-p.y, p.y - height);
  return max(hex, vertical) * 0.85;
}

vec3 crystalPalette(float id) {
  float k = fract(id * 0.6180339);
  vec3 cyan = vec3(0.14, 0.96, 1.0);
  vec3 turquoise = vec3(0.08, 0.88, 0.74);
  vec3 amethyst = vec3(0.68, 0.36, 1.0);
  if (k < 0.36) {
    return mix(cyan, turquoise, k / 0.36);
  }
  if (k < 0.70) {
    return mix(turquoise, amethyst, (k - 0.36) / 0.34);
  }
  return mix(amethyst, cyan, (k - 0.70) / 0.30);
}

// Returns vec3(distance, matId [0=basalt rock, 1=crystal], crystalColorSeed)
vec3 mapCavern(vec3 p) {
  float cx = corridorCenterX(p.z);
  vec3 q = vec3(p.x - cx, p.y, p.z);

  vec2 tunnelVec = vec2(q.x / 3.9, (q.y - 0.45) / 2.75);
  float tunnelDist = 1.0 - length(tunnelVec);

  // Sculpted angular dark basalt ribs & crevices
  float rockLarge = ridgedFbm3(p * 0.28 + vec3(0.0, 2.1, 0.0)) - 0.48;
  float rockDetail = (noise3D(p * 1.45) - 0.5);
  float ribs = sin(p.z * 0.68 + rockLarge * 3.4) * 0.14;
  float dRock = tunnelDist * 2.95 + rockLarge * 1.18 + rockDetail * 0.24 + ribs;

  // Faceted crystal clusters growing from floor edges, walls, and vaulted ceiling
  float cellZ = 3.8;
  float iz = floor(p.z / cellZ);
  float lz = mod(p.z, cellZ) - 0.5 * cellZ;

  float sideSign = q.x >= 0.0 ? 1.0 : -1.0;
  float seedA = hash12(vec2(iz, sideSign * 3.7 + 11.1));
  float seedB = hash12(vec2(iz + 17.3, sideSign * 5.2 + 2.9));

  vec3 c1 = vec3(abs(q.x) - (2.12 + seedA * 0.55), q.y + 1.48, lz + (seedB - 0.5) * 1.4);
  vec3 c1a = c1;
  c1a.xy = rot2(0.28 + seedA * 0.22) * c1a.xy;
  c1a.yz = rot2((seedB - 0.5) * 0.35) * c1a.yz;
  float dCrys1a = sdHexPrismCrystal(c1a, 0.21 + seedA * 0.08, 1.42 + seedB * 0.95);

  vec3 c1b = c1 - vec3(0.25, -0.05, 0.24);
  c1b.xy = rot2(0.56 - seedB * 0.18) * c1b.xy;
  float dCrys1b = sdHexPrismCrystal(c1b, 0.14 + seedB * 0.05, 0.96 + seedA * 0.65);

  vec3 c2 = vec3(abs(q.x) - (1.82 + seedB * 0.65), -(q.y - 2.38), lz - (seedA - 0.5) * 1.5);
  c2.xy = rot2(0.32 + seedB * 0.25) * c2.xy;
  c2.yz = rot2((seedA - 0.5) * 0.3) * c2.yz;
  float dCrys2 = sdHexPrismCrystal(c2, 0.16 + seedA * 0.06, 1.08 + seedB * 0.72);

  float dCrys = min(min(dCrys1a, dCrys1b), dCrys2);
  float colorSeed = dCrys == dCrys2 ? seedB + 0.35 : seedA;

  if (dCrys < dRock) {
    return vec3(dCrys, 1.0, colorSeed);
  }
  return vec3(dRock, 0.0, colorSeed);
}

vec3 calcNormal(vec3 p) {
  float e = 0.012;
  vec3 n = vec3(
    mapCavern(p + vec3(e, 0.0, 0.0)).x - mapCavern(p - vec3(e, 0.0, 0.0)).x,
    mapCavern(p + vec3(0.0, e, 0.0)).x - mapCavern(p - vec3(0.0, e, 0.0)).x,
    mapCavern(p + vec3(0.0, 0.0, e)).x - mapCavern(p - vec3(0.0, 0.0, e)).x
  );
  return normalize(n + vec3(0.00001));
}

float calcCaveAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.08 + 0.18 * float(i);
    float d = mapCavern(p + n * h).x;
    occ += (h - d) * sca;
    sca *= 0.62;
  }
  return clamp(1.0 - 1.65 * occ, 0.14, 1.0);
}

vec3 waterNormal(vec2 p) {
  float t = uTime * 0.62;
  float eps = 0.05;
  float hC = (sin(p.x * 3.4 + t) * cos(p.y * 2.9 - t * 0.72) +
              sin((p.x * 5.6 - p.y * 4.8) + t * 1.1) * 0.45 +
              (noise2D(p * 2.8 + vec2(t * 0.24, -t * 0.16)) - 0.5) * 0.55) * 0.018;
  float hX = (sin((p.x + eps) * 3.4 + t) * cos(p.y * 2.9 - t * 0.72) +
              sin(((p.x + eps) * 5.6 - p.y * 4.8) + t * 1.1) * 0.45 +
              (noise2D((p + vec2(eps, 0.0)) * 2.8 + vec2(t * 0.24, -t * 0.16)) - 0.5) * 0.55) * 0.018;
  float hZ = (sin(p.x * 3.4 + t) * cos((p.y + eps) * 2.9 - t * 0.72) +
              sin((p.x * 5.6 - (p.y + eps) * 4.8) + t * 1.1) * 0.45 +
              (noise2D((p + vec2(0.0, eps)) * 2.8 + vec2(t * 0.24, -t * 0.16)) - 0.5) * 0.55) * 0.018;
  return normalize(vec3(hC - hX, eps, hC - hZ));
}

vec3 shadeHit(vec3 pos, vec3 rd, vec3 hitInfo) {
  vec3 n = calcNormal(pos);
  float matId = hitInfo.y;
  float seed = hitInfo.z;
  vec3 glowHue = crystalPalette(seed);

  float pulse = 0.88 + 0.12 * sin(uTime * 1.2 + pos.z * 0.65 + seed * 6.28);
  vec3 lightDir = normalize(vec3(-pos.x + corridorCenterX(pos.z), 0.38, 0.45));
  float diff = max(dot(n, lightDir), 0.0);
  float rim = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.2);

  if (matId > 0.5) {
    // Vivid faceted glowing crystals with crisp bright specular ridges
    vec3 halfV = normalize(lightDir - rd);
    float spec = pow(max(dot(n, halfV), 0.0001), 46.0);
    float facetHighlight = pow(max(abs(dot(n, normalize(vec3(0.4, 0.85, 0.3)))), 0.0001), 3.0);
    vec3 crystalCol = glowHue * (0.68 + 0.85 * facetHighlight) * pulse;
    crystalCol += mix(glowHue, vec3(0.98, 1.0, 1.0), 0.72) * (rim * 1.15 + spec * 1.65);
    return crystalCol * 1.48;
  }

  // Dark basalt cavern rock with crisp crevice AO so crystals pop vividly
  float ao = calcCaveAO(pos, n);
  float stoneTex = ridgedFbm3(pos * 1.9);
  vec3 basaltAlbedo = mix(vec3(0.016, 0.021, 0.032), vec3(0.048, 0.060, 0.084), stoneTex);

  float cellZ = floor(pos.z / 3.8);
  vec3 spillHue = crystalPalette(hash12(vec2(cellZ, 3.7 + 11.1)));
  float spill = exp(-abs(mod(pos.z, 3.8) - 1.9) * 0.72) * (0.25 + 0.75 * diff);

  vec3 halfV = normalize(lightDir - rd);
  float wetSpec = pow(max(dot(n, halfV), 0.0001), 34.0) * 0.62;

  vec3 litRock = basaltAlbedo * (0.20 + spill * spillHue * 2.2) * ao;
  litRock += spillHue * (rim * 0.22 + wetSpec * spill) * ao;
  return litRock;
}

vec3 floatingSpores(vec3 ro, vec3 rd, float maxDist) {
  vec3 spores = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float dSlice = 2.4 + fi * 3.1;
    if (dSlice > maxDist) {
      break;
    }
    vec3 sp = ro + rd * dSlice;
    sp.y -= uTime * (0.14 + fi * 0.03);
    sp.x += sin(uTime * 0.35 + fi * 2.1 + sp.z * 0.4) * 0.28;

    vec3 grid = floor(sp * 1.4);
    vec3 f = fract(sp * 1.4) - 0.5;
    vec3 rnd = hash33(grid + fi * 13.7);
    float dist = length(f - (rnd - 0.5) * 0.55);
    float glow = exp(-dist * dist * 62.0) * step(0.70, rnd.x);
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + rnd.y * 20.0);
    vec3 hue = crystalPalette(rnd.z);
    spores += hue * glow * twinkle * 0.58;
  }
  return spores;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float camZ = uCamPos.z;
  float centerX = corridorCenterX(camZ);
  float localOffsetX = clamp(uCamPos.x * 0.45, -1.35, 1.35);
  vec3 ro = vec3(centerX + localOffsetX, clamp(0.18 + uCamPos.y, -0.55, 1.15), camZ);

  float waterLevel = -1.35;
  float tWater = -1.0;
  if (rd.y < -0.002) {
    float candidate = (waterLevel - ro.y) / rd.y;
    if (candidate > 0.05 && candidate < 36.0) {
      tWater = candidate;
    }
  }

  float t = 0.05;
  float maxT = 34.0;
  vec3 hitInfo = vec3(10.0, 0.0, 0.0);
  bool hitSolid = false;
  vec3 volGlow = vec3(0.0);

  for (int i = 0; i < 66; i++) {
    vec3 p = ro + rd * t;
    vec3 res = mapCavern(p);

    if (res.y > 0.5) {
      float prox = exp(-max(res.x, 0.0) * 4.4);
      volGlow += crystalPalette(res.z) * prox * 0.020;
    }

    if (res.x < 0.011) {
      hitInfo = res;
      hitSolid = true;
      break;
    }
    t += clamp(res.x * 0.72, 0.038, 0.82);
    if (t > maxT) {
      break;
    }
  }

  // Deep dark indigo-teal cavern depth fog (restrained so foreground & midground pop sharply)
  vec3 fogTint = vec3(0.012, 0.032, 0.056);
  vec3 col = fogTint;
  float finalDist = maxT;

  if (tWater > 0.0 && (!hitSolid || tWater < t)) {
    finalDist = tWater;
    vec3 wPos = ro + rd * tWater;
    vec3 wNorm = waterNormal(wPos.xz);
    vec3 reflRd = reflect(rd, wNorm);
    reflRd.y = max(reflRd.y, 0.02);

    float rt = 0.08;
    vec3 rHit = vec3(10.0, 0.0, 0.0);
    bool rSolid = false;
    vec3 rGlow = vec3(0.0);

    for (int j = 0; j < 30; j++) {
      vec3 rp = wPos + reflRd * rt;
      vec3 rRes = mapCavern(rp);
      if (rRes.y > 0.5) {
        rGlow += crystalPalette(rRes.z) * exp(-max(rRes.x, 0.0) * 3.8) * 0.028;
      }
      if (rRes.x < 0.024) {
        rHit = rRes;
        rSolid = true;
        break;
      }
      rt += clamp(rRes.x * 0.80, 0.075, 1.1);
      if (rt > 24.0) {
        break;
      }
    }

    vec3 reflCol = fogTint;
    if (rSolid) {
      vec3 rPos = wPos + reflRd * rt;
      reflCol = shadeHit(rPos, reflRd, rHit);
      float rFog = 1.0 - exp(-rt * 0.062);
      reflCol = mix(reflCol, fogTint, clamp(rFog, 0.0, 1.0));
    }
    reflCol += rGlow;

    // Darker mirror-like underground water floor with high-contrast Fresnel crystal reflections
    float fresnel = 0.16 + 0.84 * pow(max(1.0 - max(dot(wNorm, -rd), 0.0), 0.0001), 3.4);
    vec3 deepPool = vec3(0.006, 0.016, 0.028);
    col = mix(deepPool, reflCol * 1.24, fresnel);

    float fogAmt = 1.0 - exp(-tWater * 0.048);
    col = mix(col, fogTint, clamp(fogAmt, 0.0, 1.0));
  } else if (hitSolid) {
    finalDist = t;
    vec3 pos = ro + rd * t;
    col = shadeHit(pos, rd, hitInfo);
    float fogAmt = 1.0 - exp(-t * 0.052);
    col = mix(col, fogTint, clamp(fogAmt, 0.0, 1.0));
  }

  col += volGlow * 0.78;
  col += floatingSpores(ro, rd, finalDist);

  col = postProcessColor(col, 1.12, 0.25, 1.16);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
