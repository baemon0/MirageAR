import { GLSL_COMMON_HEADER } from '../common';

export const INFINITE_FRACTAL_VOID_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Lightweight mobile-smooth KIFS sacred architectural fractal chamber (7 folds + safe DE clamp)
// Returns vec2(distance, orbitTrapEnergy)
vec2 mapSacredFractal(vec3 p) {
  // Keep an open central sanctuary corridor along Z so flying feels vast & unobstructed
  vec3 q = p;
  q.z = mod(q.z + 4.0, 8.0) - 4.0;
  q.y -= 0.4;

  // Gentle breathing architectural resonance
  float morph = 0.045 * sin(uTime * 0.22);
  float scale = 1.88 + morph;
  vec3 offset = vec3(1.18, 1.08, 0.96);

  vec3 z = q;
  float trap = 1e6;
  float dr = 1.0;

  for (int i = 0; i < 7; i++) {
    // Box & octa-fold symmetry creating soaring ornate archways & brass pillars
    z.xy = abs(z.xy);
    if (z.x < z.y) {
      z.xy = z.yx;
    }
    z.z = abs(z.z);
    if (z.x < z.z) {
      z.xz = z.zx;
    }

    z = z * scale - offset * (scale - 1.0);
    dr = dr * scale + 1.0;

    // Track inner energy recess trap near golden structural seams
    trap = min(trap, length(z.xz - vec2(0.45, 0.45)));
    if (dot(z, z) > 36.0) {
      break;
    }
  }

  float de = (length(z) - 1.35) / max(dr, 1.0);
  // Smoothly carve central corridor clearance so camera never gets trapped inside geometry
  float corridorClear = 1.15 - length(q.xy);
  float finalDist = max(de, corridorClear);

  return vec2(clamp(finalDist, -0.5, 4.0), clamp(trap, 0.0, 2.0));
}

vec3 calcFractalNormal(vec3 p) {
  float e = 0.008;
  vec3 n = vec3(
    mapSacredFractal(p + vec3(e, 0.0, 0.0)).x - mapSacredFractal(p - vec3(e, 0.0, 0.0)).x,
    mapSacredFractal(p + vec3(0.0, e, 0.0)).x - mapSacredFractal(p - vec3(0.0, e, 0.0)).x,
    mapSacredFractal(p + vec3(0.0, 0.0, e)).x - mapSacredFractal(p - vec3(0.0, 0.0, e)).x
  );
  return normalize(n + vec3(0.0, 0.0, 1e-5));
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.05);

  // Smooth gliding flight along the infinite fractal corridor
  vec3 ro = vec3(
    clamp(uCamPos.x * 0.35, -0.65, 0.65),
    clamp(0.4 + uCamPos.y * 0.35, -0.35, 1.15),
    uCamPos.z
  );

  float t = 0.04;
  float maxT = 26.0;
  bool hit = false;
  float trapVal = 1.0;
  int stepsUsed = 0;

  for (int i = 0; i < 64; i++) {
    stepsUsed = i;
    vec3 p = ro + rd * t;
    vec2 res = mapSacredFractal(p);
    if (res.x < 0.006 * (1.0 + t * 0.04)) {
      hit = true;
      trapVal = res.y;
      break;
    }
    t += clamp(res.x * 0.72, 0.015, 0.55);
    if (t > maxT) {
      break;
    }
  }

  // Deep abyssal slate-black cathedral void depth
  vec3 voidAbyss = vec3(0.008, 0.014, 0.024);
  vec3 col = voidAbyss;

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = calcFractalNormal(pos);

    // Crevice ambient occlusion baked cleanly from step count + orbit trap
    float stepAO = 1.0 - float(stepsUsed) / 64.0;
    float ao = clamp(pow(max(stepAO, 0.0001), 1.35) * 1.35, 0.12, 1.0);

    vec3 keyDir = normalize(vec3(0.35, 0.78, 0.52));
    float diff = max(dot(n, keyDir), 0.0);
    float rim = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.4);
    vec3 halfV = normalize(keyDir - rd);
    float spec = pow(max(dot(n, halfV), 0.0001), 32.0);

    // Chamfered gold/bronze brass columns vs dark obsidian stone & turquoise energy seams
    float brassMask = smoothstep(0.18, 0.58, trapVal);
    float energySeam = exp(-trapVal * 7.5) * (0.82 + 0.18 * sin(uTime * 1.1 + pos.z * 0.8));

    vec3 darkStone = vec3(0.032, 0.038, 0.052);
    vec3 bronzeBrass = vec3(0.68, 0.48, 0.22);
    vec3 albedo = mix(darkStone, bronzeBrass, brassMask);

    vec3 keyLight = vec3(1.42, 1.12, 0.74) * diff;
    vec3 coolBounce = vec3(0.06, 0.18, 0.24) * (0.35 + 0.65 * max(n.y, 0.0));
    vec3 turquoiseEnergy = vec3(0.14, 0.92, 0.96) * energySeam * 1.55;

    vec3 surface = albedo * (keyLight + coolBounce) * ao;
    surface += vec3(1.25, 0.92, 0.48) * (spec * 0.68 + rim * 0.42) * ao;
    surface += turquoiseEnergy;

    float depthFog = 1.0 - exp(-pow(max(t * 0.072, 0.0001), 1.4));
    col = mix(surface, voidAbyss, clamp(depthFog, 0.0, 0.96));
  }

  // Quiet volumetric golden dust specks drifting in sanctuary shafts
  for (int d = 0; d < 3; d++) {
    float fd = float(d);
    float dSlice = 1.8 + fd * 2.8;
    if (dSlice > (hit ? t : maxT)) {
      break;
    }
    vec3 dp = ro + rd * dSlice;
    dp.y -= uTime * (0.06 + fd * 0.02);
    dp.x += sin(uTime * 0.24 + fd * 2.1 + dp.z * 0.4) * 0.18;

    vec3 cell = floor(dp * 1.9);
    vec3 f = fract(dp * 1.9) - 0.5;
    vec3 rnd = hash33(cell + fd * 13.7);
    float dist = length(f - (rnd - 0.5) * 0.56);
    float speck = exp(-dist * dist * 88.0) * step(0.80, rnd.x);
    col += mix(vec3(1.45, 1.12, 0.54), vec3(0.35, 0.94, 0.98), rnd.z * 0.35) * speck * 0.55;
  }

  col = postProcessColor(col, 1.10, 0.24, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
