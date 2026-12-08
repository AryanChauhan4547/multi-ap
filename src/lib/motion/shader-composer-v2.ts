import type { ShaderRecipeSpec } from './shader-composer.ts'

export type ShaderRecipeIdV2 =
  | 'metaball-plasma'
  | 'raymarched-gyroid'
  | 'simplex-nebula'
  | 'magnetic-fieldlines'
  | 'glass-prism-sweep'
  | 'reaction-diffusion'
  | 'acoustic-cymatics'
  | 'polar-aurora-ring'
  | 'kinetic-halftone'
  | 'spectral-diffraction'
  | 'wireframe-terrain'
  | 'bioluminescent-plankton'
  | 'liquid-mercury-ripple'
  | 'hyperbolic-tiling'
  | 'diffractive-grating'
  | 'volumetric-godrays'
  | 'ferrofluid-spikes'
  | 'crystal-lattice-sdf'
  | 'quantum-interference'
  | 'holographic-foil'

const HEADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec2 u_res;
uniform float u_dark;
uniform float u_intensity;
`

function wrapShader(body: string): string {
  return `${HEADER}
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;
  vec2 m = (u_pointer - 0.5) * aspect;
  float t = u_time;
  vec3 bg = mix(vec3(0.955, 0.968, 0.992), vec3(0.045, 0.055, 0.085), u_dark);
  ${body}
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`
}

export const SHADER_RECIPES_V2: Readonly<Record<ShaderRecipeIdV2, ShaderRecipeSpec>> = {
  'metaball-plasma': {
    motionId: 'MOTION-000357',
    name: 'Metaball Plasma Field',
    geometry: '4-body smooth-minimum implicit metaball field',
    advection: 'Coupled orbital attractors with pointer magnet node',
    optics: 'Cobalt-to-magenta plasma rim luminescence',
    fragmentGlsl: wrapShader(`
      float f = 0.0;
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        vec2 c = vec2(sin(t * (0.6 + fi * 0.17) + fi * 1.7) * 0.45, cos(t * (0.5 + fi * 0.13) + fi) * 0.25);
        f += 0.045 / (length(p - c) + 0.06);
      }
      f += 0.055 / (length(p - m) + 0.07);
      float iso = smoothstep(0.95, 1.55, f);
      float rim = smoothstep(0.85, 1.08, f) - smoothstep(1.08, 1.32, f);
      vec3 col = mix(bg, vec3(0.18, 0.46, 0.96), iso * 0.55 * u_intensity);
      col += vec3(0.65, 0.35, 0.98) * rim * 0.85 * u_intensity;
    `),
  },
  'raymarched-gyroid': {
    motionId: 'MOTION-000358',
    name: 'Raymarched Gyroid Minimal Surface',
    geometry: 'Triply periodic gyroid implicit SDF slice',
    advection: '3D phase drift coupled with pointer inclination',
    optics: 'Iridescent specular minimal-surface contours',
    fragmentGlsl: wrapShader(`
      vec3 q = vec3(p * 4.2, t * 0.35);
      q.xy += m * 1.4;
      float g = dot(sin(q), cos(q.yzx));
      float g2 = dot(sin(q * 1.8 - t * 0.25), cos(q.zxy * 1.8));
      float band = 1.0 - smoothstep(0.0, 0.24, abs(g + g2 * 0.35));
      float sheen = smoothstep(-0.6, 0.9, g);
      vec3 col = mix(bg, vec3(0.12, 0.52, 0.92), sheen * 0.42 * u_intensity);
      col += vec3(0.28, 0.88, 0.96) * band * 0.62 * u_intensity;
    `),
  },
  'simplex-nebula': {
    motionId: 'MOTION-000359',
    name: 'Simplex Volumetric Nebula',
    geometry: 'Layered trigonometric turbulence cloud veil',
    advection: 'Counter-rotating cosmic drift with pointer parting',
    optics: 'Deep indigo-teal volumetric scattering',
    fragmentGlsl: wrapShader(`
      vec2 q = p * 3.1 + (p - m) * exp(-length(p - m) * 2.5) * 0.35;
      float n = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        n += a * (sin(q.x + t * 0.4) * cos(q.y - t * 0.35) * 0.5 + 0.5);
        q = mat2(0.8, 0.6, -0.6, 0.8) * q * 1.9;
        a *= 0.5;
      }
      vec3 col = mix(bg, vec3(0.24, 0.26, 0.82), smoothstep(0.25, 0.85, n) * 0.58 * u_intensity);
      col += vec3(0.06, 0.78, 0.86) * pow(n, 2.4) * 0.55 * u_intensity;
    `),
  },
  'magnetic-fieldlines': {
    motionId: 'MOTION-000360',
    name: 'Magnetic Dipole Fieldlines',
    geometry: 'Analytic magnetic dipole equipotential flux lines',
    advection: 'Rotating dipole axis steered by pointer coordinates',
    optics: 'Precision cyan-cobalt flux hairlines',
    fragmentGlsl: wrapShader(`
      vec2 d1 = p - vec2(-0.35, 0.0) - m * 0.25;
      vec2 d2 = p - vec2(0.35, 0.0) + m * 0.25;
      float ang = atan(d1.y, d1.x) - atan(d2.y, d2.x);
      float lines = 1.0 - smoothstep(0.0, 0.14, abs(fract(ang * 3.5 + t * 0.22) - 0.5));
      float glow = exp(-min(length(d1), length(d2)) * 4.5);
      vec3 col = mix(bg, vec3(0.14, 0.56, 0.96), lines * 0.48 * u_intensity);
      col += vec3(0.22, 0.88, 0.96) * glow * 0.55 * u_intensity;
    `),
  },
  'glass-prism-sweep': {
    motionId: 'MOTION-000361',
    name: 'Anamorphic Glass Prism Sweep',
    geometry: 'Diagonal faceted optical glass flutes',
    advection: 'Slow chromatic beam sweep with pointer focus',
    optics: 'Split RGB spectral dispersion along prism edges',
    fragmentGlsl: wrapShader(`
      float flute = sin((p.x * 16.0 + p.y * 5.0) + t * 1.1);
      float beamR = exp(-abs(p.x - m.x - 0.06 - sin(t * 0.5) * 0.2) * 5.0);
      float beamG = exp(-abs(p.x - m.x - sin(t * 0.5) * 0.2) * 5.0);
      float beamB = exp(-abs(p.x - m.x + 0.06 - sin(t * 0.5) * 0.2) * 5.0);
      vec3 prism = vec3(beamR * 0.9, beamG * 0.85, beamB) * (0.45 + 0.55 * abs(flute));
      vec3 col = mix(bg, bg + prism * 0.65, u_intensity);
    `),
  },
  'reaction-diffusion': {
    motionId: 'MOTION-000362',
    name: 'Turing Reaction-Diffusion Pattern',
    geometry: 'Analytic multi-frequency Turing labyrinth stripes',
    advection: 'Organic phase-morphing modulated by pointer',
    optics: 'Emerald-indigo bio-organic contour sheen',
    fragmentGlsl: wrapShader(`
      vec2 q = p * 7.5;
      float u = sin(q.x + sin(q.y + t * 0.7)) + cos(q.y + cos(q.x - t * 0.6));
      float v = sin(length(p - m) * 14.0 - t * 2.1) * exp(-length(p - m) * 2.5);
      float stripe = smoothstep(-0.15, 0.25, u + v * 1.2);
      vec3 col = mix(bg, vec3(0.08, 0.66, 0.58), stripe * 0.44 * u_intensity);
      col += vec3(0.32, 0.48, 0.96) * (1.0 - stripe) * 0.16 * u_intensity;
    `),
  },
  'acoustic-cymatics': {
    motionId: 'MOTION-000363',
    name: 'Acoustic Chladni Cymatics',
    geometry: 'Chladni resonant nodal standing-wave plate',
    advection: 'Harmonic mode sweep coupled to pointer frequency',
    optics: 'Crisp luminous nodal filaments over deep slate',
    fragmentGlsl: wrapShader(`
      float n = 3.0 + floor((m.x + 0.6) * 2.5);
      float k = 4.0 + sin(t * 0.45) * 1.4;
      float chladni = cos(n * p.x * 5.5) * cos(k * p.y * 5.5) - cos(k * p.x * 5.5) * cos(n * p.y * 5.5);
      float node = 1.0 - smoothstep(0.0, 0.18, abs(chladni));
      vec3 col = mix(bg, vec3(0.22, 0.58, 0.98), node * 0.68 * u_intensity);
      col += vec3(0.58, 0.42, 0.98) * exp(-abs(chladni) * 4.0) * 0.28 * u_intensity;
    `),
  },
  'polar-aurora-ring': {
    motionId: 'MOTION-000364',
    name: 'Polar Aurora Halo Ring',
    geometry: 'Radial aurora ring with angular harmonic flares',
    advection: 'Azimuthal solar-wind drift around pointer center',
    optics: 'Teal-to-violet spectral ring corona',
    fragmentGlsl: wrapShader(`
      vec2 d = p - m * 0.5;
      float r = length(d);
      float a = atan(d.y, d.x);
      float wobble = 0.28 + 0.045 * sin(a * 5.0 + t * 1.4) + 0.03 * cos(a * 8.0 - t * 1.1);
      float ring = exp(-abs(r - wobble) * 16.0);
      vec3 aura = mix(vec3(0.08, 0.85, 0.74), vec3(0.55, 0.35, 0.98), 0.5 + 0.5 * sin(a * 2.0 + t));
      vec3 col = mix(bg, aura, ring * 0.72 * u_intensity);
    `),
  },
  'kinetic-halftone': {
    motionId: 'MOTION-000365',
    name: 'Kinetic Optical Halftone Matrix',
    geometry: 'Precision micro-dot halftone lattice with radial modulation',
    advection: 'Travelling diagonal wave + pointer lens magnification',
    optics: 'Crisp Swiss editorial dot-density contrast',
    fragmentGlsl: wrapShader(`
      vec2 grid = p * 18.0;
      vec2 cell = fract(grid) - 0.5;
      float wave = 0.22 + 0.14 * sin(p.x * 6.0 + p.y * 4.0 - t * 2.2) + exp(-length(p - m) * 4.0) * 0.22;
      float dotMask = 1.0 - smoothstep(wave - 0.05, wave + 0.05, length(cell));
      vec3 col = mix(bg, vec3(0.24, 0.48, 0.95), dotMask * 0.48 * u_intensity);
    `),
  },
  'spectral-diffraction': {
    motionId: 'MOTION-000366',
    name: 'Spectral Diffraction Waves',
    geometry: 'Dual-slit wave interference pattern',
    advection: 'Phase-locked optical wavefront propagation',
    optics: 'Full-spectrum constructive interference fringes',
    fragmentGlsl: wrapShader(`
      float r1 = length(p - vec2(-0.22, 0.0) - m * 0.2);
      float r2 = length(p - vec2(0.22, 0.0) - m * 0.2);
      float w = sin(r1 * 28.0 - t * 3.0) + sin(r2 * 28.0 - t * 3.0);
      vec3 spec = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + w * 1.4 + t * 0.5);
      vec3 col = mix(bg, spec, smoothstep(0.1, 1.8, abs(w)) * 0.42 * u_intensity);
    `),
  },
  'wireframe-terrain': {
    motionId: 'MOTION-000367',
    name: 'Perspective Wireframe Terrain',
    geometry: 'Horizon-projected topographic grid mesh',
    advection: 'Forward flight scroll with undulating elevation ridges',
    optics: 'Luminous architectural grid lines with horizon fog',
    fragmentGlsl: wrapShader(`
      float y = max(0.06, 0.55 - v_uv.y);
      vec2 proj = vec2(p.x / y, 1.0 / y + t * 1.2);
      float elev = sin(proj.x * 1.5) * cos(proj.y * 0.9) * 0.12;
      vec2 g = abs(fract(proj * 1.2 + elev) - 0.5);
      float line = 1.0 - smoothstep(0.02, 0.07, min(g.x, g.y));
      float fade = smoothstep(0.06, 0.45, y);
      vec3 col = mix(bg, vec3(0.18, 0.62, 0.98), line * fade * 0.55 * u_intensity);
    `),
  },
  'bioluminescent-plankton': {
    motionId: 'MOTION-000368',
    name: 'Bioluminescent Plankton Drift',
    geometry: 'Multi-layer sparse glowing spark field',
    advection: 'Current drift with pointer wake excitation',
    optics: 'Electric aqua bioluminescence over abyssal blue',
    fragmentGlsl: wrapShader(`
      vec2 g = p * 9.0 + vec2(t * 0.35, sin(p.x * 3.0 + t) * 0.25);
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float rnd = h21(id);
      vec2 off = vec2(sin(t + rnd * 6.28), cos(t * 0.8 + rnd * 6.28)) * 0.28;
      float spark = exp(-length(f - off) * 9.5) * smoothstep(0.45, 0.95, rnd);
      float wake = exp(-length(p - m) * 3.2);
      vec3 col = mix(bg, vec3(0.04, 0.86, 0.82), (spark * 0.85 + wake * 0.22) * u_intensity);
    `),
  },
  'liquid-mercury-ripple': {
    motionId: 'MOTION-000369',
    name: 'Liquid Mercury Surface Ripple',
    geometry: 'Specular metallic heightfield with analytic normal',
    advection: 'Concentric damped mercury waves from pointer',
    optics: 'High-contrast chrome environment reflection',
    fragmentGlsl: wrapShader(`
      float r = length(p - m);
      float h = sin(r * 22.0 - t * 3.8) * exp(-r * 2.6) + 0.25 * sin(p.x * 8.0 + t * 1.4) * cos(p.y * 7.0 - t);
      float spec = pow(clamp(h * 0.5 + 0.5, 0.0, 1.0), 3.2);
      vec3 chrome = mix(vec3(0.48, 0.54, 0.64), vec3(0.92, 0.96, 1.0), spec);
      vec3 col = mix(bg, chrome, (0.35 + spec * 0.45) * u_intensity);
    `),
  },
  'hyperbolic-tiling': {
    motionId: 'MOTION-000370',
    name: 'Poincare Hyperbolic Tiling',
    geometry: 'Conformal Poincare disk inversion symmetry',
    advection: 'Continuous hyperbolic Mobius rotation',
    optics: 'Architectural violet-cobalt geometric facets',
    fragmentGlsl: wrapShader(`
      vec2 z = p * 1.65;
      float r2 = dot(z, z);
      vec2 inv = z / max(0.18, r2);
      float ang = t * 0.25;
      inv = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * inv;
      vec2 g = abs(fract(inv * 1.4) - 0.5);
      float edge = 1.0 - smoothstep(0.02, 0.09, min(g.x, g.y));
      float mask = smoothstep(1.2, 0.25, r2);
      vec3 col = mix(bg, vec3(0.42, 0.36, 0.96), edge * mask * 0.55 * u_intensity);
    `),
  },
  'diffractive-grating': {
    motionId: 'MOTION-000371',
    name: 'Micro-Optical Diffractive Grating',
    geometry: 'Fine parallel optical grating lines with phase curvature',
    advection: 'Pointer azimuth tilt shifting rainbow interference order',
    optics: 'Subtle prism rainbow sheen across precision micro-grooves',
    fragmentGlsl: wrapShader(`
      float phase = dot(p, normalize(vec2(1.0, 0.45) + m * 0.6)) * 28.0 + t * 1.6;
      float groove = 0.5 + 0.5 * sin(phase);
      vec3 irid = 0.5 + 0.5 * cos(vec3(0.0, 2.09, 4.18) + phase * 0.12 + length(p - m) * 4.0);
      vec3 col = mix(bg, irid, groove * 0.32 * u_intensity);
    `),
  },
  'volumetric-godrays': {
    motionId: 'MOTION-000372',
    name: 'Volumetric Atmospheric Godrays',
    geometry: 'Radial light-shaft beams emanating from upper focal source',
    advection: 'Drifting atmospheric dust occlusion beams',
    optics: 'Warm-cyan skylight shafts over editorial canvas',
    fragmentGlsl: wrapShader(`
      vec2 src = vec2(m.x * 0.6, 0.58);
      vec2 d = p - src;
      float a = atan(d.y, d.x);
      float shafts = pow(0.5 + 0.5 * sin(a * 11.0 + t * 0.8) * cos(a * 7.0 - t * 0.5), 2.2);
      float atten = exp(-length(d) * 1.8);
      vec3 col = mix(bg, vec3(0.32, 0.68, 0.98), shafts * atten * 0.62 * u_intensity);
    `),
  },
  'ferrofluid-spikes': {
    motionId: 'MOTION-000373',
    name: 'Ferrofluid Rosensweig Spikes',
    geometry: 'Hexagonal peaked magnetic ferrofluid ridges',
    advection: 'Pointer magnet pulling peak amplitude dynamically',
    optics: 'Glossy obsidian-cobalt specular spike tips',
    fragmentGlsl: wrapShader(`
      vec2 q = p * 9.0;
      float hex = sin(q.x) * sin(q.y * 0.866 + q.x * 0.5) * sin(q.y * 0.866 - q.x * 0.5);
      float pull = exp(-length(p - m) * 3.0);
      float spike = smoothstep(0.05, 0.55, abs(hex) + pull * 0.42);
      vec3 col = mix(bg, vec3(0.16, 0.34, 0.78), spike * 0.55 * u_intensity);
      col += vec3(0.52, 0.78, 1.0) * pow(spike, 4.0) * 0.5 * u_intensity;
    `),
  },
  'crystal-lattice-sdf': {
    motionId: 'MOTION-000374',
    name: 'Crystalline Faceted Lattice SDF',
    geometry: 'Voronoi-diamond faceted crystal cells',
    advection: 'Slow rotational shimmer with specular facet flash',
    optics: 'Cool sapphire-ice internal facet reflections',
    fragmentGlsl: wrapShader(`
      vec2 q = p * 5.0;
      float diamond = abs(fract(q.x + q.y) - 0.5) + abs(fract(q.x - q.y) - 0.5);
      float edge = 1.0 - smoothstep(0.04, 0.14, abs(diamond - 0.5));
      float glint = 0.5 + 0.5 * sin(floor(q.x) * 2.1 + floor(q.y) * 3.7 + t * 1.8);
      vec3 col = mix(bg, vec3(0.22, 0.56, 0.96), (edge * 0.45 + glint * 0.18) * u_intensity);
    `),
  },
  'quantum-interference': {
    motionId: 'MOTION-000375',
    name: 'Quantum Wavepacket Interference',
    geometry: 'Gaussian-enveloped wavepacket probability density',
    advection: 'Phase-velocity vs group-velocity dispersion wave',
    optics: 'Emerald-cyan probability density contours',
    fragmentGlsl: wrapShader(`
      float env = exp(-dot(p - m * 0.6, p - m * 0.6) * 4.2);
      float psi = cos(p.x * 22.0 - t * 3.2) * cos(p.y * 16.0 + t * 2.1) * env;
      float prob = psi * psi;
      vec3 col = mix(bg, vec3(0.06, 0.78, 0.72), prob * 0.75 * u_intensity);
      col += vec3(0.32, 0.55, 0.98) * env * 0.22 * u_intensity;
    `),
  },
  'holographic-foil': {
    motionId: 'MOTION-000376',
    name: 'Holographic Foil Spectral Shimmer',
    geometry: 'Micro-embossed security foil diagonal wave interference',
    advection: 'Pointer angle shifting spectral hue sweep across surface',
    optics: 'Luxury pearl-to-prism metallic foil reflection',
    fragmentGlsl: wrapShader(`
      float angle = (p.x * 3.2 + p.y * 2.4) + (m.x * 2.5 - m.y * 1.8) + sin(t * 0.7) * 0.8;
      float micro = 0.5 + 0.5 * sin(p.x * 42.0 - p.y * 28.0 + t * 2.0);
      vec3 foil = 0.58 + 0.42 * cos(vec3(0.0, 2.09, 4.18) + angle * 2.2);
      vec3 col = mix(bg, foil, (0.28 + micro * 0.16) * u_intensity);
    `),
  },
}
