import { GLSL_COMMON_HEADER } from '../common';

export const TURQUOISE_GEOTHERMAL_SPRING_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Sculpted dark basalt rock terraces & ochre mineral sinter basin surrounding a deep turquoise spring
float springBasinHeight(vec2 p) {
  // Organic spring pool centered at (0, 7.5) so user begins right along the mineral shoreline rim
  vec2 poolCenter = vec2(0.0, 7.5);
  vec2 q = (p - poolCenter) / vec2(6.6, 5.4);
  float warp = (fbm2(p * 0.18 + vec2(3.1, 7.4)) - 0.5) * 0.38;
  float r = length(q) + warp;

  // Deep recessed geothermal basin dipping down to -3.6m in the center, rising into stepped sinter shelves
  float poolDepth = -3.65 * (1.0 - smoothstep(0.18, 0.96, r));
  float rimShelf = smoothstep(0.84, 1.12, r) * 0.55;

  // Stepped dark volcanic basalt rock terraces rising beyond the shoreline
  float outerSlope = smoothstep(1.06, 2.35, r) * 5.2;
  float terraceRaw = outerSlope + ridgedFbm2(p * 0.16 + vec2(2.4, 8.7)) * 1.85 * smoothstep(0.95, 1.65, r);
  float steppedTerrace = terraceRaw - sin(terraceRaw * 4.5) * 0.12 * smoothstep(0.95, 1.5, r);
  float basaltDetail = (ridgedFbm2(p * 0.65) - 0.45) * 0.34 * smoothstep(0.75, 1.25, r);

  // Subtle submerged silica shelf ripples inside the pool bottom
  float basinRipples = (fbm2(p * 0.72) - 0.5) * 0.28 * (1.0 - smoothstep(0.75, 1.05, r));

  return poolDepth + rimShelf + steppedTerrace + basaltDetail + basinRipples;
}

vec3 basinNormal(vec2 p, float dist) {
  float eps = clamp(0.04 + dist * 0.003, 0.04, 0.26);
  float hL = springBasinHeight(p - vec2(eps, 0.0));
  float hR = springBasinHeight(p + vec2(eps, 0.0));
  float hD = springBasinHeight(p - vec2(0.0, eps));
  float hU = springBasinHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

// Sharp animated dual-layer underwater caustic web dancing across the turquoise basin
float underwaterCaustics(vec2 p) {
  float t = uTime * 0.68;
  vec2 p1 = rot2(0.42) * p * 1.35 + vec2(t * 0.28, -t * 0.19);
  vec2 p2 = rot2(-0.68) * p * 1.85 - vec2(t * 0.22, t * 0.26);
  float c1 = 1.0 - abs(noise2D(p1) * 2.0 - 1.0);
  float c2 = 1.0 - abs(noise2D(p2) * 2.0 - 1.0);
  float web = pow(max(c1 * c2, 0.0001), 2.35);
  float fine = pow(max(1.0 - abs(noise2D(p1 * 2.1 + p2 * 0.6) * 2.0 - 1.0), 0.0001), 3.4);
  return clamp(web * 2.6 + fine * 0.75, 0.0, 2.2);
}

vec3 springWaterNormal(vec2 p, float dist) {
  float atten = exp(-dist * 0.032);
  if (atten < 0.02) {
    return vec3(0.0, 1.0, 0.0);
  }
  float t = uTime * 0.85;
  float eps = 0.04;
  vec2 c = p - vec2(0.0, 7.5);
  float hC = (sin(length(c) * 3.8 - t * 1.6) * 0.35 +
              sin(p.x * 4.4 + t * 0.9) * cos(p.y * 3.9 - t * 0.7) * 0.45 +
              (noise2D(p * 3.2 + vec2(t * 0.25, -t * 0.18)) - 0.5) * 0.65) * 0.015;
  float hX = (sin(length(c + vec2(eps, 0.0)) * 3.8 - t * 1.6) * 0.35 +
              sin((p.x + eps) * 4.4 + t * 0.9) * cos(p.y * 3.9 - t * 0.7) * 0.45 +
              (noise2D((p + vec2(eps, 0.0)) * 3.2 + vec2(t * 0.25, -t * 0.18)) - 0.5) * 0.65) * 0.015;
  float hZ = (sin(length(c + vec2(0.0, eps)) * 3.8 - t * 1.6) * 0.35 +
              sin(p.x * 4.4 + t * 0.9) * cos((p.y + eps) * 3.9 - t * 0.7) * 0.45 +
              (noise2D((p + vec2(0.0, eps)) * 3.2 + vec2(t * 0.25, -t * 0.18)) - 0.5) * 0.65) * 0.015;
  vec3 n = normalize(vec3((hC - hX) * 1.4, eps, (hC - hZ) * 1.4));
  return normalize(mix(vec3(0.0, 1.0, 0.0), n, atten));
}

vec3 renderCoolMorningSky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);
  vec3 horizonCol = vec3(0.68, 0.80, 0.88);
  vec3 midSkyCol = vec3(0.26, 0.48, 0.72);
  vec3 zenithCol = vec3(0.065, 0.19, 0.42);

  vec3 sky = mix(horizonCol, midSkyCol, pow(max(h, 0.0001), 0.38));
  sky = mix(sky, zenithCol, pow(max(h, 0.0001), 0.82));

  float sunAmt = max(dot(rd, sunDir), 0.0001);
  sky += vec3(1.0, 0.86, 0.66) * pow(sunAmt, 10.0) * 0.35;
  sky += vec3(1.65, 1.52, 1.24) * smoothstep(0.9985, 0.9995, sunAmt);

  if (rd.y > 0.04) {
    vec2 cuv = rd.xz / max(rd.y + 0.2, 0.05) * 0.38 + vec2(uTime * 0.007, -uTime * 0.003);
    float c = fbm2(cuv * 2.1);
    float cmask = smoothstep(0.56, 0.82, c) * smoothstep(0.04, 0.24, rd.y) * (1.0 - smoothstep(0.5, 0.9, rd.y));
    sky = mix(sky, vec3(0.92, 0.95, 0.98), cmask * 0.32);
  }
  return sky;
}

vec3 shadeBasaltAndMineralRim(vec3 pos, vec3 rd, vec3 sunDir, float dist) {
  vec3 n = basinNormal(pos.xz, dist);
  float diff = max(dot(n, sunDir), 0.0);
  float hAvg = 0.5 * (
    springBasinHeight(pos.xz + vec2(0.55, 0.0)) +
    springBasinHeight(pos.xz - vec2(0.55, 0.0))
  );
  float ao = heightCreviceAO(pos.y, hAvg, 0.52);

  // Dark sculpted volcanic basalt rocks vs crisp warm ochre/amber mineral sinter crust rim
  float rockTex = ridgedFbm2(pos.xz * 1.85);
  vec3 darkBasalt = mix(vec3(0.028, 0.034, 0.042), vec3(0.095, 0.105, 0.118), rockTex);

  // Warm ochre/amber sinter mineral crust hugging the shoreline band (y from -0.08 to +0.72)
  float crustNoise = fbm2(pos.xz * 1.15);
  float rimBand = (1.0 - smoothstep(0.32, 0.92, pos.y + (crustNoise - 0.5) * 0.32)) * smoothstep(-0.22, 0.04, pos.y);
  vec3 ochreCrust = mix(vec3(0.62, 0.34, 0.12), vec3(0.86, 0.58, 0.24), fbm2(pos.xz * 2.6));
  vec3 whiteSinter = vec3(0.72, 0.68, 0.60);
  vec3 mineralCol = mix(ochreCrust, whiteSinter, smoothstep(0.62, 0.86, crustNoise) * 0.45);

  vec3 albedo = mix(darkBasalt, mineralCol, rimBand);

  vec3 sunKey = vec3(1.38, 1.24, 1.02) * diff;
  vec3 coolSkyFill = vec3(0.18, 0.30, 0.46) * (0.28 + 0.72 * max(n.y, 0.0)) * 0.42;
  // Subtle turquoise pool bounce light illuminating wet overhanging shoreline rocks
  float poolGlow = exp(-max(pos.y, 0.0) * 1.35) * (1.0 - smoothstep(0.0, 9.5, length(pos.xz - vec2(0.0, 7.5)) - 4.0));
  vec3 poolBounce = vec3(0.08, 0.62, 0.60) * poolGlow * 0.35;

  vec3 halfV = normalize(sunDir - rd);
  float wetSpec = pow(max(dot(n, halfV), 0.0001), 36.0) * (0.18 + 0.55 * rimBand);

  vec3 lit = albedo * (sunKey + coolSkyFill + poolBounce) * ao + vec3(0.95, 0.92, 0.86) * wetSpec * diff;

  float distFog = 1.0 - exp(-pow(max(dist * 0.011, 0.0001), 1.5));
  return mix(lit, vec3(0.46, 0.60, 0.72), clamp(distFog * 0.75, 0.0, 0.75));
}

// Subtle translucent rising warm geothermal steam wisps backlit against dark rocks & cool sky
vec3 geothermalSteam(vec3 ro, vec3 rd, float maxDist, vec3 sunDir) {
  vec3 steam = vec3(0.0);
  float sunBacklight = 0.55 + 0.75 * pow(max(dot(rd, sunDir), 0.0001), 4.0);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float dSlice = 3.2 + fi * 2.8;
    if (dSlice > maxDist) {
      break;
    }
    vec3 sp = ro + rd * dSlice;
    float distPool = length((sp.xz - vec2(0.0, 7.5)) / vec2(6.4, 5.2));
    float overPool = 1.0 - smoothstep(0.65, 1.15, distPool);
    float heightMask = smoothstep(-0.1, 0.35, sp.y) * exp(-max(sp.y, 0.0) * 0.52);

    if (overPool * heightMask > 0.01) {
      vec3 driftPos = sp * 0.42 - vec3(sin(uTime * 0.2 + fi) * 0.3, uTime * 0.36, 0.0);
      float wisp = smoothstep(0.48, 0.86, fbm3(driftPos + fi * 2.1));
      steam += vec3(0.86, 0.92, 0.96) * wisp * overPool * heightMask * sunBacklight * 0.14;
    }
  }
  return steam;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Smooth walking around the shoreline rim heightfield (~1.6m above rock terrace, safely above water)
  float terrainHere = max(springBasinHeight(uCamPos.xz), 0.15);
  vec3 ro = vec3(uCamPos.x, terrainHere + 1.6 + uCamPos.y, uCamPos.z);

  vec3 sunDir = normalize(vec3(0.45, 0.52, 0.72));
  vec3 skyCol = renderCoolMorningSky(rd, sunDir);
  vec3 col = skyCol;

  // Water surface intersection plane at y = 0.0
  float tWater = -1.0;
  if (rd.y < -0.001) {
    float cand = (0.0 - ro.y) / rd.y;
    if (cand > 0.05 && cand < 90.0) {
      tWater = cand;
    }
  }

  // Primary raymarch against sculpted basalt terraces & mineral basin
  float t = 0.06;
  float maxT = 95.0;
  bool hitRock = false;
  float prevT = t;

  for (int i = 0; i < 72; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - springBasinHeight(p.xz);
    if (h < 0.012 * (1.0 + t * 0.025)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - springBasinHeight(mp.xz) < 0.0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      t = 0.5 * (lo + hi);
      hitRock = true;
      break;
    }
    prevT = t;
    t += max(h * 0.52, 0.05 + t * 0.016);
    if (t > maxT) {
      break;
    }
  }

  float finalDist = hitRock ? t : maxT;

  if (tWater > 0.0 && (!hitRock || tWater < t)) {
    finalDist = tWater;
    vec3 wPos = ro + rd * tWater;
    vec3 wNorm = springWaterNormal(wPos.xz, tWater);

    // Trace refracted ray cleanly to the submerged silica basin floor for true depth absorption & caustics
    vec3 refrRd = refract(rd, wNorm, 0.75);
    if (length(refrRd) < 0.1) {
      refrRd = rd;
    }
    float rt = 0.05;
    vec3 floorPos = wPos + refrRd * 2.5;
    for (int k = 0; k < 22; k++) {
      vec3 rp = wPos + refrRd * rt;
      float rh = rp.y - springBasinHeight(rp.xz);
      if (rh < 0.03) {
        floorPos = rp;
        break;
      }
      rt += clamp(rh * 0.65, 0.06, 0.45);
      if (rt > 8.5) {
        floorPos = rp;
        break;
      }
    }

    float waterDepth = max(-floorPos.y, 0.02);
    vec3 floorN = basinNormal(floorPos.xz, tWater + rt);
    float floorDiff = max(dot(floorN, sunDir), 0.0);

    // Bright pale silica-ochre shelf floor with vivid animated dancing underwater caustics
    float caustics = underwaterCaustics(floorPos.xz + floorPos.y * 0.25);
    vec3 silicaFloor = mix(vec3(0.84, 0.72, 0.48), vec3(0.58, 0.84, 0.86), smoothstep(0.08, 1.25, waterDepth));
    vec3 litFloor = silicaFloor * (0.45 + 0.75 * floorDiff) + vec3(0.52, 1.18, 1.12) * caustics * (0.52 * exp(-waterDepth * 0.28));

    // Depth-based geothermal light absorption: shallow luminous aqua -> jewel-teal -> deep sapphire center
    vec3 absorption = exp(-waterDepth * vec3(1.15, 0.24, 0.19));
    vec3 deepJewel = mix(vec3(0.04, 0.56, 0.58), vec3(0.015, 0.16, 0.34), smoothstep(1.1, 3.4, waterDepth));
    vec3 refrCol = mix(deepJewel, litFloor * absorption, clamp(exp(-waterDepth * 0.34), 0.12, 1.0));
    // Add luminous emerald-turquoise subsurface geothermal glow from the center vent
    refrCol += vec3(0.05, 0.44, 0.48) * smoothstep(0.3, 2.8, waterDepth) * 0.28;

    // Crisp Fresnel reflection of cool morning sky & surrounding dark basalt rocks
    vec3 reflRd = reflect(rd, wNorm);
    reflRd.y = max(reflRd.y, 0.01);
    vec3 reflCol = renderCoolMorningSky(reflRd, sunDir);

    // Quick secondary rock reflection sample so dark terraced rim reflects cleanly in the pool
    float rockReflT = 0.4;
    for (int rStep = 0; rStep < 14; rStep++) {
      vec3 rrp = wPos + reflRd * rockReflT;
      if (rrp.y < springBasinHeight(rrp.xz)) {
        reflCol = shadeBasaltAndMineralRim(rrp, reflRd, sunDir, tWater + rockReflT);
        break;
      }
      rockReflT += 0.75 + rockReflT * 0.12;
    }

    float fresnel = 0.05 + 0.95 * pow(max(1.0 - max(dot(wNorm, -rd), 0.0), 0.0001), 4.2);
    vec3 halfV = normalize(sunDir - rd);
    float spec = pow(max(dot(wNorm, halfV), 0.0001), 160.0) * 1.45;

    col = mix(refrCol, reflCol, fresnel) + vec3(1.15, 1.20, 1.24) * spec;

    float distFog = 1.0 - exp(-pow(max(tWater * 0.011, 0.0001), 1.5));
    col = mix(col, vec3(0.46, 0.60, 0.72), clamp(distFog * 0.72, 0.0, 0.72));
  } else if (hitRock) {
    vec3 pos = ro + rd * t;
    col = shadeBasaltAndMineralRim(pos, rd, sunDir, t);
  }

  // Layer delicate translucent rising warm steam wisps over the spring
  col += geothermalSteam(ro, rd, finalDist, sunDir);

  col = postProcessColor(col, 1.06, 0.22, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
