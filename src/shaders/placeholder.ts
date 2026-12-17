import { GLSL_COMMON_HEADER } from './common';

export const PLACEHOLDER_WORLD_FRAGMENT = `
${GLSL_COMMON_HEADER}

vec3 hueToDeepColor(float h, float sat, float val) {
  vec3 k = vec3(1.0, 2.0 / 3.0, 1.0 / 3.0);
  vec3 p = abs(fract(vec3(h) + k) * 6.0 - 3.0);
  vec3 rgb = mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), sat);
  return rgb * val;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.05);

  // Rich deep twilight / nebula palette uniquely seeded per preview world
  float baseHue = fract(uSeed * 0.197);
  float compHue = fract(baseHue + 0.11);
  float accentHue = fract(baseHue + 0.54);

  vec3 zenithCol = hueToDeepColor(baseHue, 0.56, 0.075);
  vec3 horizonCol = hueToDeepColor(compHue, 0.50, 0.28);
  vec3 nadirCol = hueToDeepColor(baseHue, 0.62, 0.045);
  vec3 mistAccent = hueToDeepColor(accentHue, 0.48, 0.58);

  float elev = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(nadirCol, horizonCol, smoothstep(0.24, 0.50, elev));
  col = mix(col, zenithCol, smoothstep(0.50, 0.88, elev));

  // Sculpted twilight nebula wisps responsive to walking & looking
  vec2 driftUv = vec2(atan(rd.x, rd.z) * 1.45, rd.y * 3.4) + uCamPos.xz * 0.06;
  float mistA = ridgedFbm2(driftUv * 1.55 + vec2(uTime * 0.04, -uTime * 0.025) + uSeed);
  float mistB = fbm2(driftUv * 2.8 - vec2(uTime * 0.035, uTime * 0.02) + uSeed * 1.7);

  float horizonBand = exp(-abs(rd.y) * 6.4);
  col += mistAccent * smoothstep(0.38, 0.88, mistA) * (0.24 + horizonBand * 0.26);
  col += mix(horizonCol, mistAccent, 0.6) * smoothstep(0.55, 0.92, mistB) * horizonBand * 0.28;

  // Crisp subtle pinpoint background stars in upper sky
  if (rd.y > -0.1) {
    vec3 spStar = rd * 165.0 + vec3(uSeed * 4.3);
    vec3 sid = floor(spStar);
    vec3 sf = fract(spStar) - 0.5;
    vec3 sr = hash33(sid);
    float star = smoothstep(0.11, 0.01, length(sf - (sr - 0.5) * 0.62)) * step(0.945, sr.x);
    col += vec3(0.86, 0.92, 1.0) * star * smoothstep(-0.08, 0.25, rd.y) * 0.72;
  }

  // Delicate crisp luminous drifting dust motes in 3D parallax layers
  vec3 dust = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float depth = 2.6 + fi * 2.4;
    vec3 sp = uCamPos * 0.35 + rd * depth;
    sp.y -= uTime * (0.09 + fi * 0.025);
    sp.x += sin(uTime * 0.25 + fi * 1.9 + sp.z * 0.3) * 0.24;

    vec3 cell = floor(sp * 1.75);
    vec3 f = fract(sp * 1.75) - 0.5;
    vec3 rnd = hash33(cell + uSeed * 3.1 + fi * 7.7);
    float d = length(f - (rnd - 0.5) * 0.56);
    float mote = exp(-d * d * 78.0) * step(0.78, rnd.x);
    float pulse = 0.60 + 0.40 * sin(uTime * 1.4 + rnd.y * 18.0);
    dust += mix(vec3(0.94, 0.96, 1.0), mistAccent, 0.42) * mote * pulse * (0.48 - fi * 0.09);
  }

  col += dust;
  col = postProcessColor(col, 1.08, 0.22, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
