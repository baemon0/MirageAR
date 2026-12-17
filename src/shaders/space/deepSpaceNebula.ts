import { SPACE_GLSL_COMMON } from '../spaceCommon';

export const DEEP_SPACE_NEBULA_FRAGMENT = `
${SPACE_GLSL_COMMON}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.08);
  vec3 ro = uCamPos;

  // Hash ray-jitter eliminates raymarching slice banding cleanly
  float jitter = hash12(gl_FragCoord.xy + fract(uTime) * 37.0) * 0.34;

  // Central young luminous O/B star cluster illuminating photo-ionized pillar edges
  vec3 clusterPos = vec3(0.6, 0.8, 3.8);

  vec3 accumEmission = vec3(0.0);
  // RGB Beer-Lambert transmittance (dense dust reddens starlight naturally before extinguishing)
  vec3 transmittance = vec3(1.0);

  float t = 1.2 + jitter;
  float dt = 0.54;

  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * t;
    vec3 q = p * 0.20;
    q.xz = rot2(uTime * 0.008 + t * 0.014) * q.xz;

    float fBase = fbm3(q + vec3(0.0, uTime * 0.006, 0.0));
    float fDetail = ridgedFbm3(q * 1.9 + vec3(fBase * 1.3));

    // Dense dark Bok globules / molecular dust pillars obscuring brighter hot gas behind them
    float pillarNoise = fbm3(q * 1.35 + vec3(6.2, 3.1, 10.4));
    float bokPillar = smoothstep(0.50, 0.78, pillarNoise);

    float gasDensity = smoothstep(0.28, 0.78, fBase * 0.65 + fDetail * 0.35) * exp(-max(length(p.xy) - 6.8, 0.0) * 0.068);
    float dustDensity = bokPillar * 1.65 * exp(-max(length(p.xy) - 6.2, 0.0) * 0.08);

    if (gasDensity > 0.004 || dustDensity > 0.004) {
      // Astrophysical Hubble/JWST palette: H-alpha muted ruby-crimson, O-III luminous cyan-teal, S-II muted copper-gold rims
      vec3 hAlphaRuby = vec3(0.62, 0.12, 0.22);
      vec3 oThreeCyan = vec3(0.10, 0.62, 0.74);
      vec3 sTwoCopper = vec3(0.92, 0.52, 0.22);

      float ionPhase = fbm3(q * 0.95 + vec3(2.4, 5.8, 1.3));
      vec3 gasCol = mix(hAlphaRuby, oThreeCyan, smoothstep(0.32, 0.72, ionPhase));

      // Crisp photo-ionized rims along the edges of dark Bok globules facing the central OB star cluster
      vec3 toCluster = normalize(clusterPos - p + vec3(0.0, 0.0, 1e-5));
      float rimEdge = smoothstep(0.42, 0.60, pillarNoise) * (1.0 - smoothstep(0.60, 0.78, pillarNoise));
      float clusterProximity = exp(-length(clusterPos - p) * 0.11);
      vec3 photoIonRim = mix(sTwoCopper, vec3(0.68, 0.94, 1.08), 0.38) * rimEdge * (0.45 + 1.35 * clusterProximity);

      vec3 stepEmit = (gasCol * gasDensity * 0.52 + photoIonRim * 0.65) * dt;
      accumEmission += stepEmit * transmittance;

      // Coupled Beer-Lambert absorption & selective dust reddening
      vec3 sigmaDust = vec3(0.55, 0.85, 1.25) * dustDensity + vec3(0.28, 0.32, 0.38) * gasDensity;
      transmittance *= exp(-sigmaDust * dt);
      if (max(transmittance.r, max(transmittance.g, transmittance.b)) < 0.03) {
        break;
      }
    }

    t += dt;
    dt *= 1.036;
  }

  // Background astronomical starfield & Milky Way band dimmed and reddened naturally by dust transmittance
  vec3 bgSky = galacticPlaneBand(rd) + astronomicalStarfield(rd, 1.08, 0.07);
  vec3 col = accumEmission + bgSky * transmittance;

  // Crisp luminous young OB stars inside the central cluster
  vec3 clusterDir = normalize(clusterPos - ro + vec3(0.0, 0.0, 1e-5));
  float cDot = dot(rd, clusterDir);
  if (length(clusterPos - ro) > 0.5) {
    col += analyticAiryGlow(cDot, 220.0, vec3(0.72, 0.88, 1.08)) * transmittance * 1.15;
  }

  col = postProcessColor(col, 1.12, 0.24, 1.14);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
