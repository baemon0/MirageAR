import { GLSL_COMMON_HEADER } from '../common';

export const MOONLIT_OCEAN_FRAGMENT = `
${GLSL_COMMON_HEADER}

float oceanWaveHeight(vec2 p) {
  float t = uTime;
  float h = 0.0;

  // Layered directional ocean swells with sharpened wave crests
  vec2 d1 = rot2(0.28) * p;
  float w1 = sin(d1.x * 0.42 + d1.y * 0.14 - t * 0.95);
  h += (pow(max(0.5 + 0.5 * w1, 0.0001), 1.65) - 0.45) * 0.62;

  vec2 d2 = rot2(-0.52) * p;
  float w2 = sin(d2.x * 0.68 - d2.y * 0.24 + t * 1.18);
  h += (pow(max(0.5 + 0.5 * w2, 0.0001), 1.55) - 0.45) * 0.36;

  vec2 d3 = rot2(1.08) * p;
  float w3 = sin(d3.x * 1.15 + t * 1.48);
  h += (0.5 + 0.5 * w3 - 0.5) * 0.18;

  vec2 d4 = rot2(-1.24) * p;
  float w4 = sin(d4.x * 1.85 - t * 1.82);
  h += w4 * 0.075;

  // Subtle cross-swell organic chop
  h += (fbm2(p * 0.28 + vec2(t * 0.18, -t * 0.12)) - 0.5) * 0.22;
  return h;
}

float oceanCapillary(vec2 p) {
  float t = uTime;
  vec2 p1 = rot2(0.35) * p * 2.4 + vec2(t * 0.65, -t * 0.32);
  vec2 p2 = rot2(-0.72) * p * 4.8 - vec2(t * 0.85, t * 0.48);
  float c1 = ridgedFbm2(p1) * 0.022;
  float c2 = noise2D(p2 * 1.7) * 0.011;
  return c1 + c2;
}

vec3 oceanNormal(vec2 p, float dist) {
  float eps = clamp(0.055 + dist * 0.0028, 0.055, 0.28);
  float hL = oceanWaveHeight(p - vec2(eps, 0.0));
  float hR = oceanWaveHeight(p + vec2(eps, 0.0));
  float hD = oceanWaveHeight(p - vec2(0.0, eps));
  float hU = oceanWaveHeight(p + vec2(0.0, eps));
  vec3 macroN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

  float capAtten = exp(-dist * 0.022);
  if (capAtten > 0.02) {
    float ce = 0.024;
    float cL = oceanCapillary(p - vec2(ce, 0.0));
    float cR = oceanCapillary(p + vec2(ce, 0.0));
    float cD = oceanCapillary(p - vec2(0.0, ce));
    float cU = oceanCapillary(p + vec2(0.0, ce));
    vec3 microN = normalize(vec3((cL - cR) * 1.8, 2.0 * ce, (cD - cU) * 1.8));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z) * 0.78), capAtten));
  }

  return macroN;
}

vec3 renderMoonlitSky(vec3 rd, vec3 moonDir, bool drawMoonDisc) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Clean midnight sky: deep sapphire horizon -> near-black polar zenith
  vec3 horizonCol = vec3(0.032, 0.068, 0.145);
  vec3 midSkyCol = vec3(0.012, 0.024, 0.062);
  vec3 zenithCol = vec3(0.003, 0.006, 0.016);

  vec3 sky = mix(horizonCol, midSkyCol, pow(max(h, 0.0001), 0.38));
  sky = mix(sky, zenithCol, pow(max(h, 0.0001), 0.85));

  float moonAmt = max(dot(rd, moonDir), 0.0001);

  // Crisp silver-blue lunar atmospheric corona
  sky += vec3(0.14, 0.22, 0.36) * pow(moonAmt, 9.0) * 0.45;
  sky += vec3(0.42, 0.54, 0.72) * pow(moonAmt, 54.0) * 0.55;

  // Crisp pinpoint night stars
  if (rd.y > 0.01) {
    vec3 p1 = rd * 175.0;
    vec3 id1 = floor(p1);
    vec3 f1 = fract(p1) - 0.5;
    vec3 rnd1 = hash33(id1);
    float star1 = smoothstep(0.10, 0.008, length(f1 - (rnd1 - 0.5) * 0.64)) * step(0.93, rnd1.x);
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.2 + rnd1.y * 2.4) + rnd1.z * 28.0);
    vec3 starTint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.94, 0.84), rnd1.y);
    float starHorizonFade = smoothstep(0.01, 0.22, rd.y) * (1.0 - smoothstep(0.985, 0.996, moonAmt));
    sky += starTint * star1 * twinkle * starHorizonFade * 1.15;
  }

  // Crisp silver glowing moon disc with procedural lunar maria & crater texture
  if (drawMoonDisc && moonAmt > 0.9965) {
    float moonRadius = 0.99835;
    float disc = smoothstep(moonRadius - 0.00035, moonRadius + 0.00025, moonAmt);
    if (disc > 0.001) {
      vec3 moonRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 moonUp = normalize(cross(moonDir, moonRight));
      vec2 moonLocal = vec2(dot(rd - moonDir, moonRight), dot(rd - moonDir, moonUp)) * 18.5;
      float r2 = dot(moonLocal, moonLocal);
      float limb = sqrt(max(1.0 - r2 * 0.82, 0.0001));
      float maria = fbm2(moonLocal * 2.8 + vec2(4.2, 1.7));
      float craters = ridgedFbm2(moonLocal * 6.5 + vec2(1.3, 5.1));
      float lunarAlbedo = mix(0.62, 1.04, smoothstep(0.32, 0.72, maria)) * (0.88 + 0.14 * craters);
      vec3 moonColor = vec3(1.55, 1.62, 1.74) * lunarAlbedo * (0.68 + 0.36 * limb);
      sky = mix(sky, moonColor, disc);
    }
  }

  // Thin dark-bellied night clouds gently silver-rimmed near the moon
  if (rd.y > 0.025) {
    vec2 cloudUv = rd.xz / max(rd.y + 0.16, 0.05) * 0.36 + vec2(uTime * 0.009, -uTime * 0.004);
    float c1 = fbm2(cloudUv * 2.2);
    float c2 = fbm2(cloudUv * 4.4 + vec2(3.1, 7.2));
    float density = smoothstep(0.50, 0.80, c1 * 0.75 + c2 * 0.25);
    float mask = density * smoothstep(0.025, 0.18, rd.y) * (1.0 - smoothstep(0.55, 0.94, rd.y));
    float silverEdge = smoothstep(0.46, 0.66, c1) * (1.0 - smoothstep(0.66, 0.84, c1));
    vec3 cloudDark = vec3(0.010, 0.016, 0.032);
    vec3 cloudSilver = vec3(0.68, 0.78, 0.94) * (0.18 + 1.45 * pow(moonAmt, 6.0));
    vec3 cloudCol = cloudDark + cloudSilver * (silverEdge * 1.15 + pow(moonAmt, 14.0) * 0.45);
    sky = mix(sky, cloudCol, mask * 0.72);
  }

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.08);

  // Camera smoothly hovers ~2.2m above the wave surface with gentle walking bob
  float surfHere = oceanWaveHeight(uCamPos.xz) * 0.45;
  vec3 ro = vec3(uCamPos.x, surfHere + 2.2 + uCamPos.y, uCamPos.z);

  vec3 moonDir = normalize(vec3(0.12, 0.21, 0.97));
  vec3 col = renderMoonlitSky(rd, moonDir, true);

  // Raymarch ocean surface when looking toward or below the horizon
  if (rd.y < 0.12) {
    float t = 0.25;
    float maxT = 155.0;
    bool hit = false;
    float prevT = t;

    for (int i = 0; i < 72; i++) {
      vec3 p = ro + rd * t;
      float h = p.y - oceanWaveHeight(p.xz);
      if (h < 0.012 * (1.0 + t * 0.025)) {
        float lo = prevT;
        float hi = t;
        for (int j = 0; j < 4; j++) {
          float mid = 0.5 * (lo + hi);
          vec3 mp = ro + rd * mid;
          if (mp.y - oceanWaveHeight(mp.xz) < 0.0) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        t = 0.5 * (lo + hi);
        hit = true;
        break;
      }
      prevT = t;
      t += max(h * 0.56, 0.08 + t * 0.019);
      if (t > maxT) {
        break;
      }
    }

    if (hit) {
      vec3 pos = ro + rd * t;
      vec3 n = oceanNormal(pos.xz, t);
      vec3 viewDir = -rd;

      // Deep midnight-indigo troughs vs crisp Fresnel sky reflection
      float ndotv = max(dot(n, viewDir), 0.0);
      float fresnel = 0.04 + 0.96 * pow(max(1.0 - ndotv, 0.0001), 4.6);

      vec3 reflDir = reflect(rd, n);
      reflDir.y = max(reflDir.y, 0.01);
      vec3 skyRefl = renderMoonlitSky(reflDir, moonDir, false);

      // Deep dark ocean body with subtle crest translucency
      float crestMask = smoothstep(-0.15, 0.55, pos.y);
      vec3 deepTrough = vec3(0.004, 0.011, 0.026);
      vec3 crestTint = vec3(0.014, 0.038, 0.072);
      vec3 waterBody = mix(deepTrough, crestTint, crestMask * (0.4 + 0.6 * max(dot(n, moonDir), 0.0)));

      vec3 surface = mix(waterBody, skyRefl * 1.15, fresnel);

      // Narrow, crisp, high-contrast sparkling silver moonlight path across wave crests
      vec3 halfVec = normalize(moonDir + viewDir);
      float ndoth = max(dot(n, halfVec), 0.0001);
      float tightSpec = pow(ndoth, 420.0) * 4.8;
      float broadShimmer = pow(ndoth, 68.0) * 0.55;
      float sparkleNoise = smoothstep(0.65, 0.98, noise2D(pos.xz * 5.2 + vec2(uTime * 0.7, -uTime * 0.4)));
      float glitter = pow(ndoth, 140.0) * sparkleNoise * 2.2;

      vec3 moonSpecColor = vec3(0.88, 0.94, 1.05);
      surface += moonSpecColor * (tightSpec + broadShimmer + glitter) * (0.35 + 0.65 * fresnel);

      // Clean horizon blend into deep midnight sapphire
      float horizonFog = 1.0 - exp(-pow(max(t * 0.0092, 0.0001), 1.55));
      vec3 horizonMist = vec3(0.028, 0.056, 0.118);
      col = mix(surface, horizonMist, clamp(horizonFog, 0.0, 0.96));
    }
  }

  col = postProcessColor(col, 1.08, 0.24, 1.12);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
