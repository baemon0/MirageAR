import { GLSL_COMMON_HEADER } from '../common';

export const ARCTIC_AURORA_PEAKS_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Jagged alpine mountain ring surrounding a serene foreground glacial lake
float arcticTerrainHeight(vec2 p) {
  // Keep a wide serene frozen glacial lake basin centered around z = 14, x = 0
  vec2 lakeCenter = vec2(0.0, 14.0);
  vec2 dLake = (p - lakeCenter) / vec2(17.5, 19.5);
  float basinDist = length(dLake);
  float lakeMask = smoothstep(0.68, 1.48, basinDist);

  // Towering jagged alpine peaks via ridged multifractal FBM
  float r1 = ridgedFbm2(p * 0.024 + vec2(3.4, 8.1));
  float r2 = ridgedFbm2(rot2(0.62) * p * 0.058 + vec2(12.7, 1.9));
  float peaks = pow(max(r1, 0.0001), 1.55) * 26.0 + r2 * 5.8;

  // Extra dramatic backdrop sierra wall beyond the far shore
  float farBackdrop = smoothstep(22.0, 58.0, p.y) * 9.5;
  float h = (peaks + farBackdrop) * lakeMask - 0.85 * (1.0 - lakeMask);
  return h;
}

vec3 terrainNormal(vec2 p, float dist) {
  float eps = clamp(0.10 + dist * 0.0045, 0.10, 0.55);
  float hL = arcticTerrainHeight(p - vec2(eps, 0.0));
  float hR = arcticTerrainHeight(p + vec2(eps, 0.0));
  float hD = arcticTerrainHeight(p - vec2(0.0, eps));
  float hU = arcticTerrainHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

// Multi-layered wavy volumetric-feeling aurora borealis curtains
vec3 renderAuroraAndPolarSky(vec3 rd) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Deep polar twilight sky
  vec3 horizonCol = vec3(0.022, 0.056, 0.095);
  vec3 midSkyCol = vec3(0.008, 0.018, 0.046);
  vec3 zenithCol = vec3(0.002, 0.005, 0.014);

  vec3 sky = mix(horizonCol, midSkyCol, pow(max(h, 0.0001), 0.35));
  sky = mix(sky, zenithCol, pow(max(h, 0.0001), 0.85));

  // Crisp pinpoint polar stars peeking behind the translucent curtains
  if (rd.y > 0.02) {
    vec3 p1 = rd * 185.0;
    vec3 id1 = floor(p1);
    vec3 f1 = fract(p1) - 0.5;
    vec3 rnd1 = hash33(id1);
    float star1 = smoothstep(0.10, 0.008, length(f1 - (rnd1 - 0.5) * 0.62)) * step(0.935, rnd1.x);
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.3 + rnd1.y * 2.1) + rnd1.z * 25.0);
    vec3 sCol = mix(vec3(0.74, 0.86, 1.0), vec3(1.0, 0.94, 0.86), rnd1.y);
    sky += sCol * star1 * twinkle * smoothstep(0.02, 0.25, rd.y) * 1.15;
  }

  // Multi-layer undulating aurora curtains with emerald-teal bottom & soft violet-magenta upper streaks
  if (rd.y > 0.015) {
    vec3 auroraAccum = vec3(0.0);
    float horizonFade = smoothstep(0.015, 0.16, rd.y) * (1.0 - smoothstep(0.72, 0.98, rd.y));

    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float layerAlt = 1.65 + fi * 0.58;
      vec2 skyPos = rd.xz / max(rd.y + 0.10, 0.08) * layerAlt;

      // Sweeping sinusoidal magnetic curtain ribbon
      float wave = sin(skyPos.x * 0.42 + uTime * 0.16 + fi * 1.15) * 1.15 +
                   cos(skyPos.x * 0.88 - uTime * 0.11 + fi * 2.1) * 0.48;
      float ribbonDist = abs(skyPos.y - (1.85 + fi * 0.55) - wave);
      float curtain = exp(-ribbonDist * (1.65 + fi * 0.12));

      // Crisp vertical shimmer rays dancing along the curtain
      float rayField = noise2D(vec2(skyPos.x * 4.8 + uTime * 0.22 + fi * 3.1, skyPos.y * 0.55 - uTime * 0.08));
      float fineRays = sin(skyPos.x * 16.0 + rayField * 6.0 + uTime * 0.55) * 0.5 + 0.5;
      float verticalRay = (0.35 + 0.65 * pow(max(rayField, 0.0001), 1.4)) * (0.55 + 0.45 * fineRays);

      // Height gradient along the vertical curtain: bright emerald-teal base -> soft violet/magenta top
      float altNorm = fi / 5.0;
      vec3 emerald = vec3(0.08, 1.25, 0.72);
      vec3 teal = vec3(0.10, 0.95, 0.92);
      vec3 violet = vec3(0.62, 0.26, 0.98);
      vec3 magenta = vec3(0.82, 0.24, 0.68);

      vec3 curtainHue = mix(emerald, teal, smoothstep(0.0, 0.45, altNorm));
      curtainHue = mix(curtainHue, violet, smoothstep(0.35, 0.78, altNorm));
      curtainHue = mix(curtainHue, magenta, smoothstep(0.70, 1.0, altNorm));

      float layerWeight = (1.0 - altNorm * 0.42) * 0.34;
      auroraAccum += curtainHue * curtain * verticalRay * layerWeight;
    }

    sky += auroraAccum * horizonFade;
  }

  return sky;
}

vec3 shadeArcticPeak(vec3 pos, vec3 rd, float dist) {
  vec3 n = terrainNormal(pos.xz, dist);
  float hAvg = 0.5 * (
    arcticTerrainHeight(pos.xz + vec2(1.8, 0.0)) +
    arcticTerrainHeight(pos.xz - vec2(1.8, 0.0))
  );
  float ao = heightCreviceAO(pos.y, hAvg, 0.22);

  // Sharp snow ridges vs exposed obsidian-slate rock cliffs
  float slopeSnow = smoothstep(0.54, 0.80, n.y);
  float altSnow = smoothstep(1.2, 6.8, pos.y);
  float snowNoise = fbm2(pos.xz * 0.22);
  float snowMask = clamp(slopeSnow * (0.45 + 0.55 * altSnow) + (snowNoise - 0.5) * 0.32, 0.0, 1.0);

  vec3 obsidianRock = mix(vec3(0.018, 0.026, 0.040), vec3(0.055, 0.072, 0.098), ridgedFbm2(pos.xz * 0.35));
  vec3 crispSnow = vec3(0.68, 0.78, 0.88);
  vec3 albedo = mix(obsidianRock, crispSnow, snowMask);

  // Dual aurora directional lighting: emerald-teal key + soft violet rim from polar sky
  vec3 auroraDirA = normalize(vec3(-0.35, 0.65, 0.68));
  vec3 auroraDirB = normalize(vec3(0.45, 0.52, -0.72));
  float diffA = max(dot(n, auroraDirA), 0.0);
  float diffB = max(dot(n, auroraDirB), 0.0);

  vec3 emeraldLight = vec3(0.24, 0.92, 0.66) * diffA * 0.82;
  vec3 violetLight = vec3(0.56, 0.34, 0.86) * diffB * 0.44;
  vec3 polarAmbient = vec3(0.035, 0.065, 0.115) * (0.35 + 0.65 * max(n.y, 0.0));

  vec3 lit = albedo * (emeraldLight + violetLight + polarAmbient) * ao;

  // Crisp subtle snow specular glint catching overhead aurora
  vec3 halfV = normalize(auroraDirA - rd);
  float snowSpec = pow(max(dot(n, halfV), 0.0001), 28.0) * snowMask * 0.38;
  lit += vec3(0.48, 0.95, 0.82) * snowSpec;

  float distFog = 1.0 - exp(-pow(max(dist * 0.0085, 0.0001), 1.45));
  vec3 arcticMist = vec3(0.025, 0.062, 0.095);
  return mix(lit, arcticMist, clamp(distFog * 0.85, 0.0, 0.85));
}

// Delicate procedural frozen glacial ice crack micro-normals
vec3 frozenIceNormal(vec2 p, float dist) {
  float atten = exp(-dist * 0.045);
  if (atten < 0.02) {
    return vec3(0.0, 1.0, 0.0);
  }
  float eps = 0.035;
  float cC = ridgedFbm2(p * 1.45);
  float cX = ridgedFbm2((p + vec2(eps, 0.0)) * 1.45);
  float cZ = ridgedFbm2((p + vec2(0.0, eps)) * 1.45);
  float crackSharpC = smoothstep(0.66, 0.92, cC) * 0.016;
  float crackSharpX = smoothstep(0.66, 0.92, cX) * 0.016;
  float crackSharpZ = smoothstep(0.66, 0.92, cZ) * 0.016;
  vec3 n = normalize(vec3((crackSharpC - crackSharpX) * 1.5, eps, (crackSharpC - crackSharpZ) * 1.5));
  return normalize(mix(vec3(0.0, 1.0, 0.0), n, atten * 0.72));
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Ground-following camera smoothly stays above frozen lake or shoreline snow
  float terrainY = max(arcticTerrainHeight(uCamPos.xz), 0.0);
  vec3 ro = vec3(uCamPos.x, terrainY + 1.85 + uCamPos.y, uCamPos.z);

  float lakeY = 0.0;
  float tLake = -1.0;
  if (rd.y < -0.001) {
    float cand = (lakeY - ro.y) / rd.y;
    if (cand > 0.05 && cand < 130.0) {
      tLake = cand;
    }
  }

  // Primary raymarch against jagged alpine mountains
  float t = 0.12;
  float maxT = 145.0;
  bool hitTerrain = false;
  float prevT = t;

  for (int i = 0; i < 74; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - arcticTerrainHeight(p.xz);
    if (h < 0.018 * (1.0 + t * 0.03)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - arcticTerrainHeight(mp.xz) < 0.0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      t = 0.5 * (lo + hi);
      hitTerrain = true;
      break;
    }
    prevT = t;
    t += max(h * 0.48, 0.10 + t * 0.018);
    if (t > maxT) {
      break;
    }
  }

  vec3 col = renderAuroraAndPolarSky(rd);

  if (tLake > 0.0 && (!hitTerrain || tLake < t)) {
    // Frozen glacial lake mirror reflection of mountains & shimmering aurora
    vec3 icePos = ro + rd * tLake;
    vec3 iceN = frozenIceNormal(icePos.xz, tLake);
    vec3 reflRd = reflect(rd, iceN);
    reflRd.y = max(reflRd.y, 0.004);

    // Secondary reflection march for alpine peaks across the mirror ice
    float rt = 0.35;
    bool hitReflPeak = false;
    for (int k = 0; k < 34; k++) {
      vec3 rp = icePos + reflRd * rt;
      float rh = rp.y - arcticTerrainHeight(rp.xz);
      if (rh < 0.06 * (1.0 + rt * 0.035)) {
        hitReflPeak = true;
        break;
      }
      rt += max(rh * 0.58, 0.25 + rt * 0.035);
      if (rt > 110.0) {
        break;
      }
    }

    vec3 reflCol = hitReflPeak
      ? shadeArcticPeak(icePos + reflRd * rt, reflRd, rt)
      : renderAuroraAndPolarSky(reflRd);

    // Subtle frosted ice crack highlight & deep glacial dark-teal ice body
    float crackMask = smoothstep(0.76, 0.94, ridgedFbm2(icePos.xz * 1.45)) * exp(-tLake * 0.055);
    float fresnel = 0.18 + 0.82 * pow(max(1.0 - max(dot(iceN, -rd), 0.0), 0.0001), 3.6);
    vec3 deepIce = vec3(0.014, 0.034, 0.056);
    vec3 iceSurface = mix(deepIce, reflCol * 1.08, fresnel);
    iceSurface += vec3(0.32, 0.62, 0.72) * crackMask * 0.32;

    float lakeFog = 1.0 - exp(-pow(max(tLake * 0.009, 0.0001), 1.45));
    col = mix(iceSurface, vec3(0.024, 0.058, 0.092), clamp(lakeFog * 0.8, 0.0, 0.8));
  } else if (hitTerrain) {
    vec3 pos = ro + rd * t;
    col = shadeArcticPeak(pos, rd, t);
  }

  col = postProcessColor(col, 1.08, 0.24, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
