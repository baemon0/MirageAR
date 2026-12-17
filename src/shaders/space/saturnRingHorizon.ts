import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const SATURN_RING_HORIZON_FRAGMENT = `
${SPACE_GLSL_COMMON}

float cryoIceHeight(vec2 p) {
  float ridges = ridgedFbm2(p * 0.11 + vec2(4.2, 1.9)) * 1.55;
  float flats = fbm2(p * 0.05) * 0.72;
  float fractures = smoothstep(0.68, 0.94, ridgedFbm2(p * 0.55)) * -0.36;
  return ridges * 0.70 + flats + fractures - 0.85;
}

vec3 cryoIceNormal(vec2 p, float dist) {
  float eps = clamp(0.045 + dist * 0.003, 0.045, 0.28);
  float hL = cryoIceHeight(p - vec2(eps, 0.0));
  float hR = cryoIceHeight(p + vec2(eps, 0.0));
  float hD = cryoIceHeight(p - vec2(0.0, eps));
  float hU = cryoIceHeight(p + vec2(0.0, eps));
  vec3 macroN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

  float microAtten = exp(-dist * 0.032);
  if (microAtten > 0.02) {
    float me = 0.022;
    float cL = ridgedFbm2((p - vec2(me, 0.0)) * 2.4);
    float cR = ridgedFbm2((p + vec2(me, 0.0)) * 2.4);
    float cD = ridgedFbm2((p - vec2(0.0, me)) * 2.4);
    float cU = ridgedFbm2((p + vec2(0.0, me)) * 2.4);
    vec3 microN = normalize(vec3((cL - cR) * 0.68, 2.0 * me, (cD - cU) * 0.68));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z)), microAtten));
  }
  return macroN;
}

// Realistic radial optical-depth profile of Saturn's ring system (C, B, Cassini Division, A, Encke Gap)
vec2 saturnRingOpticalDepth(float rPlanetUnits) {
  float rNorm = (rPlanetUnits - 1.24) / (2.46 - 1.24);
  if (rNorm < 0.0 || rNorm > 1.0) {
    return vec2(0.0);
  }

  float fine = 0.85 + 0.15 * sin(rNorm * 190.0 + sin(rNorm * 45.0) * 1.6);
  float med = 0.82 + 0.18 * sin(rNorm * 64.0 + 0.7);
  float optical = 0.0;
  float warmth = 0.5;

  // Inner faint dusky C Ring (0.0 .. 0.22)
  if (rNorm < 0.22) {
    optical = smoothstep(0.0, 0.06, rNorm) * 0.26 * fine;
    warmth = 0.25;
  } else if (rNorm < 0.56) {
    // Dense bright golden-cream B Ring (0.22 .. 0.56)
    optical = (0.76 + 0.22 * med) * fine;
    warmth = 0.88;
  } else if (rNorm < 0.625) {
    // Sharp dark Cassini Division (0.56 .. 0.625)
    float cassiniEdge = smoothstep(0.0, 0.012, abs(rNorm - 0.592) - 0.022);
    optical = cassiniEdge * 0.18;
    warmth = 0.35;
  } else {
    // Crisp A Ring (0.625 .. 1.0) pierced by hairline Encke Gap near 0.885
    float encke = smoothstep(0.004, 0.011, abs(rNorm - 0.885));
    optical = (0.56 + 0.16 * med) * fine * encke * (1.0 - smoothstep(0.94, 1.0, rNorm));
    warmth = 0.58;
  }

  return vec2(clamp(optical, 0.0, 0.96), warmth);
}

vec3 renderSaturnSky(vec3 rd, vec3 sunDir) {
  // True airless moon vacuum black + subtle Milky Way + sub-pixel starfield
  vec3 bgSpace = galacticPlaneBand(rd) + astronomicalStarfield(rd, 1.05, 0.07);
  vec3 col = bgSpace;

  // Cold piercing distant pinpoint sun
  float sunAmt = dot(rd, sunDir);
  col += analyticAiryGlow(sunAmt, 42.0, vec3(0.75, 0.86, 1.02)) * 0.35;
  col += vec3(2.45, 2.50, 2.60) * smoothstep(0.99935, 0.9998, sunAmt);

  // Monumental ringed gas giant towering across the sky
  vec3 planetCenter = normalize(vec3(-0.14, 0.34, 0.93)) * 2.95;
  float planetRadius = 0.86;
  vec3 ringNormal = normalize(vec3(0.24, 0.88, -0.41));

  float b = dot(-planetCenter, rd);
  float c = dot(planetCenter, planetCenter) - planetRadius * planetRadius;
  float disc = b * b - c;
  float tPlanet = -1.0;
  if (disc > 0.0) {
    float s = sqrt(max(disc, 0.0001));
    float t0 = -b - s;
    if (t0 > 0.0) {
      tPlanet = t0;
    }
  }

  float denom = dot(rd, ringNormal);
  float tRing = -1.0;
  vec3 ringHit = vec3(0.0);
  float ringRadiusRatio = 0.0;
  if (abs(denom) > 0.001) {
    float cand = dot(planetCenter, ringNormal) / denom;
    if (cand > 0.0) {
      vec3 hp = rd * cand;
      float rRatio = length(hp - planetCenter) / planetRadius;
      if (rRatio > 1.24 && rRatio < 2.46) {
        tRing = cand;
        ringHit = hp;
        ringRadiusRatio = rRatio;
      }
    }
  }

  bool ringInFront = tRing > 0.0 && (tPlanet < 0.0 || tRing < tPlanet);

  if (tPlanet > 0.0) {
    vec3 hitP = rd * tPlanet;
    vec3 n = normalize(hitP - planetCenter);
    float lat = dot(n, ringNormal);
    float lon = atan(n.z, n.x);

    // Refined zonal jet-stream clouds with subtle elongated storm eddies
    float eddy = fbm2(vec2(lon * 3.5, lat * 12.0)) * 0.045;
    float jets = sin((lat + eddy) * 32.0) * 0.5 + 0.5;
    float fineJets = sin((lat + eddy * 0.6) * 78.0) * 0.5 + 0.5;

    vec3 paleGold = vec3(0.92, 0.84, 0.68);
    vec3 ochreBelt = vec3(0.72, 0.58, 0.42);
    vec3 polarHexSlate = vec3(0.28, 0.39, 0.52);

    vec3 atmCol = mix(ochreBelt, paleGold, jets * 0.76 + fineJets * 0.24);
    atmCol = mix(atmCol, polarHexSlate, smoothstep(0.64, 0.96, abs(lat)));

    // Ring-shadow bands cast onto the planet surface
    float ringShadow = 1.0;
    float sDenom = dot(sunDir, ringNormal);
    if (abs(sDenom) > 0.001) {
      float st = dot(planetCenter - hitP, ringNormal) / sDenom;
      if (st > 0.0) {
        float sr = length(hitP + sunDir * st - planetCenter) / planetRadius;
        float rOpt = saturnRingOpticalDepth(sr).x;
        ringShadow = 1.0 - rOpt * 0.84;
      }
    }

    // Crisp limb darkening + terminator shadow + warm reflected ring-shine lifting dark night hemisphere
    float ndotl = dot(n, sunDir);
    float lit = smoothstep(-0.03, 0.16, ndotl) * ringShadow;
    float limbDark = pow(max(dot(n, -rd), 0.0001), 0.36);
    float ringShine = 0.028 * (1.0 - abs(lat)) * smoothstep(0.25, -0.55, ndotl);

    col = atmCol * limbDark * (lit * 1.18 + ringShine);
  }

  // Composite translucent icy rings allowing dimmed background stars through thin C Ring & Cassini gap
  if (tRing > 0.0 && (ringInFront || tPlanet < 0.0)) {
    vec2 ringData = saturnRingOpticalDepth(ringRadiusRatio);
    float optical = ringData.x;
    float warmth = ringData.y;

    if (optical > 0.005) {
      // Razor-crisp curved planet umbra with thin soft penumbra cast onto the rings
      vec3 relHit = ringHit - planetCenter;
      float projSun = dot(relHit, sunDir);
      float perpDist = length(relHit - sunDir * projSun);
      float planetShadow = (projSun < 0.0) ? smoothstep(planetRadius * 0.975, planetRadius * 1.015, perpDist) : 1.0;

      vec3 iceCool = vec3(0.66, 0.72, 0.82);
      vec3 iceGold = vec3(0.96, 0.88, 0.74);
      vec3 ringCol = mix(iceCool, iceGold, warmth) * (0.015 + 1.16 * planetShadow);

      col = mix(col, ringCol, optical);
    }
  }

  return col;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float groundY = cryoIceHeight(uCamPos.xz);
  vec3 ro = vec3(uCamPos.x, groundY + 1.7 + uCamPos.y, uCamPos.z);

  vec3 sunDir = normalize(vec3(0.68, 0.22, 0.70));
  vec3 col = renderSaturnSky(rd, sunDir);

  if (rd.y < 0.14) {
    float t = 0.08;
    float maxT = 120.0;
    bool hit = false;
    float prevT = t;

    for (int i = 0; i < 68; i++) {
      vec3 p = ro + rd * t;
      float h = p.y - cryoIceHeight(p.xz);
      if (h < 0.014 * (1.0 + t * 0.028)) {
        float lo = prevT;
        float hi = t;
        for (int j = 0; j < 3; j++) {
          float mid = 0.5 * (lo + hi);
          vec3 mp = ro + rd * mid;
          if (mp.y - cryoIceHeight(mp.xz) < 0.0) {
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
      t += max(h * 0.52, 0.075 + t * 0.018);
      if (t > maxT) {
        break;
      }
    }

    if (hit) {
      vec3 pos = ro + rd * t;
      vec3 n = cryoIceNormal(pos.xz, t);
      float diff = max(dot(n, sunDir), 0.0);

      // Dark cryogenic water-ice plain with pale-indigo subsurface fracture glow & frosted vs glassy specular patches
      float fracture = smoothstep(0.66, 0.93, ridgedFbm2(pos.xz * 0.55));
      float glassyPatch = smoothstep(0.38, 0.72, fbm2(pos.xz * 0.28));

      vec3 darkCryo = vec3(0.024, 0.042, 0.074);
      vec3 frostRidge = vec3(0.38, 0.48, 0.62);
      vec3 iceAlbedo = mix(darkCryo, frostRidge, smoothstep(0.08, 1.05, pos.y) * 0.68);
      // Deep pale-indigo subsurface glow inside cryogenic fractures
      vec3 fractureGlow = vec3(0.14, 0.24, 0.48) * fracture * 0.42;

      vec3 reflDir = reflect(rd, n);
      reflDir.y = max(reflDir.y, 0.01);
      vec3 skyRefl = renderSaturnSky(reflDir, sunDir);

      float fresnel = (0.08 + 0.92 * pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.8)) * (0.38 + 0.62 * glassyPatch);
      vec3 halfV = normalize(sunDir - rd);
      float spec = pow(max(dot(n, halfV), 0.0001), mix(28.0, 140.0, glassyPatch)) * (0.45 + 1.25 * glassyPatch);

      // Sharp sparkling glints from distant pinpoint sun
      vec2 glintCell = floor(pos.xz * 26.0);
      vec2 rnd = hash22(glintCell);
      vec3 microN = normalize(n + vec3(rnd.x - 0.5, 0.08, rnd.y - 0.5) * 0.80);
      float silverGlint = pow(max(dot(microN, halfV), 0.0001), 92.0) * step(0.93, hash12(glintCell + 3.1)) * (1.0 - smoothstep(10.0, 38.0, t));

      vec3 iceLit = iceAlbedo * (0.09 + diff * vec3(1.18, 1.26, 1.40)) + fractureGlow;
      vec3 surface = mix(iceLit, skyRefl * 0.95, fresnel * 0.66);
      surface += vec3(0.92, 0.96, 1.06) * (spec + silverGlint * 1.65) * diff;

      float distFade = 1.0 - exp(-pow(max(t * 0.0068, 0.0001), 1.65));
      col = mix(surface, vec3(0.003, 0.005, 0.012), clamp(distFade * 0.82, 0.0, 0.82));
    }
  }

  col = postProcessColor(col, 1.08, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
