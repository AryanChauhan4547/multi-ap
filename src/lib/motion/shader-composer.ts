import { SHADER_RECIPES_V2, type ShaderRecipeIdV2 } from './shader-composer-v2.ts'

export type ShaderRecipeId =
  | 'voronoi-prism'
  | 'curl-aurora'
  | 'chromatic-lens'
  | 'liquid-chrome'
  | 'torus-sdf'
  | 'caustic-basin'
  | 'filament-synapse'
  | 'iridescent-film'
  | 'contour-topography'
  | 'brushed-anisotropic'

export interface ShaderRecipeSpec {
  motionId: string
  name: string
  geometry: string
  advection: string
  optics: string
  fragmentGlsl: string
}

const GLSL_HEADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec2 u_res;
uniform float u_dark;
uniform float u_intensity;

vec2 aspectUv(vec2 uv) {
  float aspect = u_res.x / max(1.0, u_res.y);
  return vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
}

vec2 aspectPointer(vec2 ptr) {
  float aspect = u_res.x / max(1.0, u_res.y);
  return vec2((ptr.x - 0.5) * aspect, ptr.y - 0.5);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    sum += amp * vnoise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return sum;
}
`

const VORONOI_PRISM_GLSL = `${GLSL_HEADER}
void main() {
  vec2 p = aspectUv(v_uv) * 3.6;
  vec2 ptr = aspectPointer(u_pointer) * 3.6;
  vec2 n = floor(p);
  vec2 f = fract(p);

  float f1 = 8.0;
  float f2 = 8.0;
  vec2 closestId = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.42 * sin(u_time * 0.55 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        closestId = n + g;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }

  float edge = exp(-9.0 * (sqrt(f2) - sqrt(f1)));
  float ptrGlow = exp(-2.2 * length(p - ptr));
  float prismPhase = hash21(closestId) * 6.2831 + u_time * 0.4 + ptrGlow * 2.4;
  vec3 prism = 0.5 + 0.5 * cos(prismPhase + vec3(0.0, 2.094, 4.188));

  vec3 base = mix(vec3(0.962, 0.968, 0.978), vec3(0.055, 0.062, 0.078), u_dark);
  vec3 facetTint = mix(vec3(0.86, 0.90, 0.96), vec3(0.11, 0.14, 0.20), u_dark);
  vec3 col = mix(base, facetTint, clamp(sqrt(f1) * 0.65, 0.0, 1.0));
  col = mix(col, prism, (edge * 0.42 + ptrGlow * 0.18) * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const CURL_AURORA_GLSL = `${GLSL_HEADER}
vec2 curlField(vec2 p, float t) {
  float e = 0.04;
  float n1 = fbm(p + vec2(0.0, e) + t * 0.15);
  float n2 = fbm(p - vec2(0.0, e) + t * 0.15);
  float n3 = fbm(p + vec2(e, 0.0) - t * 0.12);
  float n4 = fbm(p - vec2(e, 0.0) - t * 0.12);
  return vec2((n1 - n2) / (2.0 * e), -(n3 - n4) / (2.0 * e));
}

void main() {
  vec2 p = aspectUv(v_uv) * 2.2;
  vec2 ptr = aspectPointer(u_pointer) * 2.2;
  vec2 vel = curlField(p, u_time * 0.65);
  vec2 warped = p + vel * 0.28 + (ptr - p) * exp(-2.5 * length(p - ptr)) * 0.18;

  float band1 = exp(-5.0 * abs(warped.y - 0.18 * sin(warped.x * 2.1 + u_time * 0.5)));
  float band2 = exp(-6.5 * abs(warped.y + 0.14 * cos(warped.x * 2.8 - u_time * 0.42)));
  float shimmer = fbm(warped * 3.0 + vec2(u_time * 0.25, -u_time * 0.18));

  vec3 base = mix(vec3(0.958, 0.966, 0.978), vec3(0.05, 0.06, 0.08), u_dark);
  vec3 emerald = mix(vec3(0.14, 0.68, 0.56), vec3(0.22, 0.88, 0.72), u_dark);
  vec3 cobalt = mix(vec3(0.24, 0.48, 0.92), vec3(0.38, 0.62, 0.98), u_dark);

  vec3 ribbon = mix(cobalt, emerald, shimmer);
  float mask = clamp((band1 * 0.62 + band2 * 0.48) * (0.65 + 0.35 * shimmer), 0.0, 1.0);
  vec3 col = mix(base, ribbon, mask * 0.42 * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const CHROMATIC_LENS_GLSL = `${GLSL_HEADER}
float gridPattern(vec2 p) {
  vec2 g = abs(fract(p * 6.0 - 0.5) - 0.5) / 0.06;
  float line = 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
  float ring = exp(-18.0 * abs(length(p) - 0.32));
  return clamp(line * 0.45 + ring * 0.65, 0.0, 1.0);
}

void main() {
  vec2 p = aspectUv(v_uv);
  vec2 ptr = aspectPointer(u_pointer);
  vec2 d = p - ptr;
  float dist = length(d);
  float lensRadius = 0.42;
  float lensFactor = smoothstep(lensRadius, 0.0, dist);
  vec2 dir = d / max(0.0001, dist);

  float disp = lensFactor * lensFactor * 0.16 * u_intensity;
  float rCh = gridPattern(p - dir * disp * 1.18 + vec2(u_time * 0.04, 0.0));
  float gCh = gridPattern(p - dir * disp * 1.00 + vec2(u_time * 0.04, 0.0));
  float bCh = gridPattern(p - dir * disp * 0.82 + vec2(u_time * 0.04, 0.0));
  float causticRing = exp(-48.0 * abs(dist - lensRadius * 0.62)) * u_intensity;

  vec3 base = mix(vec3(0.96, 0.965, 0.975), vec3(0.055, 0.062, 0.076), u_dark);
  vec3 chroma = vec3(rCh, gCh, bCh);
  vec3 accent = mix(vec3(0.18, 0.32, 0.62), vec3(0.68, 0.82, 1.0), u_dark);
  vec3 col = mix(base, mix(accent, chroma, 0.65), clamp(length(chroma) * 0.24 + causticRing * 0.45, 0.0, 0.72));
  outColor = vec4(col, 1.0);
}
`

const LIQUID_CHROME_GLSL = `${GLSL_HEADER}
float chromeHeight(vec2 p, vec2 ptr, float t) {
  float h = 0.0;
  h += sin(p.x * 4.2 + t * 0.9) * cos(p.y * 3.8 - t * 0.7) * 0.35;
  h += fbm(p * 2.6 + vec2(t * 0.22, -t * 0.16)) * 0.55;
  float r = length(p - ptr);
  h += cos(r * 16.0 - t * 3.0) * exp(-4.5 * r) * 0.22;
  return h;
}

void main() {
  vec2 p = aspectUv(v_uv) * 1.8;
  vec2 ptr = aspectPointer(u_pointer) * 1.8;
  float e = 0.015;
  float hc = chromeHeight(p, ptr, u_time);
  float hx = chromeHeight(p + vec2(e, 0.0), ptr, u_time);
  float hy = chromeHeight(p + vec2(0.0, e), ptr, u_time);

  vec3 normal = normalize(vec3((hc - hx) * 6.5, (hc - hy) * 6.5, 1.0));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 lightDir = normalize(vec3(0.45 * cos(u_time * 0.35), 0.55, 0.85));
  vec3 refl = reflect(-viewDir, normal);

  float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
  float spec = pow(max(dot(refl, lightDir), 0.0), 22.0);
  float envBand = 0.5 + 0.5 * sin(refl.x * 5.0 + refl.y * 3.0);

  vec3 base = mix(vec3(0.94, 0.95, 0.965), vec3(0.06, 0.068, 0.082), u_dark);
  vec3 chrome = mix(vec3(0.76, 0.80, 0.86), vec3(0.28, 0.33, 0.42), u_dark);
  vec3 highlight = mix(vec3(0.99, 0.995, 1.0), vec3(0.86, 0.91, 0.98), u_dark);
  vec3 col = mix(base, chrome, (0.28 + 0.35 * envBand + 0.32 * fresnel) * u_intensity);
  col = mix(col, highlight, clamp(spec * 0.65 * u_intensity, 0.0, 0.8));
  outColor = vec4(col, 1.0);
}
`

const TORUS_SDF_GLSL = `${GLSL_HEADER}
mat2 rot2(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float mapScene(vec3 p, vec2 ptr) {
  p.xz *= rot2(u_time * 0.42 + (ptr.x - 0.5) * 1.4);
  p.yz *= rot2(0.65 + (ptr.y - 0.5) * 1.1);
  return sdTorus(p, vec2(0.56, 0.18));
}

vec3 calcNormal(vec3 p, vec2 ptr) {
  vec2 e = vec2(0.004, -0.004);
  return normalize(
    e.xyy * mapScene(p + e.xyy, ptr) +
    e.yyx * mapScene(p + e.yyx, ptr) +
    e.yxy * mapScene(p + e.yxy, ptr) +
    e.xxx * mapScene(p + e.xxx, ptr)
  );
}

void main() {
  vec2 uv = aspectUv(v_uv);
  vec3 ro = vec3(0.0, 0.0, 1.85);
  vec3 rd = normalize(vec3(uv, -1.25));

  float t = 0.0;
  float hit = 0.0;
  for (int i = 0; i < 24; i++) {
    vec3 pos = ro + rd * t;
    float d = mapScene(pos, u_pointer);
    if (d < 0.003) {
      hit = 1.0;
      break;
    }
    t += d;
    if (t > 4.0) break;
  }

  vec3 base = mix(vec3(0.958, 0.964, 0.976), vec3(0.052, 0.058, 0.072), u_dark);
  vec3 col = base;
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 n = calcNormal(pos, u_pointer);
    vec3 l = normalize(vec3(0.6, 0.8, 0.7));
    float diff = max(dot(n, l), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.5);
    vec3 surface = mix(vec3(0.28, 0.42, 0.68), vec3(0.42, 0.64, 0.96), u_dark);
    col = mix(base, surface * (0.45 + 0.55 * diff) + vec3(0.85, 0.92, 1.0) * rim * 0.5, 0.68 * u_intensity);
  }
  outColor = vec4(col, 1.0);
}
`

const CAUSTIC_BASIN_GLSL = `${GLSL_HEADER}
void main() {
  vec2 p = aspectUv(v_uv) * 4.4;
  vec2 ptr = aspectPointer(u_pointer) * 4.4;
  float t = u_time * 0.22;

  float w1 = sin(p.x * 2.1 + t) + cos(p.y * 2.3 - t * 0.85);
  float w2 = sin((p.x + p.y) * 1.75 - t * 1.1) + cos((p.x - p.y) * 1.9 + t * 0.7);
  float ripple = sin(length(p - ptr) * 5.8 - t * 1.45) * exp(-0.85 * length(p - ptr));
  float interference = abs(w1 * 0.5 + w2 * 0.5 + ripple);
  float caustic = pow(clamp(1.0 - interference * 0.42, 0.0, 1.0), 4.5);

  vec3 base = mix(vec3(0.955, 0.966, 0.980), vec3(0.050, 0.064, 0.085), u_dark);
  vec3 water = mix(vec3(0.14, 0.52, 0.86), vec3(0.28, 0.72, 0.98), u_dark);
  vec3 col = mix(base, water, caustic * 0.48 * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const FILAMENT_SYNAPSE_GLSL = `${GLSL_HEADER}
float ridgeField(vec2 p) {
  float r = 0.0;
  float amp = 0.55;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    r += n * n * amp;
    p = mat2(0.84, 0.54, -0.54, 0.84) * p * 2.08 + vec2(3.1, -1.9);
    amp *= 0.5;
  }
  return r;
}

void main() {
  vec2 p = aspectUv(v_uv) * 2.8;
  vec2 ptr = aspectPointer(u_pointer) * 2.8;
  float field = ridgeField(p + vec2(u_time * 0.08, -u_time * 0.06));
  float filament = smoothstep(0.68, 0.98, field);
  float pulse = 0.5 + 0.5 * sin(length(p - ptr) * 6.0 - u_time * 3.2);

  vec3 base = mix(vec3(0.960, 0.964, 0.974), vec3(0.054, 0.060, 0.075), u_dark);
  vec3 axon = mix(vec3(0.32, 0.38, 0.86), vec3(0.56, 0.64, 1.0), u_dark);
  vec3 spark = mix(vec3(0.12, 0.66, 0.88), vec3(0.38, 0.88, 1.0), u_dark);
  vec3 tone = mix(axon, spark, pulse);
  vec3 col = mix(base, tone, filament * 0.52 * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const IRIDESCENT_FILM_GLSL = `${GLSL_HEADER}
void main() {
  vec2 p = aspectUv(v_uv) * 2.4;
  vec2 ptr = aspectPointer(u_pointer) * 2.4;
  float thickness = fbm(p + vec2(u_time * 0.14, u_time * 0.09)) * 2.2;
  thickness += 0.35 * sin(length(p - ptr) * 4.2 - u_time * 1.1);

  float viewAngle = clamp(1.0 - length(p) * 0.45, 0.2, 1.0);
  float opd = 2.0 * 1.38 * thickness * viewAngle;
  vec3 interference = 0.5 + 0.5 * cos(6.2831 * (opd + vec3(0.0, 0.33, 0.67)));

  vec3 base = mix(vec3(0.962, 0.966, 0.974), vec3(0.056, 0.062, 0.074), u_dark);
  float sheen = smoothstep(0.18, 0.95, fbm(p * 1.8 - u_time * 0.1));
  vec3 col = mix(base, interference, (0.22 + 0.24 * sheen) * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const CONTOUR_TOPOGRAPHY_GLSL = `${GLSL_HEADER}
void main() {
  vec2 p = aspectUv(v_uv) * 2.5;
  vec2 ptr = aspectPointer(u_pointer) * 2.5;
  float elev = fbm(p + vec2(u_time * 0.05, -u_time * 0.04));
  elev += 0.22 * exp(-1.6 * length(p - ptr));

  float bands = elev * 14.0;
  float minor = 1.0 - smoothstep(0.04, 0.11, abs(fract(bands) - 0.5));
  float major = 1.0 - smoothstep(0.05, 0.14, abs(fract(bands * 0.25) - 0.5));

  vec3 base = mix(vec3(0.964, 0.968, 0.975), vec3(0.055, 0.062, 0.074), u_dark);
  vec3 lineCol = mix(vec3(0.36, 0.43, 0.54), vec3(0.54, 0.64, 0.78), u_dark);
  vec3 majorCol = mix(vec3(0.18, 0.42, 0.78), vec3(0.42, 0.72, 0.98), u_dark);

  vec3 col = mix(base, lineCol, minor * 0.28 * u_intensity);
  col = mix(col, majorCol, major * 0.45 * u_intensity);
  outColor = vec4(col, 1.0);
}
`

const BRUSHED_ANISOTROPIC_GLSL = `${GLSL_HEADER}
void main() {
  vec2 p = aspectUv(v_uv);
  vec2 ptr = aspectPointer(u_pointer);
  float grain = vnoise(vec2(p.x * 16.0 + u_time * 0.12, p.y * 190.0));
  float micro = vnoise(vec2(p.x * 48.0 - u_time * 0.08, p.y * 320.0));

  vec2 d = p - ptr;
  float anisoAngle = atan(d.y, d.x);
  float sheen = pow(abs(cos(anisoAngle * 2.0 + u_time * 0.22)), 6.0);
  float falloff = exp(-2.2 * length(d));

  vec3 base = mix(vec3(0.948, 0.953, 0.962), vec3(0.064, 0.070, 0.082), u_dark);
  vec3 metal = mix(vec3(0.84, 0.87, 0.91), vec3(0.19, 0.22, 0.28), u_dark);
  vec3 spec = mix(vec3(1.0, 1.0, 1.0), vec3(0.76, 0.83, 0.94), u_dark);

  vec3 col = mix(base, metal, (0.30 * grain + 0.16 * micro) * u_intensity);
  col = mix(col, spec, sheen * (0.18 + 0.36 * falloff) * u_intensity);
  outColor = vec4(col, 1.0);
}
`

export const SHADER_RECIPES: Readonly<Record<ShaderRecipeId, ShaderRecipeSpec>> = {
  'voronoi-prism': {
    motionId: 'MOTION-000251',
    name: 'Voronoi Prism Field',
    geometry: 'F1/F2 Voronoi cellular distance ridges',
    advection: 'Sinusoidal cell-seed orbit with pointer proximity boost',
    optics: 'Chromatic phase dispersion along cellular facets',
    fragmentGlsl: VORONOI_PRISM_GLSL,
  },
  'curl-aurora': {
    motionId: 'MOTION-000252',
    name: 'Curl Aurora Ribbons',
    geometry: 'Dual harmonic atmospheric curtains',
    advection: 'Divergence-free 2D curl-noise domain warp',
    optics: 'Emerald-to-cobalt spectral luminance blend',
    fragmentGlsl: CURL_AURORA_GLSL,
  },
  'chromatic-lens': {
    motionId: 'MOTION-000253',
    name: 'Chromatic Refraction Lens',
    geometry: 'Precision micro-grid with radial focal ring',
    advection: 'Pointer-centered quadratic radial displacement',
    optics: 'Split-wavelength RGB chromatic dispersion & caustic halo',
    fragmentGlsl: CHROMATIC_LENS_GLSL,
  },
  'liquid-chrome': {
    motionId: 'MOTION-000254',
    name: 'Liquid Chrome Surface',
    geometry: 'Multi-octave fluid heightfield with finite-difference normals',
    advection: 'Coupled wave interference and pointer-driven ripple',
    optics: 'Schlick Fresnel grazing reflection & specular environment lobes',
    fragmentGlsl: LIQUID_CHROME_GLSL,
  },
  'torus-sdf': {
    motionId: 'MOTION-000255',
    name: 'Raymarched Torus SDF',
    geometry: '3D signed-distance torus via 24-step sphere tracing',
    advection: 'Continuous dual-axis orbital rotation steered by pointer',
    optics: 'Tetrahedral analytic normal lighting with grazing rim sheen',
    fragmentGlsl: TORUS_SDF_GLSL,
  },
  'caustic-basin': {
    motionId: 'MOTION-000256',
    name: 'Caustic Basin Interference',
    geometry: 'Dual-wave trigonometric refraction lattice',
    advection: 'Counter-propagating wave phases with pointer ripple injection',
    optics: 'High-exponent focused optical caustic filaments',
    fragmentGlsl: CAUSTIC_BASIN_GLSL,
  },
  'filament-synapse': {
    motionId: 'MOTION-000257',
    name: 'Filament Synapse Network',
    geometry: 'Multi-octave ridged multifractal neural veins',
    advection: 'Diagonal drift with radial synaptic wave propagation',
    optics: 'Indigo-to-cyan bio-luminous pulse highlights',
    fragmentGlsl: FILAMENT_SYNAPSE_GLSL,
  },
  'iridescent-film': {
    motionId: 'MOTION-000258',
    name: 'Thin-Film Iridescence',
    geometry: 'Continuous variable-thickness optical membrane',
    advection: 'Slow fBM thickness drift with pointer wave perturbation',
    optics: 'Optical path difference thin-film spectral interference',
    fragmentGlsl: IRIDESCENT_FILM_GLSL,
  },
  'contour-topography': {
    motionId: 'MOTION-000259',
    name: 'Topographic Elevation Contours',
    geometry: 'Stratified major and minor iso-elevation bands',
    advection: 'Terrain drift with pointer-centered Gaussian elevation mound',
    optics: 'Anti-aliased Swiss cartographic hairline contrast',
    fragmentGlsl: CONTOUR_TOPOGRAPHY_GLSL,
  },
  'brushed-anisotropic': {
    motionId: 'MOTION-000260',
    name: 'Brushed Anisotropic Metal',
    geometry: 'Directional high-frequency brushed micro-grain',
    advection: 'Subtle linear brush shimmer tracking pointer azimuth',
    optics: 'Dual-lobe anisotropic specular sheen over architectural metal',
    fragmentGlsl: BRUSHED_ANISOTROPIC_GLSL,
  },
}

export type AnyShaderRecipeId = ShaderRecipeId | ShaderRecipeIdV2

export const ALL_SHADER_RECIPES: Readonly<Record<AnyShaderRecipeId, ShaderRecipeSpec>> = {
  ...SHADER_RECIPES,
  ...SHADER_RECIPES_V2,
}

export function buildComposedFragmentShader(recipe: AnyShaderRecipeId): string {
  return ALL_SHADER_RECIPES[recipe].fragmentGlsl
}
