import { GLSL_COMMON_HEADER } from '../common';

export const MISTY_DAWN_FOREST_FRAGMENT = `
${GLSL_COMMON_HEADER}

float forestFloorHeight(vec2 p) {
  float gentleRoll = fbm2(p * 0.075 + vec2(2.1, 6.4)) * 1.15;
  float mossMounds = noise2D(p * 0.42) * 0.24;
  return gentleRoll + mossMounds - 0.85;
}

// Fast domain-repeated vertical tapered conifer/redwood trunks (mobile-smooth, no heavy fractal leaves)
vec2 trunkCenterOffset(vec2 cellId) {
  vec2 rnd = hash22(cellId + vec2(7.3, 19.1));
  return (rnd - 0.5) * 2.45;
}

// Returns vec2(distance, matId [0=moss floor, 1=bark trunk])
vec2 mapForest(vec3 p) {
  float floorY = forestFloorHeight(p.xz);
  float dFloor = p.y - floorY;

  float cellSize = 4.6;
  vec2 id = floor(p.xz / cellSize);
  vec2 localXZ = mod(p.xz, cellSize) - 0.5 * cellSize;

  float dTrunk = 100.0;
  // Evaluate nearest 2x2 neighborhood for seamless domain repetition without artifacts
  for (int ix = 0; ix < 2; ix++) {
    for (int iz = 0; iz < 2; iz++) {
      vec2 neighbor = vec2(float(ix), float(iz)) - step(vec2(0.0), -localXZ);
      vec2 cid = id + neighbor;
      vec2 off = trunkCenterOffset(cid);
      vec2 rel = localXZ - neighbor * cellSize - off;

      float seed = hash12(cid + vec2(3.7, 11.9));
      // Subtle natural trunk lean
      vec2 lean = (hash22(cid + vec2(15.2, 4.1)) - 0.5) * 0.035 * max(p.y - floorY, 0.0);
      rel -= lean;

      float hAboveFloor = max(p.y - floorY, 0.0);
      float baseRadius = 0.28 + seed * 0.20;
      // Organic root flare near moss floor + subtle upward taper
      float flare = exp(-hAboveFloor * 1.45) * 0.22;
      float taper = clamp(1.0 - hAboveFloor * 0.016, 0.48, 1.0);
      float radius = baseRadius * taper + flare;

      // Crisp vertical ridged bark grooves
      float angle = atan(rel.y, rel.x);
      float barkFurrow = sin(angle * 14.0 + noise2D(vec2(angle * 2.5, p.y * 0.7)) * 3.0) * 0.016;
      float d = length(rel) - (radius + barkFurrow);
      dTrunk = min(dTrunk, d);
    }
  }

  if (dTrunk < dFloor) {
    return vec2(dTrunk, 1.0);
  }
  return vec2(dFloor, 0.0);
}

vec3 forestNormal(vec3 p) {
  float e = 0.018;
  vec3 n = vec3(
    mapForest(p + vec3(e, 0.0, 0.0)).x - mapForest(p - vec3(e, 0.0, 0.0)).x,
    mapForest(p + vec3(0.0, e, 0.0)).x - mapForest(p - vec3(0.0, e, 0.0)).x,
    mapForest(p + vec3(0.0, 0.0, e)).x - mapForest(p - vec3(0.0, 0.0, e)).x
  );
  return normalize(n + vec3(0.00001));
}

// Fast shadow visibility test for both crisp trunk shadows and volumetric golden god rays
float sunVisibility(vec3 ro, vec3 sunDir) {
  float vis = 1.0;
  float t = 0.45;
  for (int i = 0; i < 12; i++) {
    vec3 p = ro + sunDir * t;
    float d = mapForest(p).x;
    if (d < 0.02) {
      return 0.0;
    }
    vis = min(vis, 3.8 * d / max(t, 0.1));
    t += clamp(d * 0.85, 0.45, 3.2);
    if (t > 26.0) {
      break;
    }
  }
  return clamp(vis, 0.0, 1.0);
}

// Gentle collision nudge so walking glides smoothly around redwood trunks
vec2 nudgeCameraFromTrunks(vec2 xz) {
  float cellSize = 4.6;
  vec2 id = floor(xz / cellSize);
  vec2 localXZ = mod(xz, cellSize) - 0.5 * cellSize;
  vec2 off = trunkCenterOffset(id);
  vec2 rel = localXZ - off;
  float dist = length(rel);
  float minClear = 1.05;
  if (dist < minClear) {
    vec2 pushDir = dist > 0.001 ? rel / dist : vec2(1.0, 0.0);
    return xz + pushDir * (minClear - dist);
  }
  return xz;
}

vec3 renderDawnCanopySky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);
  float sunAmt = max(dot(rd, sunDir), 0.0001);

  // Golden morning horizon peeking through dark forest canopy silhouettes
  vec3 horizonGold = vec3(1.08, 0.64, 0.28);
  vec3 canopyTeal = vec3(0.045, 0.115, 0.11);
  vec3 upperPine = vec3(0.015, 0.045, 0.055);

  vec3 sky = mix(horizonGold, canopyTeal, pow(max(h, 0.0001), 0.44));
  sky = mix(sky, upperPine, pow(max(h, 0.0001), 0.85));

  // Crisp low-angle golden sun disc & warm scatter
  sky += vec3(1.25, 0.74, 0.30) * pow(sunAmt, 7.0) * 0.65;
  sky += vec3(1.85, 1.38, 0.78) * pow(sunAmt, 42.0) * 0.95;

  // Soft silhouetted overhead conifer boughs framing the upper view
  if (rd.y > 0.10) {
    vec2 canopyUv = rd.xz / max(rd.y, 0.15) * 1.45 + uCamPos.xz * 0.08;
    float boughs = fbm2(canopyUv * 2.4) * 0.65 + ridgedFbm2(canopyUv * 4.8) * 0.35;
    float canopyMask = smoothstep(0.32, 0.66, boughs) * smoothstep(0.10, 0.42, rd.y);
    sky = mix(sky, vec3(0.014, 0.036, 0.032), canopyMask * 0.88);
  }

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  vec2 safeXZ = nudgeCameraFromTrunks(uCamPos.xz);
  float groundY = forestFloorHeight(safeXZ);
  vec3 ro = vec3(safeXZ.x, groundY + 1.7 + uCamPos.y, safeXZ.y);

  vec3 sunDir = normalize(vec3(0.42, 0.23, 0.88));
  vec3 skyCol = renderDawnCanopySky(rd, sunDir);
  vec3 col = skyCol;

  // Primary raymarch through conifer grove
  float t = 0.08;
  float maxT = 46.0;
  vec2 hitInfo = vec2(10.0, 0.0);
  bool hit = false;

  for (int i = 0; i < 66; i++) {
    vec3 p = ro + rd * t;
    vec2 res = mapForest(p);
    if (res.x < 0.014 * (1.0 + t * 0.02)) {
      hitInfo = res;
      hit = true;
      break;
    }
    t += clamp(res.x * 0.78, 0.05, 1.15);
    if (t > maxT) {
      break;
    }
  }

  float finalDist = hit ? t : maxT;

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = forestNormal(pos);
    float diff = max(dot(n, sunDir), 0.0);
    float sh = sunVisibility(pos + n * 0.06, sunDir);
    float keyLight = dirShadowContrast(diff, sh);

    if (hitInfo.y > 0.5) {
      // Dark textured redwood/conifer bark with crisp warm amber rim lighting against deep shadows
      float barkNoise = ridgedFbm3(vec3(pos.x * 4.5, pos.y * 1.2, pos.z * 4.5));
      vec3 barkAlbedo = mix(vec3(0.032, 0.022, 0.018), vec3(0.11, 0.068, 0.044), barkNoise);
      vec3 pineShadow = vec3(0.018, 0.042, 0.040) * (0.4 + 0.6 * max(n.y, 0.0));

      float rim = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.4);
      float sunRimAlign = smoothstep(-0.15, 0.78, dot(rd, sunDir));
      vec3 amberRim = vec3(1.55, 0.86, 0.34) * rim * sunRimAlign * (0.28 + 0.95 * sh);

      col = barkAlbedo * (keyLight * vec3(1.52, 0.92, 0.44) + pineShadow * 0.85) + amberRim;
    } else {
      // Deep lush emerald-moss forest floor catching dappled morning sun patches
      float mossTex = fbm2(pos.xz * 1.9);
      float microMoss = ridgedFbm2(pos.xz * 6.5);
      vec3 mossDark = vec3(0.020, 0.056, 0.034);
      vec3 mossLit = vec3(0.095, 0.20, 0.072);
      vec3 mossAlbedo = mix(mossDark, mossLit, mossTex * 0.7 + microMoss * 0.3);

      vec3 pineAmbient = vec3(0.024, 0.058, 0.052) * 0.65;
      col = mossAlbedo * (keyLight * vec3(1.55, 0.96, 0.46) + pineAmbient);
    }

    // Controlled dark pine-teal distance depth so midground trunks remain sharply silhouetted
    float distFog = 1.0 - exp(-pow(max(t * 0.032, 0.0001), 1.45));
    vec3 shadowMist = mix(vec3(0.026, 0.058, 0.062), vec3(0.55, 0.36, 0.20), pow(max(dot(rd, sunDir), 0.0001), 4.0) * 0.65);
    col = mix(col, shadowMist, clamp(distFog * 0.82, 0.0, 0.82));
  }

  // Sharp volumetric golden light shafts (god rays) + controlled ground-hugging morning mist
  float sunPhase = 0.22 + 0.78 * pow(max(dot(rd, sunDir), 0.0001), 5.0);
  vec3 godRays = vec3(0.0);
  float groundMist = 0.0;
  float marchEnd = min(finalDist, 32.0);
  float stepLen = marchEnd / 12.0;

  for (int s = 0; s < 12; s++) {
    float ts = (float(s) + 0.5) * stepLen;
    vec3 sp = ro + rd * ts;
    float hAboveFloor = sp.y - forestFloorHeight(sp.xz);

    // Subtle ground-hugging mist density (kept restrained so trunks pop sharply)
    float mistLayer = exp(-max(hAboveFloor, 0.0) * 0.95) * (0.45 + 0.55 * noise2D(sp.xz * 0.25 + vec2(uTime * 0.06, 0.0)));
    groundMist += mistLayer * stepLen * 0.028;

    float litSample = sunVisibility(sp, sunDir);
    float beamWeight = (0.35 + 0.85 * exp(-max(hAboveFloor - 1.2, 0.0) * 0.24)) * stepLen;
    godRays += vec3(1.32, 0.82, 0.36) * litSample * beamWeight * 0.036 * sunPhase;
  }

  // Blend delicate low ground mist and crisp golden light shafts
  vec3 mistCol = mix(vec3(0.06, 0.12, 0.13), vec3(0.86, 0.58, 0.30), sunPhase * 0.65);
  col = mix(col, mistCol, clamp(groundMist, 0.0, 0.36));
  col += godRays;

  // Delicate slow-drifting golden pollen motes catching the sunbeams
  for (int m = 0; m < 3; m++) {
    float fm = float(m);
    float dSlice = 2.5 + fm * 3.4;
    if (dSlice > finalDist) {
      break;
    }
    vec3 mp = ro + rd * dSlice;
    mp.y -= uTime * (0.06 + fm * 0.02);
    mp.x += sin(uTime * 0.28 + fm * 2.3 + mp.z * 0.5) * 0.22;

    vec3 grid = floor(mp * 1.85);
    vec3 f = fract(mp * 1.85) - 0.5;
    vec3 rnd = hash33(grid + fm * 11.3);
    float distMote = length(f - (rnd - 0.5) * 0.58);
    float mote = exp(-distMote * distMote * 84.0) * step(0.79, rnd.x);
    float sparkle = 0.55 + 0.45 * sin(uTime * 1.5 + rnd.y * 18.0);
    col += vec3(1.55, 1.15, 0.56) * mote * sparkle * (0.28 + 0.72 * sunPhase) * 0.55;
  }

  col = postProcessColor(col, 1.08, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
