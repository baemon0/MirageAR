import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const BINARY_SUN_ALIEN_DUNES_FRAGMENT = `
${SPACE_GLSL_COMMON}

float alienDuneHeight(vec2 p) {
  vec2 warp = vec2(
    fbm2(p * 0.028 + vec2(5.1, 2.9)),
    fbm2(p * 0.028 + vec2(11.3, 8.4))
  );
  vec2 q = p + (warp - 0.5) * 13.0;

  // Sharp ~33-degree wind-carved dune slip-face crests
  vec2 d1 = rot2(0.48) * q;
  float wave1 = sin(d1.x * 0.145 + sin(d1.y * 0.06) * 1.45);
  float ridge1 = pow(max(1.0 - abs(wave1), 0.0001), 2.25) * 3.9;

  vec2 d2 = rot2(-0.66) * (q + vec2(9.0, -5.0));
  float wave2 = sin(d2.x * 0.088 + cos(d2.y * 0.048) * 1.1);
  float ridge2 = pow(max(1.0 - abs(wave2), 0.0001), 1.72) * 2.15;

  float swell = fbm2(p * 0.02) * 3.85;
  return ridge1 + ridge2 + swell - 3.6;
}

float alienRipples(vec2 p) {
  vec2 rp = rot2(0.52) * p;
  float w = noise2D(rp * 0.42) * 2.4;
  return (sin(rp.x * 15.5 + w) + sin(rp.x * 30.0 + w * 1.3) * 0.35) * 0.018;
}

vec3 alienDuneNormal(vec2 p, float dist) {
  float eps = clamp(0.045 + dist * 0.0035, 0.045, 0.30);
  float hL = alienDuneHeight(p - vec2(eps, 0.0));
  float hR = alienDuneHeight(p + vec2(eps, 0.0));
  float hD = alienDuneHeight(p - vec2(0.0, eps));
  float hU = alienDuneHeight(p + vec2(0.0, eps));
  vec3 macroN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

  float rippleAtten = exp(-dist * 0.036);
  if (rippleAtten > 0.02) {
    float re = 0.022;
    float rL = alienRipples(p - vec2(re, 0.0));
    float rR = alienRipples(p + vec2(re, 0.0));
    float rD = alienRipples(p - vec2(0.0, re));
    float rU = alienRipples(p + vec2(0.0, re));
    vec3 microN = normalize(vec3((rL - rR) * 1.7, 2.0 * re, (rD - rU) * 1.7));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z) * 0.72), rippleAtten));
  }
  return macroN;
}

float dualSunShadow(vec3 ro, vec3 sunDir) {
  float res = 1.0;
  float t = 0.55;
  for (int i = 0; i < 15; i++) {
    vec3 p = ro + sunDir * t;
    float h = p.y - alienDuneHeight(p.xz);
    res = min(res, 7.2 * h / max(t, 0.001));
    if (res < 0.015 || t > 46.0) {
      break;
    }
    t += clamp(h * 0.60, 0.44, 3.8);
  }
  return clamp(res, 0.0, 1.0);
}

vec3 renderBinarySky(vec3 rd, vec3 sunAmberDir, vec3 sunCyanDir) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Dual-radiance twilight gradient keeping upper zenith transparent for crisp stars
  vec3 horizonGlow = vec3(0.66, 0.28, 0.30);
  vec3 midDusk = vec3(0.16, 0.095, 0.24);
  vec3 zenithVoid = vec3(0.006, 0.016, 0.042);

  vec3 sky = mix(horizonGlow, midDusk, pow(max(h, 0.0001), 0.35));
  sky = mix(sky, zenithVoid, pow(max(h, 0.0001), 0.72));

  // Sharp upper-sky starfield & subtle Milky Way fading gracefully near dense horizon haze
  if (rd.y > 0.06) {
    float zenithVis = smoothstep(0.06, 0.38, rd.y);
    sky += (galacticPlaneBand(rd) + astronomicalStarfield(rd, 1.0, 0.08)) * zenithVis;
  }

  // Primary G-type cream-gold sun with physical Mie lobe via hgPhase()
  float cos1 = dot(rd, sunAmberDir);
  sky += vec3(1.15, 0.62, 0.24) * clamp(hgPhase(cos1, 0.68) * 0.32, 0.0, 0.95);
  sky += analyticAiryGlow(cos1, 56.0, vec3(1.38, 0.98, 0.48)) * 0.65;
  sky += vec3(2.45, 1.98, 1.25) * smoothstep(0.9980, 0.9990, cos1);

  // Companion smaller vivid pale cyan-blue star with its own Mie lobe via hgPhase()
  float cos2 = dot(rd, sunCyanDir);
  sky += vec3(0.22, 0.72, 1.24) * clamp(hgPhase(cos2, 0.74) * 0.28, 0.0, 0.85);
  sky += analyticAiryGlow(cos2, 72.0, vec3(0.55, 0.94, 1.42)) * 0.62;
  sky += vec3(1.65, 2.25, 2.65) * smoothstep(0.9991, 0.9996, cos2);

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float groundY = alienDuneHeight(uCamPos.xz);
  vec3 ro = vec3(uCamPos.x, groundY + 1.7 + uCamPos.y, uCamPos.z);

  vec3 sunAmberDir = normalize(vec3(-0.48, 0.19, 0.85));
  vec3 sunCyanDir = normalize(vec3(0.56, 0.26, 0.78));

  vec3 col = renderBinarySky(rd, sunAmberDir, sunCyanDir);

  float t = 0.08;
  float maxT = 135.0;
  bool hit = false;
  float prevT = t;

  for (int i = 0; i < 74; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - alienDuneHeight(p.xz);
    if (h < 0.012 * (1.0 + t * 0.028)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - alienDuneHeight(mp.xz) < 0.0) {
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
    t += max(h * 0.52, 0.075 + t * 0.016);
    if (t > maxT) {
      break;
    }
  }

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = alienDuneNormal(pos.xz, t);

    float diffAmber = max(dot(n, sunAmberDir), 0.0);
    float diffCyan = max(dot(n, sunCyanDir), 0.0);
    float shAmber = diffAmber > 0.01 ? dualSunShadow(pos + n * 0.08, sunAmberDir) : 0.0;
    float shCyan = diffCyan > 0.01 ? dualSunShadow(pos + n * 0.08, sunCyanDir) : 0.0;

    float hAvg = 0.5 * (
      alienDuneHeight(pos.xz + vec2(1.4, 0.0)) +
      alienDuneHeight(pos.xz - vec2(1.4, 0.0))
    );
    float ao = heightCreviceAO(pos.y, hAvg, 0.40);

    float grain = fbm2(pos.xz * 0.45);
    vec3 plumSand = mix(vec3(0.22, 0.11, 0.26), vec3(0.36, 0.17, 0.32), grain);
    vec3 velvetShadow = vec3(0.032, 0.018, 0.058);

    vec3 amberKey = vec3(1.56, 0.88, 0.38) * dirShadowContrast(diffAmber, shAmber);
    vec3 cyanKey = vec3(0.30, 0.90, 1.42) * dirShadowContrast(diffCyan, shCyan) * 0.86;
    vec3 troughAmbient = velvetShadow * (0.40 + 0.60 * max(n.y, 0.0)) * ao;

    vec3 surface = plumSand * (amberKey + cyanKey) + troughAmbient;

    if (t < 42.0) {
      vec3 viewDir = -rd;
      vec2 cell = floor(pos.xz * 30.0);
      vec2 rnd = hash22(cell);
      vec3 microN = normalize(n + vec3(rnd.x - 0.5, 0.10, rnd.y - 0.5) * 0.85);
      float mask = smoothstep(0.91, 0.996, hash12(cell + 5.7)) * (1.0 - smoothstep(12.0, 40.0, t));
      float glintA = pow(max(dot(microN, normalize(sunAmberDir + viewDir)), 0.0001), 62.0) * shAmber * diffAmber;
      float glintC = pow(max(dot(microN, normalize(sunCyanDir + viewDir)), 0.0001), 62.0) * shCyan * diffCyan;
      surface += vec3(2.15, 1.48, 0.76) * glintA * mask * 1.45;
      surface += vec3(0.76, 1.78, 2.30) * glintC * mask * 1.35;
    }

    float distFog = 1.0 - exp(-pow(max(t * 0.0095, 0.0001), 1.5));
    vec3 duskFog = mix(vec3(0.18, 0.10, 0.24), vec3(0.54, 0.30, 0.34), clamp(hgPhase(dot(rd, sunAmberDir), 0.6) * 0.22, 0.0, 0.65));
    col = mix(surface, duskFog, clamp(distFog * 0.85, 0.0, 0.85));
  }

  col = postProcessColor(col, 1.08, 0.24, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
