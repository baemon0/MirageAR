export const FULLSCREEN_VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const GLSL_COMMON_HEADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

varying vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec2 uCamYawPitch;
uniform int uPortalMode;
uniform float uFade;
uniform float uSeed;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm2(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * noise2D(p);
    p = m * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return value;
}

float fbm3(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * noise3D(p);
    p = p * 2.02 + vec3(13.7, 29.3, 19.1);
    amp *= 0.5;
  }
  return value;
}

// Crisp ridged multifractal noise for sharp mountain crests, basalt rocks, and wave ridges
float ridgedFbm2(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  float weight = 1.0;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise2D(p) * 2.0 - 1.0);
    n = n * n * weight;
    weight = clamp(n * 1.85, 0.15, 1.0);
    value += n * amp;
    p = m * p * 2.07 + vec2(9.3, 21.7);
    amp *= 0.48;
  }
  return value;
}

float ridgedFbm3(vec3 p) {
  float value = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise3D(p) * 2.0 - 1.0);
    value += (n * n) * amp;
    p = p * 2.05 + vec3(11.3, 17.9, 7.1);
    amp *= 0.48;
  }
  return value;
}

// Directional lighting & crevice ambient occlusion helpers
float heightCreviceAO(float hCenter, float hAvgNearby, float strength) {
  float cavity = max(hAvgNearby - hCenter, 0.0);
  return clamp(1.0 - cavity * strength, 0.18, 1.0);
}

float dirShadowContrast(float ndotl, float shadowFactor) {
  float lit = max(ndotl, 0.0);
  return lit * (0.12 + 0.88 * clamp(shadowFactor, 0.0, 1.0));
}

vec3 acesToneMap(vec3 x) {
  vec3 v = max(x, vec3(0.0));
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((v * (a * v + b)) / max(v * (c * v + d) + e, vec3(0.0001)), 0.0, 1.0);
}

// Single-pass tone mapping, gentle midtone contrast S-curve, saturation lift, and sRGB gamma encode.
// Call EXACTLY ONCE at the end of every fragment shader main().
vec3 postProcessColor(vec3 linearColor, float exposure, float contrast, float saturation) {
  vec3 c = max(linearColor, vec3(0.0)) * exposure;
  c = acesToneMap(c);
  // Gentle contrast S-curve around midtones
  vec3 sCurve = c * c * (3.0 - 2.0 * c);
  c = mix(c, sCurve, clamp(contrast, 0.0, 1.0));
  // Mild saturation lift preserving natural perceptual luminance
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, saturation);
  // Single-pass sRGB encoding
  c = pow(max(c, vec3(0.00001)), vec3(1.0 / 2.2));
  return clamp(c, 0.0, 1.0);
}

vec3 getCameraRay(vec2 uv, vec2 res, vec2 yawPitch, float fovScale) {
  float aspect = res.x / max(res.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float yaw = yawPitch.x;
  float pitch = clamp(yawPitch.y, -1.35, 1.35);

  float cy = cos(yaw);
  float sy = sin(yaw);
  float cp = cos(pitch);
  float sp = sin(pitch);

  vec3 forward = vec3(sy * cp, sp, cy * cp);
  vec3 right = normalize(vec3(cy, 0.0, -sy));
  vec3 up = normalize(cross(forward, right));

  return normalize(forward * fovScale + right * p.x + up * p.y);
}

vec4 applyPortalMask(vec3 color, vec2 uv, vec2 res, vec2 yawPitch, int portalMode, float fade, float time) {
  float safeFade = clamp(fade, 0.0, 1.0);
  vec3 outColor = clamp(color, 0.0, 1.0);

  // Full mode (uPortalMode == 0): strictly opaque alpha = 1.0; fade emerges from deep neutral dark
  if (portalMode == 0) {
    vec3 darkBase = vec3(0.043, 0.055, 0.071);
    return vec4(mix(darkBase, outColor, safeFade), 1.0);
  }

  // Blend mode (uPortalMode == 2): soft 65% translucent world over camera
  if (portalMode == 2) {
    return vec4(outColor, 0.65 * safeFade);
  }

  // Portal mode (uPortalMode == 1):
  // Organic softly undulating elliptical rift centered in screen space
  // with subtle opposite-direction parallax tied to camera orientation.
  float aspect = res.x / max(res.y, 1.0);
  vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);

  vec2 parallax = vec2(
    -sin(yawPitch.x) * 0.045,
    clamp(yawPitch.y * 0.055, -0.065, 0.065)
  );
  vec2 pos = centered - parallax;

  float minDim = min(aspect, 1.0);
  vec2 radii = vec2(minDim * 0.42, 0.34);
  if (aspect >= 1.15) {
    radii = vec2(0.42, 0.37);
  }
  vec2 q = pos / max(radii, vec2(0.001));

  float ang = atan(q.y, q.x);
  float undulate =
    0.032 * sin(ang * 3.0 + time * 0.62) +
    0.020 * cos(ang * 5.0 - time * 0.44) +
    0.014 * sin(ang * 2.0 - time * 0.85) +
    0.018 * (noise2D(vec2(cos(ang), sin(ang)) * 2.2 + time * 0.16) - 0.5);

  float d = length(q) - (1.0 + undulate);

  float inside = 1.0 - smoothstep(-0.06, 0.045, d);

  float rdCore = d * 10.5;
  float rimCore = exp(-(rdCore * rdCore));
  float rdSoft = max(d + 0.01, 0.0) * 6.5;
  float rimSoft = exp(-(rdSoft * rdSoft)) * smoothstep(-0.14, 0.02, d);
  float shimmer = 0.5 + 0.35 * sin(ang * 3.0 - time * 0.75) + 0.15 * cos(ang * 7.0 + time * 0.5);
  vec3 rimTint = mix(vec3(0.659, 0.784, 0.847), vec3(0.980, 0.973, 0.961), clamp(shimmer, 0.0, 1.0));

  float edgeBlend = clamp(rimCore * 0.72 + rimSoft * 0.45, 0.0, 1.0);
  vec3 compositeRgb = mix(outColor, rimTint, edgeBlend * (1.0 - inside * 0.48));
  compositeRgb += rimTint * rimCore * 0.24;

  float haloAlpha = rimCore * 0.78 + rimSoft * 0.34;
  float alpha = clamp(max(inside, haloAlpha), 0.0, 1.0);
  alpha *= (1.0 - smoothstep(0.14, 0.30, d));

  return vec4(clamp(compositeRgb, 0.0, 1.0), alpha * safeFade);
}
`;
