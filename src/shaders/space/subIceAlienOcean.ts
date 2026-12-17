import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const SUB_ICE_ALIEN_OCEAN_FRAGMENT = `
${SPACE_GLSL_COMMON}

float iceCeilingHeight(vec2 p) {
  float macroDome = fbm2(p * 0.085 + vec2(3.1, 7.2)) * 2.6;
  float keels = ridgedFbm2(p * 0.24 + vec2(1.4, 5.8)) * -2.05;
  float fractures = smoothstep(0.70, 0.96, ridgedFbm2(p * 0.34 + vec2(8.1, 2.3))) * 1.50;
  return 2.65 + macroDome + keels + fractures;
}

vec3 iceCeilingNormal(vec2 p, float dist) {
  float eps = clamp(0.05 + dist * 0.004, 0.05, 0.32);
  float hL = iceCeilingHeight(p - vec2(eps, 0.0));
  float hR = iceCeilingHeight(p + vec2(eps, 0.0));
  float hD = iceCeilingHeight(p - vec2(0.0, eps));
  float hU = iceCeilingHeight(p + vec2(0.0, eps));
  return normalize(vec3(hR - hL, -2.0 * eps, hU - hD));
}

float iceFractureGlow(vec2 p) {
  float r1 = ridgedFbm2(p * 0.34 + vec2(8.1, 2.3));
  float r2 = ridgedFbm2(rot2(0.6) * p * 0.64 + vec2(2.7, 9.4));
  float mainCrack = smoothstep(0.68, 0.95, r1);
  float subCrack = smoothstep(0.77, 0.97, r2) * 0.62;
  return clamp(max(mainCrack, subCrack), 0.0, 1.0);
}

float waterCausticPattern(vec2 p) {
  float t = uTime * 0.44;
  vec2 q1 = rot2(0.35) * p * 0.95 + vec2(t * 0.22, -t * 0.14);
  vec2 q2 = rot2(-0.55) * p * 1.30 - vec2(t * 0.18, t * 0.20);
  float c1 = 1.0 - abs(noise2D(q1) * 2.0 - 1.0);
  float c2 = 1.0 - abs(noise2D(q2) * 2.0 - 1.0);
  return pow(max(c1 * c2, 0.0001), 2.4) * 1.95;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  float ceilHere = iceCeilingHeight(uCamPos.xz);
  float floatY = min(clamp(uCamPos.y, -7.5, ceilHere - 1.85), ceilHere - 1.85);
  vec3 ro = vec3(uCamPos.x, floatY, uCamPos.z);

  vec3 lightDir = normalize(vec3(0.24, 0.94, 0.24));

  // Beer-Lambert spectral underwater extinction (red absorbs fastest, blue travels furthest)
  vec3 sigmaExtinct = vec3(0.28, 0.088, 0.052);

  // Snell's window directional skylight concentrated toward zenith, shifting to Prussian blue & pitch abyss below
  float snellCone = smoothstep(0.45, 0.94, max(rd.y, 0.0));
  vec3 pitchAbyss = vec3(0.0015, 0.005, 0.016);
  vec3 prussianBlue = vec3(0.008, 0.044, 0.098);
  vec3 zenithAqua = vec3(0.055, 0.28, 0.42);

  float upBias = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 waterBg = mix(pitchAbyss, prussianBlue, smoothstep(0.16, 0.58, upBias));
  waterBg = mix(waterBg, zenithAqua, snellCone * 0.72);

  vec3 col = waterBg;
  float hitDist = 42.0;

  if (rd.y > -0.05) {
    float t = 0.12;
    float maxT = 44.0;
    bool hitIce = false;
    float prevT = t;

    for (int i = 0; i < 62; i++) {
      vec3 p = ro + rd * t;
      float h = iceCeilingHeight(p.xz) - p.y;
      if (h < 0.016 * (1.0 + t * 0.03)) {
        float lo = prevT;
        float hi = t;
        for (int j = 0; j < 3; j++) {
          float mid = 0.5 * (lo + hi);
          vec3 mp = ro + rd * mid;
          if (iceCeilingHeight(mp.xz) - mp.y < 0.0) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        t = 0.5 * (lo + hi);
        hitIce = true;
        break;
      }
      prevT = t;
      t += max(h * 0.52, 0.08 + t * 0.022);
      if (t > maxT) {
        break;
      }
    }

    if (hitIce) {
      hitDist = t;
      vec3 pos = ro + rd * t;
      vec3 n = iceCeilingNormal(pos.xz, t);

      float fracGlow = iceFractureGlow(pos.xz);
      float caustics = waterCausticPattern(pos.xz);
      float diff = max(dot(n, -lightDir), 0.0);

      // Snell's window concentrates daylight transmission along steep overhead rays
      float snellWeight = 0.25 + 0.75 * smoothstep(0.28, 0.88, max(rd.y, 0.0));
      vec3 thickIce = vec3(0.018, 0.085, 0.165);
      vec3 fractureCyan = vec3(0.42, 1.15, 1.28) * snellWeight;
      vec3 iceCol = mix(thickIce, fractureCyan, fracGlow * 0.90);
      iceCol += vec3(0.16, 0.64, 0.78) * caustics * (0.24 + 0.40 * diff);

      // Beer-Lambert spectral attenuation along water path length
      vec3 beerTrans = exp(-t * sigmaExtinct);
      col = iceCol * beerTrans + waterBg * (1.0 - beerTrans);
    }
  }

  // Diagonal volumetric cyan light shafts modulated by Beer-Lambert attenuation
  vec3 shafts = vec3(0.0);
  float marchLen = min(hitDist, 24.0);
  float stepLen = marchLen / 10.0;
  float forwardScatter = 0.32 + 0.68 * hgPhase(dot(rd, lightDir), 0.55);

  for (int s = 0; s < 10; s++) {
    float ts = (float(s) + 0.5) * stepLen;
    vec3 sp = ro + rd * ts;
    vec2 projXZ = sp.xz + lightDir.xz * max(iceCeilingHeight(sp.xz) - sp.y, 0.0) * 0.35;
    float crackLight = iceFractureGlow(projXZ);
    vec3 depthTrans = exp(-max(2.6 - sp.y, 0.0) * sigmaExtinct * 1.4);
    shafts += vec3(0.18, 0.72, 0.86) * crackLight * depthTrans * stepLen * 0.036 * forwardScatter;
  }
  col += shafts;

  // Depth-sorted sparse marine-snow specks giving tangible scale
  for (int m = 0; m < 3; m++) {
    float fm = float(m);
    float dSlice = 2.0 + fm * 3.0;
    if (dSlice > hitDist) {
      break;
    }
    vec3 mp = ro + rd * dSlice;
    mp.x -= uTime * (0.26 + fm * 0.08);
    mp.y += sin(uTime * 0.52 + fm * 2.0 + mp.z * 0.5) * 0.15;

    vec3 cell = floor(mp * 1.75);
    vec3 f = fract(mp * 1.75) - 0.5;
    vec3 rnd = hash33(cell + fm * 11.7);
    float dSpeck = length(f - (rnd - 0.5) * 0.58);
    float speck = exp(-dSpeck * dSpeck * 84.0) * step(0.81, rnd.x);
    vec3 bioCol = mix(vec3(0.26, 0.90, 1.0), vec3(0.55, 0.96, 0.86), rnd.z);
    col += bioCol * speck * exp(-dSlice * 0.12) * 0.56;
  }

  col = postProcessColor(col, 1.10, 0.24, 1.15);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
