import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const BLACK_HOLE_HORIZON_FRAGMENT = `
${SPACE_GLSL_COMMON}

vec3 tiltToDiskFrame(vec3 p) {
  vec3 q = p;
  q.yz = rot2(0.23) * q.yz;
  q.xy = rot2(-0.10) * q.xy;
  return q;
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.12);

  vec3 ro = uCamPos;
  float camR = length(ro);
  if (camR < 3.4) {
    ro = normalize(ro + vec3(0.0, 0.0, -0.001)) * 3.4;
  }

  float rs = 1.48;
  vec3 p = ro;
  vec3 dir = rd;

  vec3 accumGlow = vec3(0.0);
  float transmittance = 1.0;
  bool captured = false;
  float minRadius = 100.0;

  // Smooth RK2 / midpoint-style gravitational geodesic integration
  for (int i = 0; i < 88; i++) {
    float r = length(p);
    minRadius = min(minRadius, r);

    if (r < rs) {
      captured = true;
      break;
    }

    if (r > 32.0 && dot(p, dir) > 0.0) {
      break;
    }

    float dt = clamp(0.095 * r, 0.040, 0.68);

    // Midpoint gravitational acceleration for accurate photon-sphere bending & Einstein ring
    float invR3 = 1.0 / max(r * r * r, 0.055);
    vec3 k1 = -1.72 * rs * p * invR3;
    vec3 midDir = normalize(dir + k1 * (0.5 * dt));
    vec3 midPosEst = p + midDir * (0.5 * dt);
    float rMid = length(midPosEst);
    float invRMid3 = 1.0 / max(rMid * rMid * rMid, 0.055);
    vec3 k2 = -1.72 * rs * midPosEst * invRMid3;

    vec3 nextDir = normalize(dir + k2 * dt);
    vec3 nextP = p + normalize(dir + nextDir) * dt;
    vec3 midP = 0.5 * (p + nextP);

    // Tilted relativistic accretion disk wrapping over the top and under the black hole shadow
    vec3 lp = tiltToDiskFrame(midP);
    float radXZ = length(lp.xz);
    float diskInner = rs * 1.40;
    float diskOuter = rs * 5.85;

    if (radXZ > diskInner && radXZ < diskOuter) {
      float radialNorm = (radXZ - diskInner) / max(diskOuter - diskInner, 0.001);
      float diskHalfH = mix(0.065, 0.34, pow(max(radialNorm, 0.0001), 0.85));
      float vRatio = lp.y / max(diskHalfH, 0.016);
      float verticalDensity = exp(-(vRatio * vRatio) * 3.1);

      if (verticalDensity > 0.005) {
        float angle = atan(lp.z, lp.x);
        // Differential Keplerian orbital shear stretching spiral filaments
        float omega = 0.52 + 1.18 / max(radXZ * 0.40, 0.42);
        float spiralAngle = angle + uTime * omega + 5.2 / max(radXZ, 0.42);

        vec2 shearCoord = vec2(cos(spiralAngle), sin(spiralAngle)) * (1.45 + radXZ * 0.45);
        float nFil = ridgedFbm2(shearCoord + vec2(radXZ * 0.92 - uTime * 0.18, 2.3));
        float nFine = fbm2(shearCoord * 2.8 - vec2(uTime * 0.25, radXZ * 0.65));
        float coolDustLane = smoothstep(0.58, 0.88, fbm2(shearCoord * 1.8 + vec2(7.1, 4.3)));

        float filaments = smoothstep(0.22, 0.88, nFil * 0.72 + nFine * 0.40) * (1.0 - coolDustLane * 0.58);
        float ringHarmonic = 0.32 + 0.68 * pow(max(0.5 + 0.5 * sin(radXZ * 6.4 + nFil * 4.5 - uTime * 0.7), 0.0001), 1.7);
        float radialProfile = smoothstep(0.0, 0.06, radialNorm) * (1.0 - smoothstep(0.36, 1.0, radialNorm));

        float density = verticalDensity * radialProfile * filaments * ringHarmonic;

        // Genuine relativistic Doppler beaming & gravitational redshift
        vec3 tangentDir = normalize(vec3(-lp.z, 0.0, lp.x) + vec3(0.0001));
        vec3 camDirDisk = normalize(tiltToDiskFrame(nextDir));
        float betaCos = clamp(dot(tangentDir, -camDirDisk), -1.0, 1.0);
        // Relativistic Doppler factor D = 1 / (gamma * (1 - beta * cos(theta)))
        float dopplerD = 1.0 / max(1.12 - 0.44 * betaCos, 0.48);
        float dopplerFlux = pow(max(dopplerD, 0.1), 2.5);

        // Temperature shifts: approaching edge -> incandescent blue-cream/white; receding -> deep amber/copper/burnt crimson
        float gravRedshift = smoothstep(0.0, 0.35, radialNorm);
        vec3 blueCream = vec3(1.55, 1.68, 1.92);
        vec3 creamWhite = vec3(1.85, 1.68, 1.38);
        vec3 vividAmber = vec3(1.32, 0.58, 0.14);
        vec3 burntCrimson = vec3(0.46, 0.055, 0.032);

        vec3 basePlasma = mix(creamWhite, vividAmber, gravRedshift);
        basePlasma = mix(basePlasma, burntCrimson, smoothstep(0.30, 0.90, radialNorm));
        // Apply relativistic blue-shift on approaching limb and dimming/red-shift on receding limb
        vec3 shiftedPlasma = mix(
          basePlasma * vec3(1.05, 0.62, 0.38),
          mix(basePlasma, blueCream, 0.52),
          smoothstep(-0.75, 0.85, betaCos)
        );

        float stepEmission = density * dt * 1.18 * dopplerFlux;
        accumGlow += shiftedPlasma * stepEmission * transmittance;
        transmittance *= exp(-density * dt * (0.88 + coolDustLane * 0.65));
        if (transmittance < 0.02) {
          break;
        }
      }
    }

    p = nextP;
    dir = nextDir;
  }

  vec3 col = accumGlow;

  if (!captured) {
    // Bent final ray direction samples crisp pinpoint stars & Milky Way dust band (creating real Einstein arcs)
    vec3 skyBg = galacticPlaneBand(dir) + astronomicalStarfield(dir, 1.05, 0.08);
    col += skyBg * transmittance;

    // Razor-sharp primary photon ring tightly hugging the shadow edge + faint secondary lensed ring shimmer
    float pr1 = (minRadius - rs * 1.025) * 18.0;
    float pr2 = (minRadius - rs * 1.11) * 11.0;
    float photonRing1 = exp(-(pr1 * pr1));
    float photonRing2 = exp(-(pr2 * pr2)) * 0.28;
    col += vec3(1.95, 1.52, 1.02) * photonRing1 * 0.88;
    col += vec3(1.25, 0.78, 0.42) * photonRing2;
  }

  col = postProcessColor(col, 1.08, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
