import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const VOLCANIC_MAGMA_WORLD_FRAGMENT = `
${SPACE_GLSL_COMMON}

float lavaChannelMask(vec2 p) {
  vec2 warp = vec2(fbm2(p * 0.12), fbm2(p * 0.12 + vec2(9.2, 4.1))) - 0.5;
  vec2 q = p * 0.14 + warp * 1.25;
  float river = 1.0 - abs(noise2D(q) * 2.0 - 1.0);
  float cracks = 1.0 - abs(noise2D(q * 2.6 + vec2(3.1, 7.7)) * 2.0 - 1.0);
  float mainRiver = smoothstep(0.77, 0.96, river);
  float thinFissure = smoothstep(0.87, 0.988, cracks) * 0.88;
  return clamp(max(mainRiver, thinFissure), 0.0, 1.0);
}

float volcanicHeight(vec2 p) {
  float lava = lavaChannelMask(p);
  float crustBlocks = ridgedFbm2(p * 0.19 + vec2(2.3, 6.7)) * 2.35;
  float coarseRelief = fbm2(p * 0.045) * 3.1;
  float microRock = ridgedFbm2(p * 0.92) * 0.36;
  float rockH = coarseRelief + crustBlocks + microRock - 1.15;
  return mix(rockH, -1.65, smoothstep(0.18, 0.72, lava));
}

vec3 volcanicNormal(vec2 p, float dist) {
  float eps = clamp(0.042 + dist * 0.0035, 0.042, 0.30);
  float hL = volcanicHeight(p - vec2(eps, 0.0));
  float hR = volcanicHeight(p + vec2(eps, 0.0));
  float hD = volcanicHeight(p - vec2(0.0, eps));
  float hU = volcanicHeight(p + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

// Physically grounded blackbody cooling lava ramp: obsidian plates -> cherry-red margins -> molten scarlet/orange -> incandescent yellow-white
vec3 magmaBlackbody(float heat) {
  vec3 obsidianPlate = vec3(0.012, 0.012, 0.016);
  vec3 dullCherry = vec3(0.46, 0.032, 0.018);
  vec3 moltenScarlet = vec3(1.48, 0.28, 0.03);
  vec3 yellowWhite = vec3(2.55, 2.08, 1.05);

  vec3 c = mix(obsidianPlate, dullCherry, smoothstep(0.06, 0.32, heat));
  c = mix(c, moltenScarlet, smoothstep(0.30, 0.68, heat));
  c = mix(c, yellowWhite, smoothstep(0.68, 0.98, heat));
  return c;
}

vec3 renderVolcanicSky(vec3 rd) {
  float h = clamp(rd.y, 0.0, 1.0);
  // Deep moody volcanic sky tinted faintly crimson only low near the eruption horizon
  vec3 eruptionHorizon = vec3(0.24, 0.042, 0.022);
  vec3 zenithVoid = vec3(0.008, 0.008, 0.014);
  vec3 sky = mix(eruptionHorizon, zenithVoid, pow(max(h, 0.0001), 0.44));

  if (rd.y > 0.01) {
    vec2 cuv = rd.xz / max(rd.y + 0.16, 0.06) * 0.42 + vec2(uTime * 0.012, -uTime * 0.008);
    float ash = fbm2(cuv * 2.2);
    float billowing = fbm2(cuv * 4.4 + vec2(ash * 1.4, uTime * 0.01));
    float ashMask = smoothstep(0.38, 0.84, ash) * smoothstep(0.01, 0.24, rd.y);
    float underLit = smoothstep(0.42, 0.84, billowing) * exp(-rd.y * 3.8);
    vec3 darkAsh = vec3(0.014, 0.012, 0.016);
    vec3 emberGlow = vec3(0.92, 0.18, 0.035) * underLit * 0.58;
    sky = mix(sky, darkAsh + emberGlow, ashMask * 0.88);
  }

  return sky;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float safeGround = max(volcanicHeight(uCamPos.xz), -0.45);
  vec3 ro = vec3(uCamPos.x, safeGround + 2.0 + uCamPos.y, uCamPos.z);

  vec3 col = renderVolcanicSky(rd);

  float t = 0.08;
  float maxT = 115.0;
  bool hit = false;
  float prevT = t;

  for (int i = 0; i < 74; i++) {
    vec3 p = ro + rd * t;
    float h = p.y - volcanicHeight(p.xz);
    if (h < 0.014 * (1.0 + t * 0.028)) {
      float lo = prevT;
      float hi = t;
      for (int j = 0; j < 4; j++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - volcanicHeight(mp.xz) < 0.0) {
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
    t += max(h * 0.50, 0.07 + t * 0.016);
    if (t > maxT) {
      break;
    }
  }

  float finalDist = hit ? t : maxT;

  if (hit) {
    vec3 pos = ro + rd * t;
    vec3 n = volcanicNormal(pos.xz, t);
    float lavaMask = lavaChannelMask(pos.xz);

    // Localized subtle heat-haze shimmer right above active magma rivers
    float shimmer = (noise2D(pos.xz * 2.8 + vec2(0.0, uTime * 3.2)) - 0.5) * 0.045 * lavaMask;
    float flow = fbm2((pos.xz + shimmer) * 0.65 - vec2(uTime * 0.16, uTime * 0.11));
    float pulse = 0.86 + 0.14 * sin(uTime * 1.15 + flow * 5.0);

    // Cooled shrinkage-crack polygons inside molten channels
    float crustPolys = smoothstep(0.68, 0.88, ridgedFbm2(pos.xz * 1.35 + flow * 0.4));
    float activeMagma = smoothstep(0.28, 0.82, lavaMask);
    float magmaHeat = clamp((lavaMask * 0.90 + flow * 0.42 - crustPolys * 0.46) * pulse, 0.0, 1.0);

    // Distinguish specular glassy obsidian basalt ridges from rough matte dark ash hollows
    float basaltRidge = ridgedFbm2(pos.xz * 1.55);
    float glassyMask = smoothstep(0.55, 0.86, basaltRidge);
    vec3 matteAsh = vec3(0.010, 0.010, 0.013);
    vec3 obsidianGlass = vec3(0.026, 0.024, 0.030);
    vec3 rockAlbedo = mix(matteAsh, obsidianGlass, glassyMask);

    // Accurate directional upward lava-bounce vector illuminating lower undersides & bevels of nearby boulders
    float lE = lavaChannelMask(pos.xz + vec2(0.75, 0.0));
    float lW = lavaChannelMask(pos.xz - vec2(0.75, 0.0));
    float lN = lavaChannelMask(pos.xz + vec2(0.0, 0.75));
    float lS = lavaChannelMask(pos.xz - vec2(0.0, 0.75));
    float nearbyLava = max(max(lE, lW), max(lN, lS));
    vec3 lavaDir = normalize(vec3(lE - lW, -0.55, lN - lS) + vec3(0.0, -0.001, 0.0));
    float upCatch = max(dot(n, lavaDir), 0.0) * 0.8 + clamp(1.0 - max(n.y, 0.0), 0.0, 1.0) * 0.45;
    vec3 bounceLight = vec3(1.65, 0.34, 0.045) * nearbyLava * upCatch * 1.25;

    // Bright molten orange Fresnel glints on glassy obsidian edges
    float fresnel = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0001), 3.6) * glassyMask;
    vec3 glassyRim = vec3(1.42, 0.42, 0.08) * fresnel * (0.28 + 0.95 * nearbyLava);

    vec3 crustLit = rockAlbedo * (0.22 + bounceLight * 4.2) + glassyRim;
    vec3 lavaEmission = magmaBlackbody(magmaHeat);
    vec3 surface = mix(crustLit, lavaEmission, activeMagma);

    float distFog = 1.0 - exp(-pow(max(t * 0.0135, 0.0001), 1.48));
    vec3 ashFog = vec3(0.14, 0.032, 0.018);
    col = mix(surface, ashFog, clamp(distFog * 0.86, 0.0, 0.86));
  }

  // Crisp rising embers with natural buoyancy curves
  for (int e = 0; e < 3; e++) {
    float fe = float(e);
    float dSlice = 2.2 + fe * 3.0;
    if (dSlice > finalDist) {
      break;
    }
    vec3 ep = ro + rd * dSlice;
    ep.y -= uTime * (0.88 + fe * 0.24);
    ep.x += sin(uTime * 0.85 + fe * 2.4 + ep.y * 0.75) * 0.30;

    vec3 cell = floor(ep * 1.85);
    vec3 f = fract(ep * 1.85) - 0.5;
    vec3 rnd = hash33(cell + fe * 13.1);
    float distEmber = length(f - (rnd - 0.5) * 0.56);
    float spark = exp(-distEmber * distEmber * 105.0) * step(0.82, rnd.x);
    float flicker = 0.48 + 0.52 * sin(uTime * 5.0 + rnd.y * 28.0);
    col += mix(vec3(1.85, 0.42, 0.04), vec3(2.45, 1.72, 0.58), rnd.z) * spark * flicker * 0.82;
  }

  col = postProcessColor(col, 1.08, 0.25, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
