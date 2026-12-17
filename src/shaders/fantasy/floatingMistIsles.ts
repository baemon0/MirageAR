import { GLSL_COMMON_HEADER } from '../common';

export const FLOATING_MIST_ISLES_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Sculpted floating island SDF: mossy flat upper plateau + rugged stalactite underside crags
// Returns vec3(distance, matId [0=basalt crag, 1=moss plateau, 2=waterfall], islandSeed)
vec3 sdFloatingIsland(vec3 p, vec3 center, float radius, float thickness, float seed) {
  vec3 q = p - center;
  float rXZ = length(q.xz);
  float radialWarp = (fbm2(q.xz * 0.28 + seed * 7.1) - 0.5) * radius * 0.42;
  float effR = radius + radialWarp;

  // Gentle grassy plateau dome on top, sharp tapering stalactite keel underneath
  float topY = 0.35 + fbm2(q.xz * 0.35 + seed * 3.1) * 0.45;
  float coneDepth = thickness * pow(max(1.0 - clamp(rXZ / max(effR, 0.1), 0.0, 1.0), 0.0001), 0.72);
  float cragNoise = ridgedFbm2(q.xz * 0.65 + seed * 11.3) * 1.45;
  float bottomY = -coneDepth - cragNoise * (1.0 - smoothstep(0.0, effR, rXZ));

  float dVert = max(q.y - topY, bottomY - q.y);
  float dHoriz = rXZ - effR;
  float dRock = length(max(vec2(dHoriz, dVert), vec2(0.0))) + min(max(dHoriz, dVert), 0.0);
  dRock *= 0.72;

  float matId = (q.y > topY - 0.28 && rXZ < effR * 0.94) ? 1.0 : 0.0;

  // Thin glistening waterfall pouring off the forward-facing cliff lip downward into mist
  vec2 wfCenter = vec2(radius * 0.62 * sin(seed * 4.7), radius * 0.62 * cos(seed * 4.7));
  vec2 wfRel = q.xz - wfCenter;
  float dWaterfall = max(length(wfRel) - 0.28, max(q.y - (topY - 0.1), -8.5 - q.y));

  if (dWaterfall < dRock) {
    return vec3(dWaterfall * 0.8, 2.0, seed);
  }
  return vec3(dRock, matId, seed);
}

vec3 mapIslesScene(vec3 p) {
  // Three majestic floating islands staggered across the twilight cloud abyss
  vec3 res = sdFloatingIsland(p, vec3(-1.8, -0.4, 9.5), 3.6, 4.8, 1.23);
  vec3 r2 = sdFloatingIsland(p, vec3(6.4, 1.6, 17.5), 4.6, 6.2, 2.87);
  if (r2.x < res.x) res = r2;
  vec3 r3 = sdFloatingIsland(p, vec3(-8.2, 2.4, 23.0), 5.2, 7.0, 4.51);
  if (r3.x < res.x) res = r3;
  return res;
}

vec3 calcIslesNormal(vec3 p) {
  float e = 0.018;
  vec3 n = vec3(
    mapIslesScene(p + vec3(e, 0.0, 0.0)).x - mapIslesScene(p - vec3(e, 0.0, 0.0)).x,
    mapIslesScene(p + vec3(0.0, e, 0.0)).x - mapIslesScene(p - vec3(0.0, e, 0.0)).x,
    mapIslesScene(p + vec3(0.0, 0.0, e)).x - mapIslesScene(p - vec3(0.0, 0.0, e)).x
  );
  return normalize(n + vec3(0.0, 0.0, 1e-5));
}

float cloudAbyssHeight(vec2 p) {
  vec2 q = p * 0.045 + vec2(uTime * 0.016, -uTime * 0.008);
  return -6.5 + fbm2(q) * 2.8 + ridgedFbm2(q * 2.1) * 0.9;
}

vec3 renderDuskSky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Serene dusk sky: dusky rose-peach horizon -> muted lavender -> deep periwinkle zenith
  vec3 rosePeach = vec3(0.86, 0.48, 0.44);
  vec3 mutedLavender = vec3(0.36, 0.31, 0.50);
  vec3 deepPeriwinkle = vec3(0.075, 0.115, 0.265);

  vec3 sky = mix(rosePeach, mutedLavender, pow(max(h, 0.0001), 0.38));
  sky = mix(sky, deepPeriwinkle, pow(max(h, 0.0001), 0.82));

  float sunAmt = max(dot(rd, sunDir), 0.0001);
  sky += vec3(1.18, 0.68, 0.38) * pow(sunAmt, 7.0) * 0.48;
  sky += vec3(1.55, 1.15, 0.78) * pow(sunAmt, 42.0) * 0.72;
  sky += vec3(2.2, 1.85, 1.35) * smoothstep(0.9986, 0.9995, sunAmt);

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Gentle aerial camera gliding safely clear of island rock cores
  vec3 ro = vec3(uCamPos.x, clamp(1.8 + uCamPos.y, -2.5, 9.0), uCamPos.z);
  vec3 sunDir = normalize(vec3(0.55, 0.18, 0.81));

  vec3 col = renderDuskSky(rd, sunDir);

  // Cloud abyss intersection below
  float tCloud = -1.0;
  if (rd.y < -0.02) {
    float tC = 1.0;
    for (int c = 0; c < 36; c++) {
      vec3 cp = ro + rd * tC;
      float ch = cp.y - cloudAbyssHeight(cp.xz);
      if (ch < 0.08 * (1.0 + tC * 0.02)) {
        tCloud = tC;
        break;
      }
      tC += max(ch * 0.6, 0.32 + tC * 0.03);
      if (tC > 120.0) {
        break;
      }
    }
  }

  // Primary raymarch against floating islands & waterfalls
  float t = 0.12;
  float maxT = 72.0;
  bool hitIsle = false;
  vec3 hitInfo = vec3(10.0, 0.0, 0.0);

  for (int i = 0; i < 66; i++) {
    vec3 p = ro + rd * t;
    vec3 res = mapIslesScene(p);
    if (res.x < 0.015 * (1.0 + t * 0.025)) {
      hitIsle = true;
      hitInfo = res;
      break;
    }
    t += clamp(res.x * 0.78, 0.06, 1.35);
    if (t > maxT) {
      break;
    }
  }

  if (hitIsle && (tCloud < 0.0 || t < tCloud)) {
    vec3 pos = ro + rd * t;
    vec3 n = calcIslesNormal(pos);
    float diff = max(dot(n, sunDir), 0.0);
    float rim = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.4);

    if (hitInfo.y > 1.5) {
      // Glistening silver-blue waterfall cascading into misty spray below
      float flow = fbm2(vec2(pos.x * 3.5 + pos.z * 3.5, pos.y * 1.4 + uTime * 3.6));
      float sprayFade = smoothstep(-8.2, -3.5, pos.y);
      vec3 waterRibbon = mix(vec3(0.42, 0.68, 0.88), vec3(1.12, 1.18, 1.26), flow);
      vec3 sunlitSpray = waterRibbon * (0.55 + 0.65 * diff) + vec3(1.1, 0.85, 0.68) * rim * 0.35;
      col = mix(renderDuskSky(rd, sunDir), sunlitSpray, sprayFade * (0.65 + 0.35 * flow));
    } else if (hitInfo.y > 0.5) {
      // Lush muted-emerald mossy upper plateau
      float mossTex = fbm2(pos.xz * 1.8);
      vec3 mossCol = mix(vec3(0.055, 0.145, 0.088), vec3(0.14, 0.28, 0.13), mossTex);
      vec3 lavenderFill = vec3(0.16, 0.14, 0.26) * (0.4 + 0.6 * max(n.y, 0.0));
      col = mossCol * (diff * vec3(1.42, 0.92, 0.56) + lavenderFill);
    } else {
      // Dark basalt/slate rock undersides with crisp low golden rim light & cool shadow undersides
      float rockTex = ridgedFbm3(pos * 0.95);
      vec3 slateRock = mix(vec3(0.032, 0.038, 0.054), vec3(0.085, 0.092, 0.115), rockTex);
      vec3 underShadow = vec3(0.055, 0.068, 0.125) * (0.35 + 0.65 * clamp(-n.y, 0.0, 1.0));
      vec3 goldenRim = vec3(1.38, 0.82, 0.44) * rim * smoothstep(-0.2, 0.75, dot(rd, sunDir));
      col = slateRock * (diff * vec3(1.35, 0.86, 0.52) + underShadow) + goldenRim * 0.48;
    }

    float distFog = 1.0 - exp(-pow(max(t * 0.015, 0.0001), 1.45));
    vec3 duskFog = mix(vec3(0.32, 0.28, 0.44), vec3(0.84, 0.50, 0.44), pow(max(dot(rd, sunDir), 0.0001), 4.0) * 0.65);
    col = mix(col, duskFog, clamp(distFog * 0.80, 0.0, 0.80));
  } else if (tCloud > 0.0) {
    vec3 cPos = ro + rd * tCloud;
    float e = 0.45;
    vec3 cn = normalize(vec3(
      cloudAbyssHeight(cPos.xz - vec2(e, 0.0)) - cloudAbyssHeight(cPos.xz + vec2(e, 0.0)),
      2.0 * e,
      cloudAbyssHeight(cPos.xz - vec2(0.0, e)) - cloudAbyssHeight(cPos.xz + vec2(0.0, e))
    ));
    float cDiff = max(dot(cn, sunDir), 0.0);
    vec3 cloudShadow = vec3(0.10, 0.12, 0.24);
    vec3 cloudLit = vec3(0.88, 0.58, 0.52);
    vec3 cCol = mix(cloudShadow, cloudLit, pow(max(cDiff, 0.0001), 1.2));
    float fog = 1.0 - exp(-pow(max(tCloud * 0.012, 0.0001), 1.45));
    col = mix(cCol, renderDuskSky(rd, sunDir), clamp(fog * 0.85, 0.0, 0.85));
  }

  col = postProcessColor(col, 1.06, 0.22, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
