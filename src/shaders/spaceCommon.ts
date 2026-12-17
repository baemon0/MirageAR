import { GLSL_COMMON_HEADER } from './common';

export const SPACE_GLSL_COMMON = `
${GLSL_COMMON_HEADER}

// Realistic stellar spectral color ramp (M soft muted orange-red -> G/K warm cream-gold -> A/F white -> O/B pale ice-blue)
vec3 blackbodyStarColor(float temp01) {
  float t = clamp(temp01, 0.0, 1.0);
  vec3 mRedOrange = vec3(1.00, 0.56, 0.30);
  vec3 gkCreamGold = vec3(1.00, 0.88, 0.66);
  vec3 afNeutralWhite = vec3(0.98, 0.98, 1.00);
  vec3 obIceBlue = vec3(0.68, 0.84, 1.04);

  vec3 col = mix(mRedOrange, gkCreamGold, smoothstep(0.0, 0.38, t));
  col = mix(col, afNeutralWhite, smoothstep(0.38, 0.72, t));
  col = mix(col, obIceBlue, smoothstep(0.72, 1.0, t));
  return col;
}

// Tight physical Airy/diffraction halo falloff around bright astronomical emitters
vec3 analyticAiryGlow(float cosAngle, float sharpness, vec3 tint) {
  float a = max(cosAngle, 0.0001);
  float core = pow(a, sharpness);
  float wing = pow(a, max(sharpness * 0.18, 1.5)) * 0.28;
  return tint * (core + wing);
}

// Henyey-Greenstein phase function for realistic Mie forward scattering in dusty atmospheres & nebulae
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * clamp(cosTheta, -1.0, 1.0), 0.0005);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}

// Multi-layer crisp sub-pixel circular starfield with power-law brightness & zero cartoonish twinkling
vec3 astronomicalStarfield(vec3 dir, float density, float minBrightness) {
  vec3 d = normalize(dir + vec3(0.0, 0.0, 1e-5));
  vec3 stars = vec3(0.0);

  // Layer 1: Thousands of ultra-fine faint pinpoint background stars
  vec3 p1 = d * (230.0 * density);
  vec3 id1 = floor(p1);
  vec3 f1 = fract(p1) - 0.5;
  vec3 rnd1 = hash33(id1 + vec3(1.7, 3.1, 7.3));
  float dist1 = length(f1 - (rnd1 - 0.5) * 0.62);
  float exists1 = step(0.865, rnd1.x);
  float mag1 = pow(max(fract(rnd1.x * 19.7), 0.0001), 4.2);
  float spot1 = smoothstep(0.095, 0.006, dist1) * exists1;
  stars += blackbodyStarColor(rnd1.y) * spot1 * (minBrightness + mag1 * 0.85);

  // Layer 2: Sparse crisp mid-magnitude stars
  vec3 p2 = d * (125.0 * density) + vec3(19.3, 7.1, 11.4);
  vec3 id2 = floor(p2);
  vec3 f2 = fract(p2) - 0.5;
  vec3 rnd2 = hash33(id2);
  float dist2 = length(f2 - (rnd2 - 0.5) * 0.58);
  float exists2 = step(0.942, rnd2.x);
  float mag2 = pow(max(fract(rnd2.z * 23.1), 0.0001), 3.4);
  float spot2 = smoothstep(0.092, 0.005, dist2) * exists2;
  stars += blackbodyStarColor(rnd2.y) * spot2 * (0.42 + mag2 * 1.45);

  // Layer 3: Very rare brighter navigational stars with delicate tight optical Airy/diffraction glow
  vec3 p3 = d * (48.0 * density) + vec3(5.9, 13.7, 29.3);
  vec3 id3 = floor(p3);
  vec3 f3 = fract(p3) - 0.5;
  vec3 rnd3 = hash33(id3);
  vec3 delta3 = f3 - (rnd3 - 0.5) * 0.48;
  float dist3 = length(delta3);
  float exists3 = step(0.978, rnd3.x);
  float core3 = exp(-(dist3 * dist3) * 260.0) * exists3;
  float halo3 = exp(-dist3 * 16.0) * exists3 * 0.16;
  // Subtle tight cross-diffraction glint on rarest bright stars
  float crossSpike = (exp(-abs(delta3.x) * 65.0) * exp(-abs(delta3.y) * 9.0) +
                      exp(-abs(delta3.y) * 65.0) * exp(-abs(delta3.x) * 9.0)) * exists3 * 0.14;
  stars += blackbodyStarColor(rnd3.z) * (core3 * 2.4 + halo3 + crossSpike);

  return stars;
}

// Extremely subtle tilted Milky Way dust-and-starlight band cut by darker charcoal rift dust lanes
vec3 galacticPlaneBand(vec3 dir) {
  vec3 d = normalize(dir + vec3(0.0, 0.0, 1e-5));
  // Tilt galactic plane ~28 degrees for natural sky sweep
  vec3 gp = d;
  gp.xy = rot2(0.49) * gp.xy;
  gp.yz = rot2(0.32) * gp.yz;

  float bandLat = abs(gp.y);
  float bandEnvelope = exp(-(bandLat * bandLat) * 14.5);

  float starCloud = fbm3(gp * 3.6 + vec3(2.1, 5.4, 1.3));
  float fineCloud = fbm3(gp * 8.2 + vec3(starCloud * 1.1));
  float darkRift = smoothstep(0.44, 0.74, fbm3(gp * 5.4 + vec3(9.7, 2.3, 4.1))) * exp(-(bandLat * bandLat) * 48.0);

  vec3 vacuumBase = vec3(0.0008, 0.0012, 0.0024);
  vec3 slateGlow = vec3(0.011, 0.017, 0.032) * smoothstep(0.28, 0.82, starCloud * 0.65 + fineCloud * 0.35);
  vec3 warmCoreHint = vec3(0.014, 0.012, 0.010) * smoothstep(0.45, 0.90, fineCloud) * exp(-pow(max(length(gp.xz - vec2(0.6, 0.8)), 0.0001), 2.0) * 1.8);

  vec3 band = (slateGlow + warmCoreHint) * bandEnvelope * (1.0 - darkRift * 0.84);
  return vacuumBase + band;
}
`;
