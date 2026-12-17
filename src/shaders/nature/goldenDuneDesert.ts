import { GLSL_COMMON_HEADER } from '../common';

export const GOLDEN_DUNE_DESERT_FRAGMENT = `
${GLSL_COMMON_HEADER}

float duneHeight(vec2 p) {
  // Subtle wind-swept coordinate warp for curving Sahara/Namib barchan ridges
  vec2 warp = vec2(
    fbm2(p * 0.026 + vec2(3.1, 7.4)),
    fbm2(p * 0.026 + vec2(14.8, 2.3))
  );
  vec2 q = p + (warp - 0.5) * 14.5;

  // Sharp wind-carved primary dune crests
  vec2 d1 = rot2(0.42) * q;
  float wave1 = sin(d1.x * 0.135 + sin(d1.y * 0.055) * 1.5);
  float ridge1 = 1.0 - abs(wave1);
  ridge1 = pow(max(ridge1, 0.0001), 1.85) * 3.9;

  // Secondary overlapping cross-dunes with crisp leeward drop-offs
  vec2 d2 = rot2(-0.58) * (q + vec2(11.0, -7.0));
  float wave2 = sin(d2.x * 0.078 + cos(d2.y * 0.044) * 1.15);
  float ridge2 = pow(max(1.0 - abs(wave2), 0.0001), 1.45) * 2.35;

  // Broad rolling desert swells
  float swell = fbm2(p * 0.017 + vec2(uSeed * 0.31, 4.2)) * 4.8;
  float medium = ridgedFbm2(p * 0.072 + vec2(1.7, 9.2)) * 0.65;

  return ridge1 + ridge2 + swell + medium - 4.4;
}

float sandRipples(vec2 p) {
  vec2 rp = rot2(0.54) * p;
  float warp = noise2D(rp * 0.38) * 2.6;
  float r1 = sin(rp.x * 13.5 + warp);
  float r2 = sin(rp.x * 26.0 + warp * 1.4 + rp.y * 1.2) * 0.38;
  float r3 = (noise2D(rp * 6.5) - 0.5) * 0.35;
  return (r1 + r2 + r3) * 0.020;
}

vec3 duneNormal(vec2 p, float dist) {
  float eps = clamp(0.05 + dist * 0.0035, 0.05, 0.30);
  float hL = duneHeight(p - vec2(eps, 0.0));
  float hR = duneHeight(p + vec2(eps, 0.0));
  float hD = duneHeight(p - vec2(0.0, eps));
  float hU = duneHeight(p + vec2(0.0, eps));
  vec3 macroN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

  // Crisp high-frequency wind-ripple micro-normals
  float rippleAtten = exp(-dist * 0.036);
  if (rippleAtten > 0.02) {
    float re = 0.022;
    float rL = sandRipples(p - vec2(re, 0.0));
    float rR = sandRipples(p + vec2(re, 0.0));
    float rD = sandRipples(p - vec2(0.0, re));
    float rU = sandRipples(p + vec2(0.0, re));
    vec3 microN = normalize(vec3((rL - rR) * 1.75, 2.0 * re, (rD - rU) * 1.75));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z) * 0.72), rippleAtten));
  }

  return macroN;
}

float softShadow(vec3 ro, vec3 sunDir) {
  float res = 1.0;
  float t = 0.55;
  for (int i = 0; i < 18; i++) {
    vec3 p = ro + sunDir * t;
    float h = p.y - duneHeight(p.xz);
    res = min(res, 7.5 * h / max(t, 0.001));
    if (res < 0.015 || t > 52.0) {
      break;
    }
    t += clamp(h * 0.62, 0.42, 3.8);
  }
  return clamp(res, 0.0, 1.0);
}

vec3 renderSky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Rich high-contrast golden hour sky: glowing amber-apricot horizon -> warm dusk -> deeper slate-cobalt zenith
  vec3 horizonCol = vec3(1.06, 0.54, 0.24);
  vec3 midSkyCol = vec3(0.56, 0.40, 0.44);
  vec3 zenithCol = vec3(0.08, 0.19, 0.40);

  vec3 sky = mix(horizonCol, midSkyCol, pow(max(h, 0.0001), 0.36));
  sky = mix(sky, zenithCol, pow(max(h, 0.0001), 0.72));

  // Crisp low sun disc and directional warm Mie scatter
  float sunAmt = max(dot(rd, sunDir), 0.0001);
  sky += vec3(1.12, 0.55, 0.20) * pow(sunAmt, 6.0) * 0.52;
  sky += vec3(1.25, 0.86, 0.46) * pow(sunAmt, 42.0) * 0.75;
  float sunDisc = smoothstep(0.9986, 0.9995, sunAmt);
  sky += vec3(2.2, 1.78, 1.15) * sunDisc;

  // Delicate dark-bellied high-altitude desert cirrus catching golden rims
  if (rd.y > 0.03) {
    vec2 cloudUv = rd.xz / max(rd.y + 0.18, 0.05) * 0.44 + vec2(uTime * 0.008, uTime * 0.004);
    float c = fbm2(cloudUv * 2.2);
    float cloudMask = smoothstep(0.54, 0.82, c) * smoothstep(0.03, 0.22, rd.y) * (1.0 - smoothstep(0.45, 0.88, rd.y));
    vec3 cloudShadow = vec3(0.28, 0.22, 0.28);
    vec3 cloudRim = vec3(1.18, 0.78, 0.46);
    vec3 cloudCol = mix(cloudShadow, cloudRim, pow(sunAmt, 2.5) * 0.85 + 0.15);
    sky = mix(sky, cloudCol, cloudMask * 0.36);
  }

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.08);

  // Ground-following camera height (~1.7m above dune terrain + gentle walking bob)
  float groundY = duneHeight(uCamPos.xz);
  vec3 ro = vec3(uCamPos.x, groundY + 1.7 + uCamPos.y, uCamPos.z);

  vec3 sunDir = normalize(vec3(0.56, 0.19, 0.80));
  vec3 skyCol = renderSky(rd, sunDir);
  vec3 col = skyCol;

  float t = 0.08;
  float maxT = 140.0;
  bool hit = false;
  float prevT = t;

  for (int i = 0; i < 80; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - duneHeight(p.xz);
    if (h < 0.011 * (1.0 + t * 0.028)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - duneHeight(mp.xz) < 0.0) {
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
    t += max(h * 0.52, 0.075 + t * 0.015);
    if (t > maxT) {
      break;
    }
  }

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = duneNormal(pos.xz, t);
    float diff = max(dot(n, sunDir), 0.0);
    float sh = diff > 0.01 ? softShadow(pos + n * 0.08, sunDir) : 0.0;
    float keyLight = dirShadowContrast(diff, sh);

    // Subtle trough AO for stronger ridge-to-trough depth
    float hC = pos.y;
    float hAvg = 0.5 * (duneHeight(pos.xz + vec2(1.4, 0.0)) + duneHeight(pos.xz - vec2(1.4, 0.0)));
    float ao = heightCreviceAO(hC, hAvg, 0.38);

    // High-contrast warm golden-sand vs deep burnt-ochre / sienna shadow slopes
    float grainTone = fbm2(pos.xz * 0.48);
    vec3 sandSun = mix(vec3(0.95, 0.61, 0.28), vec3(0.82, 0.46, 0.20), grainTone);
    vec3 sandShadow = vec3(0.16, 0.09, 0.08);

    float skyFill = clamp(0.5 + 0.5 * n.y, 0.0, 1.0);
    vec3 coolSkyAmbient = mix(vec3(0.16, 0.09, 0.08), vec3(0.16, 0.22, 0.34), skyFill) * 0.32 * ao;
    vec3 warmBounce = vec3(0.72, 0.34, 0.14) * max(dot(n, normalize(vec3(-sunDir.x, 0.18, -sunDir.z))), 0.0) * 0.14 * ao;

    vec3 surface =
      sandSun * (keyLight * vec3(1.52, 1.04, 0.58) + warmBounce) +
      mix(sandShadow, sandSun, 0.32) * coolSkyAmbient;

    // Crisp rim sheen on sunlit crests
    vec3 viewDir = -rd;
    vec3 halfVec = normalize(sunDir + viewDir);
    float fresnel = pow(max(1.0 - max(dot(n, viewDir), 0.0), 0.0001), 4.2);
    surface += vec3(1.15, 0.72, 0.34) * fresnel * (0.06 + 0.28 * sh * diff);

    // Crisp sparkling micro-facet quartz glints along lit crests
    if (t < 46.0 && keyLight > 0.14) {
      vec2 sparkleCell = floor(pos.xz * 32.0);
      vec2 rnd = hash22(sparkleCell);
      vec3 microN = normalize(n + vec3(rnd.x - 0.5, 0.10, rnd.y - 0.5) * 0.88);
      float glint = pow(max(dot(microN, halfVec), 0.0001), 64.0);
      float glintMask = smoothstep(0.91, 0.996, hash12(sparkleCell + 7.13));
      float sparkleFade = (1.0 - smoothstep(12.0, 44.0, t)) * keyLight;
      surface += vec3(2.1, 1.65, 1.02) * glint * glintMask * sparkleFade * 1.65;
    }

    // Restrained warm golden distance perspective preserving crisp far silhouettes
    float distFog = 1.0 - exp(-pow(max(t * 0.0095, 0.0001), 1.48));
    float sunScatter = pow(max(dot(rd, sunDir), 0.0001), 5.0);
    vec3 fogColor = mix(vec3(0.62, 0.40, 0.32), vec3(1.04, 0.62, 0.28), sunScatter * 0.78);

    col = mix(surface, fogColor, clamp(distFog * 0.88, 0.0, 0.88));
  } else {
    float haze = exp(-abs(rd.y) * 20.0);
    col = mix(col, vec3(0.96, 0.54, 0.24), haze * 0.20);
  }

  col = postProcessColor(col, 1.06, 0.22, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
