import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const MARS_DUST_CANYON_FRAGMENT = `
${SPACE_GLSL_COMMON}

float canyonCenterX(float z) {
  return sin(z * 0.055) * 6.5 + cos(z * 0.028) * 3.8;
}

// Stratified sedimentary cliffs with hard caprock ledges, loose talus scree aprons, and dark basaltic floor dunes
float marsCanyonHeight(vec2 p) {
  float cx = canyonCenterX(p.y);
  float distFromCenter = abs(p.x - cx);

  float valleyProfile = smoothstep(3.8, 17.5, distFromCenter);
  float talusApron = smoothstep(3.6, 8.8, distFromCenter) * (1.0 - smoothstep(8.8, 15.0, distFromCenter)) * 1.85;

  // Hard stepped sedimentary caprock ledges
  float rawCliff = ridgedFbm2(p * 0.034 + vec2(3.2, 8.7));
  float caprockSteps = floor(valleyProfile * 4.5) * 0.16 + valleyProfile * 0.84;
  float cliffs = rawCliff * 14.5 * caprockSteps;
  float strataBench = sin((valleyProfile * 13.0 + rawCliff * 4.5)) * 0.48 * valleyProfile;

  // Dark basaltic barchan sand ripples on the canyon floor
  vec2 duneP = rot2(0.45) * p;
  float basaltDunes = pow(max(1.0 - abs(sin(duneP.x * 0.22 + fbm2(p * 0.08) * 2.2)), 0.0001), 1.6) * 0.72 * (1.0 - valleyProfile);
  float screeGrit = ridgedFbm2(p * 0.55) * 0.26;

  return valleyProfile * 12.2 + talusApron + cliffs + strataBench + basaltDunes + screeGrit - 2.2;
}

vec3 marsNormal(vec2 p, float dist) {
  float eps = clamp(0.055 + dist * 0.0038, 0.055, 0.40);
  float hL = marsCanyonHeight(p - vec2(eps, 0.0));
  float hR = marsCanyonHeight(p + vec2(eps, 0.0));
  float hD = marsCanyonHeight(p - vec2(0.0, eps));
  float hU = marsCanyonHeight(p + vec2(0.0, eps));
  vec3 macroN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

  float microAtten = exp(-dist * 0.035);
  if (microAtten > 0.02) {
    float me = 0.026;
    float sL = ridgedFbm2((p - vec2(me, 0.0)) * 3.8);
    float sR = ridgedFbm2((p + vec2(me, 0.0)) * 3.8);
    float sD = ridgedFbm2((p - vec2(0.0, me)) * 3.8);
    float sU = ridgedFbm2((p + vec2(0.0, me)) * 3.8);
    vec3 microN = normalize(vec3((sL - sR) * 0.42, 2.0 * me, (sD - sU) * 0.42));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z)), microAtten));
  }
  return macroN;
}

float marsSoftShadow(vec3 ro, vec3 sunDir) {
  float res = 1.0;
  float t = 0.55;
  for (int i = 0; i < 16; i++) {
    vec3 p = ro + sunDir * t;
    float h = p.y - marsCanyonHeight(p.xz);
    res = min(res, 7.2 * h / max(t, 0.001));
    if (res < 0.015 || t > 52.0) {
      break;
    }
    t += clamp(h * 0.58, 0.42, 4.0);
  }
  return clamp(res, 0.0, 1.0);
}

// Physically inspired Martian sky: iron-oxide butterscotch dust away from sun + cool pale ice-blue forward-scattered aureole around 0.65x sun
vec3 renderMartianSky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);
  float cosSun = dot(rd, sunDir);

  vec3 butterscotch = vec3(0.68, 0.36, 0.19);
  vec3 dustySalmon = vec3(0.38, 0.20, 0.14);
  vec3 thinZenith = vec3(0.085, 0.062, 0.072);

  vec3 sky = mix(butterscotch, dustySalmon, pow(max(h, 0.0001), 0.36));
  sky = mix(sky, thinZenith, pow(max(h, 0.0001), 0.82));

  // Fine Martian dust Mie forward-scattering via Henyey-Greenstein phase function
  float mieBlue = hgPhase(cosSun, 0.72);
  float mieCore = hgPhase(cosSun, 0.90);
  vec3 iceBlueAureole = vec3(0.46, 0.68, 0.88);
  sky = mix(sky, iceBlueAureole, clamp(mieBlue * 0.22, 0.0, 0.64));
  sky += vec3(0.88, 0.96, 1.08) * clamp(mieCore * 0.045, 0.0, 0.85);

  // Authentic smaller ~0.65x apparent Martian sun disc
  float sunDisc = smoothstep(0.99935, 0.99975, cosSun);
  sky += vec3(2.15, 2.25, 2.35) * sunDisc;

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float groundY = marsCanyonHeight(uCamPos.xz);
  vec3 ro = vec3(uCamPos.x, groundY + 1.8 + uCamPos.y, uCamPos.z);

  vec3 sunDir = normalize(vec3(0.48, 0.165, 0.86));
  vec3 col = renderMartianSky(rd, sunDir);

  float t = 0.08;
  float maxT = 145.0;
  bool hit = false;
  float prevT = t;

  for (int i = 0; i < 78; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - marsCanyonHeight(p.xz);
    if (h < 0.014 * (1.0 + t * 0.03)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - marsCanyonHeight(mp.xz) < 0.0) {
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
    t += max(h * 0.48, 0.075 + t * 0.016);
    if (t > maxT) {
      break;
    }
  }

  float finalDist = hit ? t : maxT;

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = marsNormal(pos.xz, t);
    float diff = max(dot(n, sunDir), 0.0);
    float sh = diff > 0.01 ? marsSoftShadow(pos + n * 0.09, sunDir) : 0.0;
    float keyLight = dirShadowContrast(diff, sh);

    float hAvg = 0.5 * (
      marsCanyonHeight(pos.xz + vec2(1.4, 0.0)) +
      marsCanyonHeight(pos.xz - vec2(1.4, 0.0))
    );
    float ao = heightCreviceAO(pos.y, hAvg, 0.40);

    // Rich tonal contrast: dark charcoal-brown basalt floor dunes vs burnt umber shadows vs sunlit rust-terracotta strata
    float cx = canyonCenterX(pos.z);
    float floorMask = 1.0 - smoothstep(3.4, 8.2, abs(pos.x - cx));
    float steepness = 1.0 - clamp(n.y, 0.0, 1.0);

    float strataPhase = pos.y * 2.3 + fbm2(pos.xz * 0.14) * 1.2;
    float bandA = 0.5 + 0.5 * sin(strataPhase * 3.4);
    float bandB = 0.5 + 0.5 * sin(strataPhase * 8.2 + 1.1);

    vec3 rustTerracotta = vec3(0.76, 0.31, 0.14);
    vec3 caprockOchre = vec3(0.84, 0.45, 0.21);
    vec3 burntUmber = vec3(0.32, 0.12, 0.075);
    vec3 darkBasalt = vec3(0.095, 0.072, 0.068);

    vec3 cliffAlbedo = mix(burntUmber, rustTerracotta, bandA);
    cliffAlbedo = mix(cliffAlbedo, caprockOchre, smoothstep(0.70, 0.96, bandB) * 0.65);
    cliffAlbedo = mix(cliffAlbedo, darkBasalt, smoothstep(0.82, 0.98, 1.0 - bandA) * 0.55);

    vec3 floorAlbedo = mix(rustTerracotta * 0.72, darkBasalt, 0.52 + 0.38 * fbm2(pos.xz * 0.32));
    vec3 albedo = mix(floorAlbedo, cliffAlbedo, smoothstep(0.18, 0.62, steepness) * (1.0 - floorMask * 0.65));

    // Low ambient fill in thin Martian air -> razor crisp deep shadow pockets
    vec3 thinAirFill = mix(vec3(0.07, 0.04, 0.035), vec3(0.16, 0.10, 0.085), clamp(0.5 + 0.5 * n.y, 0.0, 1.0)) * 0.24 * ao;
    vec3 lit = albedo * (keyLight * vec3(1.54, 1.16, 0.88) + thinAirFill);

    // Subtle directional distance haze keeping far canyon silhouettes sharp
    float distFog = 1.0 - exp(-pow(max(t * 0.0088, 0.0001), 1.5));
    float blueForward = clamp(hgPhase(dot(rd, sunDir), 0.68) * 0.16, 0.0, 0.55);
    vec3 marsHazeCol = mix(vec3(0.54, 0.29, 0.17), vec3(0.48, 0.60, 0.74), blueForward);
    col = mix(lit, marsHazeCol, clamp(distFog * 0.82, 0.0, 0.82));
  }

  // Sparse dark airborne Martian grit particles
  for (int g = 0; g < 3; g++) {
    float fg = float(g);
    float dSlice = 2.4 + fg * 3.2;
    if (dSlice > finalDist) {
      break;
    }
    vec3 gp = ro + rd * dSlice;
    gp.x -= uTime * (1.15 + fg * 0.30);
    gp.y += sin(uTime * 0.65 + fg * 2.1 + gp.z * 0.4) * 0.16;

    vec3 cell = floor(gp * 1.9);
    vec3 f = fract(gp * 1.9) - 0.5;
    vec3 rnd = hash33(cell + fg * 9.7);
    float distGrit = length(f - (rnd - 0.5) * 0.58);
    float speck = exp(-distGrit * distGrit * 94.0) * step(0.85, rnd.x);
    col = mix(col, vec3(0.11, 0.055, 0.042), speck * 0.58);
  }

  col = postProcessColor(col, 1.08, 0.25, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
