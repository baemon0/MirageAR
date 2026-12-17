import { GLSL_COMMON_HEADER } from '../common';

export const CLOUD_SEA_SUMMIT_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Dark textured granite summit overlook in foreground + distant alpine peaks piercing clouds
float graniteHeight(vec2 p) {
  // Foreground summit ridge centered near origin so viewer stands on a dramatic rocky overlook
  float distFromSummit = length((p - vec2(0.0, -1.5)) * vec2(0.11, 0.095));
  float overlookShape = exp(-distFromSummit * distFromSummit * 1.85) * 6.8;
  float graniteDetail = ridgedFbm2(p * 0.24 + vec2(4.1, 2.7)) * 1.45 +
                        fbm2(p * 0.85) * 0.32;
  float foregroundRidge = overlookShape + graniteDetail * smoothstep(0.15, 0.9, overlookShape * 0.22) - 4.4;

  // Distinct dark distant jagged peaks piercing upward through the cloud sea horizon
  float farMask = smoothstep(32.0, 62.0, length(p));
  float farRidge = pow(max(ridgedFbm2(p * 0.022 + vec2(11.3, 6.4)), 0.0001), 1.75) * 20.5 - 8.2;
  float farPeaks = mix(-14.0, farRidge, farMask);

  return max(foregroundRidge, farPeaks);
}

// Sculpted billowy undulating sea of cumulus clouds below the summit
float cloudSeaHeight(vec2 p) {
  vec2 drift = vec2(uTime * 0.42, -uTime * 0.16);
  vec2 q = p * 0.055 + drift * 0.055;
  float billows = fbm2(q) * 2.6;
  float puffs = pow(max(1.0 - abs(noise2D(q * 2.35 + vec2(3.1, 7.4)) * 2.0 - 1.0), 0.0001), 1.35) * 1.15;
  float finePuffs = fbm2(q * 5.2 - drift * 0.08) * 0.36;
  return -3.85 + billows + puffs + finePuffs;
}

vec3 graniteNormal(vec2 p, float dist) {
  float eps = clamp(0.045 + dist * 0.0035, 0.045, 0.42);
  float hL = graniteHeight(p - vec2(eps, 0.0));
  float hR = graniteHeight(p + vec2(eps, 0.0));
  float hD = graniteHeight(p - vec2(0.0, eps));
  float hU = graniteHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

vec3 cloudNormal(vec2 p, float dist) {
  float eps = clamp(0.28 + dist * 0.008, 0.28, 1.35);
  float hL = cloudSeaHeight(p - vec2(eps, 0.0));
  float hR = cloudSeaHeight(p + vec2(eps, 0.0));
  float hD = cloudSeaHeight(p - vec2(0.0, eps));
  float hU = cloudSeaHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

vec3 renderSunriseSky(vec3 rd, vec3 sunDir) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Crisp alpine sunrise: warm coral-gold horizon -> soft rose-peach -> deep clear cerulean zenith
  vec3 horizonCol = vec3(1.12, 0.56, 0.30);
  vec3 midSkyCol = vec3(0.46, 0.44, 0.58);
  vec3 zenithCol = vec3(0.055, 0.175, 0.42);

  vec3 sky = mix(horizonCol, midSkyCol, pow(max(h, 0.0001), 0.34));
  sky = mix(sky, zenithCol, pow(max(h, 0.0001), 0.72));

  float sunAmt = max(dot(rd, sunDir), 0.0001);
  sky += vec3(1.18, 0.62, 0.26) * pow(sunAmt, 6.0) * 0.56;
  sky += vec3(1.45, 1.05, 0.64) * pow(sunAmt, 44.0) * 0.82;
  float sunDisc = smoothstep(0.9987, 0.9995, sunAmt);
  sky += vec3(2.5, 2.05, 1.35) * sunDisc;

  // Subtle diagonal crepuscular god rays sweeping cleanly across the sunrise sky
  vec3 rayRight = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
  vec3 rayUp = normalize(cross(sunDir, rayRight));
  vec2 sunPlane = vec2(dot(rd, rayRight), dot(rd, rayUp));
  float rayAng = atan(sunPlane.y, sunPlane.x);
  float shafts = pow(max(0.5 + 0.5 * sin(rayAng * 14.0 + fbm2(vec2(rayAng * 2.5, uTime * 0.05)) * 3.5), 0.0001), 3.0);
  float rayMask = pow(sunAmt, 3.2) * smoothstep(-0.18, 0.28, rd.y);
  sky += vec3(1.15, 0.76, 0.42) * shafts * rayMask * 0.26;

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Ground viewer smoothly atop the granite mountain overlook ledge
  vec2 clampedWalk = clamp(uCamPos.xz, vec2(-5.5, -5.5), vec2(5.5, 5.5));
  float ledgeY = max(graniteHeight(clampedWalk), -0.6);
  vec3 ro = vec3(clampedWalk.x, ledgeY + 1.75 + uCamPos.y, clampedWalk.y);

  vec3 sunDir = normalize(vec3(0.46, 0.145, 0.875));
  vec3 col = renderSunriseSky(rd, sunDir);

  // Pass 1: Raymarch granite foreground ledge & distant piercing alpine peaks
  float tRock = 0.08;
  float maxRockT = 165.0;
  bool hitRock = false;
  float prevRockT = tRock;

  for (int i = 0; i < 72; i++) {
    vec3 p = ro + rd * tRock;
    float h = p.y - graniteHeight(p.xz);
    if (h < 0.015 * (1.0 + tRock * 0.03)) {
      float lo = prevRockT;
      float hi = tRock;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - graniteHeight(mp.xz) < 0.0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      tRock = 0.5 * (lo + hi);
      hitRock = true;
      break;
    }
    prevRockT = tRock;
    tRock += max(h * 0.50, 0.08 + tRock * 0.018);
    if (tRock > maxRockT) {
      break;
    }
  }

  // Pass 2: Raymarch undulating sea of sculpted cumulus clouds below
  float tCloud = 0.6;
  float maxCloudT = 165.0;
  bool hitCloud = false;
  float prevCloudT = tCloud;

  if (rd.y < 0.08) {
    for (int i = 0; i < 62; i++) {
      vec3 p = ro + rd * tCloud;
      float h = p.y - cloudSeaHeight(p.xz);
      if (h < 0.04 * (1.0 + tCloud * 0.025)) {
        float lo = prevCloudT;
        float hi = tCloud;
        for (int j = 0; j < 3; j++) {
          float mid = 0.5 * (lo + hi);
          vec3 mp = ro + rd * mid;
          if (mp.y - cloudSeaHeight(mp.xz) < 0.0) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        tCloud = 0.5 * (lo + hi);
        hitCloud = true;
        break;
      }
      prevCloudT = tCloud;
      tCloud += max(h * 0.54, 0.16 + tCloud * 0.024);
      if (tCloud > maxCloudT) {
        break;
      }
    }
  }

  float sunScatter = pow(max(dot(rd, sunDir), 0.0001), 4.5);

  if (hitRock && (!hitCloud || tRock < tCloud)) {
    vec3 pos = ro + rd * tRock;
    vec3 n = graniteNormal(pos.xz, tRock);
    float diff = max(dot(n, sunDir), 0.0);
    float hAvg = 0.5 * (
      graniteHeight(pos.xz + vec2(0.85, 0.0)) +
      graniteHeight(pos.xz - vec2(0.85, 0.0))
    );
    float ao = heightCreviceAO(pos.y, hAvg, 0.42);

    // Sharp dark textured alpine granite with golden sunrise rim lighting
    float rockGrain = ridgedFbm2(pos.xz * 1.45);
    vec3 graniteDark = mix(vec3(0.032, 0.038, 0.048), vec3(0.11, 0.115, 0.128), rockGrain);
    vec3 keySun = vec3(1.55, 0.88, 0.44) * diff;
    vec3 coolSkyFill = vec3(0.10, 0.18, 0.34) * (0.25 + 0.75 * max(n.y, 0.0)) * 0.45;

    vec3 halfV = normalize(sunDir - rd);
    float rockSpec = pow(max(dot(n, halfV), 0.0001), 24.0) * 0.25 * diff;
    float rim = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.6) * smoothstep(-0.1, 0.6, dot(rd, sunDir));

    vec3 rockCol = graniteDark * (keySun + coolSkyFill) * ao;
    rockCol += vec3(1.35, 0.78, 0.38) * (rockSpec + rim * 0.32);

    // Atmospheric distance depth separating distant piercing peaks cleanly
    float distFog = 1.0 - exp(-pow(max(tRock * 0.0075, 0.0001), 1.5));
    vec3 mistCol = mix(vec3(0.24, 0.32, 0.48), vec3(1.02, 0.60, 0.34), sunScatter * 0.72);
    col = mix(rockCol, mistCol, clamp(distFog * 0.78, 0.0, 0.78));
  } else if (hitCloud) {
    vec3 pos = ro + rd * tCloud;
    vec3 n = cloudNormal(pos.xz, tCloud);
    float diff = max(dot(n, sunDir), 0.0);

    // Sculpted high-contrast cumulus tops (warm golden ivory) vs cool slate-blue troughs
    float troughMask = smoothstep(-3.2, -0.45, pos.y);
    float sunFacing = clamp(diff * 0.85 + 0.15 * troughMask, 0.0, 1.0);
    float forwardScatter = pow(max(dot(rd, sunDir), 0.0001), 7.0);

    vec3 troughSlate = vec3(0.08, 0.14, 0.26);
    vec3 midBlueGrey = vec3(0.32, 0.38, 0.52);
    vec3 litIvory = vec3(1.22, 0.94, 0.70);

    vec3 cloudCol = mix(troughSlate, midBlueGrey, troughMask * 0.85);
    cloudCol = mix(cloudCol, litIvory, pow(max(sunFacing, 0.0001), 1.35));
    // Crisp golden silver-lining along sunlit cloud billows + subtle crepuscular glow
    cloudCol += vec3(1.35, 0.82, 0.38) * forwardScatter * (0.32 + 0.55 * troughMask);

    float horizonFog = 1.0 - exp(-pow(max(tCloud * 0.0078, 0.0001), 1.48));
    vec3 horizonCol = mix(vec3(0.45, 0.44, 0.58), vec3(1.08, 0.58, 0.30), sunScatter * 0.82);
    col = mix(cloudCol, horizonCol, clamp(horizonFog * 0.9, 0.0, 0.9));
  }

  col = postProcessColor(col, 1.06, 0.22, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
