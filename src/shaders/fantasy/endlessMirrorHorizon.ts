import { GLSL_COMMON_HEADER } from '../common';

export const ENDLESS_MIRROR_HORIZON_FRAGMENT = `
${GLSL_COMMON_HEADER}

// Surreal serene pastel twilight sky + colossal iridescent translucent light-arches & crystalline halo rings
vec3 renderMirrorSky(vec3 rd, float distToArch) {
  float h = clamp(rd.y, 0.0, 1.0);

  // Ethereal Salar de Uyuni pastel gradient: soft opal pearl -> muted rose -> sky cyan -> twilight indigo
  vec3 opalPearl = vec3(0.88, 0.84, 0.82);
  vec3 mutedRose = vec3(0.76, 0.58, 0.68);
  vec3 skyCyan = vec3(0.32, 0.56, 0.76);
  vec3 twilightIndigo = vec3(0.055, 0.088, 0.215);

  vec3 sky = mix(opalPearl, mutedRose, smoothstep(0.0, 0.18, h));
  sky = mix(sky, skyCyan, smoothstep(0.14, 0.48, h));
  sky = mix(sky, twilightIndigo, smoothstep(0.42, 0.96, h));

  // Soft solar horizon glow slightly off-center
  vec3 sunDir = normalize(vec3(0.28, 0.075, 0.955));
  float sunAmt = max(dot(rd, sunDir), 0.0001);
  sky += vec3(1.08, 0.82, 0.68) * pow(sunAmt, 14.0) * 0.42;
  sky += vec3(1.35, 1.24, 1.15) * smoothstep(0.9986, 0.9995, sunAmt) * 0.85;

  // Delicate high-altitude wispy twilight ribbons
  if (rd.y > 0.025) {
    vec2 cuv = rd.xz / max(rd.y + 0.18, 0.06) * 0.34 + vec2(uTime * 0.005, 0.0);
    float c = fbm2(cuv * 2.2);
    float cmask = smoothstep(0.55, 0.84, c) * smoothstep(0.025, 0.20, rd.y) * (1.0 - smoothstep(0.45, 0.88, rd.y));
    vec3 wispCol = mix(vec3(0.86, 0.72, 0.78), vec3(0.98, 0.92, 0.88), pow(sunAmt, 3.0));
    sky = mix(sky, wispCol, cmask * 0.32);
  }

  // Tiny shimmering pinpoint stars peeking cleanly into the upper twilight indigo sky
  if (rd.y > 0.14) {
    vec3 sp = rd * 165.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp) - 0.5;
    vec3 rnd = hash33(id);
    float star = smoothstep(0.10, 0.008, length(f - (rnd - 0.5) * 0.62)) * step(0.935, rnd.x);
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.4 + rnd.y * 2.2) + rnd.z * 26.0);
    sky += mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.92, 0.84), rnd.y) * star * twinkle * smoothstep(0.14, 0.44, rd.y) * 0.92;
  }

  // Colossal translucent iridescent light-arches & crystalline halo rings floating softly above horizon
  if (rd.z > 0.05 && rd.y > -0.02) {
    vec2 planeP = rd.xy / max(rd.z, 0.1) * 1.05;
    float archCenterY = 0.16;

    // Primary grand translucent halo ring
    float r1 = length(planeP - vec2(0.0, archCenterY));
    float d1Core = (r1 - 0.42) * 32.0;
    float d1Soft = (r1 - 0.42) * 10.0;
    float ring1 = exp(-(d1Core * d1Core));
    float ring1Soft = exp(-(d1Soft * d1Soft)) * 0.35;

    // Secondary tilted inner crystalline ring
    vec2 p2 = rot2(0.28) * (planeP - vec2(0.0, archCenterY + 0.04));
    p2.y *= 1.45;
    float r2 = length(p2);
    float d2Core = (r2 - 0.31) * 38.0;
    float ring2 = exp(-(d2Core * d2Core));

    float ang = atan(planeP.y - archCenterY, planeP.x);
    vec3 irid = 0.58 + 0.42 * cos(vec3(0.0, 2.1, 4.2) + ang * 2.0 + uTime * 0.22);
    vec3 pearlGlow = mix(vec3(0.92, 0.96, 1.0), irid, 0.58);

    float archFade = smoothstep(-0.01, 0.06, rd.y) * exp(-distToArch * 0.002);
    sky += pearlGlow * (ring1 * 0.72 + ring1Soft + ring2 * 0.52) * archFade;
  }

  return sky;
}

// Ultra-subtle micro-ripple distortions on the infinite salt-flat mirror plane
vec3 mirrorWaterNormal(vec2 p, float dist, vec2 camXZ) {
  float atten = exp(-dist * 0.055);
  if (atten < 0.02) {
    return vec3(0.0, 1.0, 0.0);
  }
  float t = uTime * 0.75;
  float eps = 0.045;

  // Delicate concentric footstep-scale ripples radiating gently around camera position
  float dCam = length(p - camXZ);
  float camRipple = sin(dCam * 7.5 - t * 2.2) * exp(-dCam * 0.32) * 0.0065;
  float breeze = (noise2D(p * 1.8 + vec2(t * 0.16, -t * 0.11)) - 0.5) * 0.0055;

  float dCamX = length(p + vec2(eps, 0.0) - camXZ);
  float camRippleX = sin(dCamX * 7.5 - t * 2.2) * exp(-dCamX * 0.32) * 0.0065;
  float breezeX = (noise2D((p + vec2(eps, 0.0)) * 1.8 + vec2(t * 0.16, -t * 0.11)) - 0.5) * 0.0055;

  float dCamZ = length(p + vec2(0.0, eps) - camXZ);
  float camRippleZ = sin(dCamZ * 7.5 - t * 2.2) * exp(-dCamZ * 0.32) * 0.0065;
  float breezeZ = (noise2D((p + vec2(0.0, eps)) * 1.8 + vec2(t * 0.16, -t * 0.11)) - 0.5) * 0.0055;

  float hC = camRipple + breeze;
  float hX = camRippleX + breezeX;
  float hZ = camRippleZ + breezeZ;
  vec3 n = normalize(vec3(hC - hX, eps, hC - hZ));
  return normalize(mix(vec3(0.0, 1.0, 0.0), n, atten));
}

void main() {
  vec3 rd = getCameraRay(vUv, uResolution, uCamYawPitch, 1.06);

  // Smooth skimming walk (~1.6m above the infinite mirror salt flat)
  vec3 ro = vec3(uCamPos.x, 1.6 + uCamPos.y, uCamPos.z);

  vec3 col = renderMirrorSky(rd, 0.0);

  // Infinite mirror-calm shallow salt-flat plane at y = 0.0
  if (rd.y < -0.0008) {
    float tPlane = (0.0 - ro.y) / rd.y;
    vec3 wPos = ro + rd * tPlane;
    vec3 n = mirrorWaterNormal(wPos.xz, tPlane, uCamPos.xz);

    vec3 reflRd = reflect(rd, n);
    reflRd.y = max(reflRd.y, 0.0005);
    vec3 skyRefl = renderMirrorSky(reflRd, tPlane);

    // Near-100% Fresnel reflection at grazing angles, subtle translucent mineral salt-crust bed below feet
    float ndotv = max(dot(n, -rd), 0.0);
    float fresnel = 0.36 + 0.64 * pow(max(1.0 - ndotv, 0.0001), 2.6);

    float saltGrain = fbm2(wPos.xz * 2.2);
    vec3 saltBed = mix(vec3(0.18, 0.22, 0.28), vec3(0.34, 0.36, 0.42), saltGrain);
    col = mix(saltBed, skyRefl, fresnel);

    // Crisp twin-reflected solar glint
    vec3 sunDir = normalize(vec3(0.28, 0.075, 0.955));
    vec3 halfV = normalize(sunDir - rd);
    float glint = pow(max(dot(n, halfV), 0.0001), 220.0);
    col += vec3(1.25, 1.05, 0.92) * glint * 0.65;

    // Razor poetic horizon blend
    float horizonBlend = exp(-abs(rd.y) * 58.0);
    col = mix(col, vec3(0.88, 0.84, 0.82), horizonBlend * 0.28);
  }

  col = postProcessColor(col, 1.04, 0.18, 1.12);
  gl_FragColor = applyPortalMask(col, vUv, uResolution, uCamYawPitch, uPortalMode, uFade, uTime);
}
`;
