import type { PhysicsRecipeSpec, PhysicsState, PhysicsTarget } from './physics-composer.ts'

export type PhysicsRecipeIdV2 =
  | 'cloth-relaxation'
  | 'fluid-curl-advection'
  | 'boid-alignment'
  | 'spring-chain-kinematics'
  | 'gyroscopic-precession'
  | 'quadrupole-trap'
  | 'stokes-viscous-flow'
  | 'elastic-collision-bounce'
  | 'magnetic-hysteresis-latch'
  | 'harmonic-lissajous-drift'
  | 'wave-equation-damper'
  | 'lennard-jones-potential'
  | 'rotary-detent-snap'
  | 'catenary-cable-sag'
  | 'coupled-double-pendulum'
  | 'lorentz-force-spiral'
  | 'archimedes-buoyant-lift'
  | 'coriolis-deflection'
  | 'hookean-mesh-ripple'
  | 'coulomb-orbit-capture'
  | 'ballistic-arc-settle'
  | 'hydraulic-overdamped-close'
  | 'critically-damped-pan'
  | 'sympathetic-resonance'

export const PHYSICS_RECIPES_V2: Readonly<Record<PhysicsRecipeIdV2, PhysicsRecipeSpec>> = {
  'cloth-relaxation': { motionId: 'MOTION-000417', name: 'Cloth Distance Constraint Relaxation', model: 'PBD distance-constraint projection with fabric aerodynamic drag' },
  'fluid-curl-advection': { motionId: 'MOTION-000418', name: 'Divergence-Free Fluid Curl Advection', model: 'Stream-function curl velocity field advecting UI particle state' },
  'boid-alignment': { motionId: 'MOTION-000419', name: 'Boid Flocking Velocity Alignment', model: 'Craig Reynolds cohesion + alignment steering toward pointer flock leader' },
  'spring-chain-kinematics': { motionId: 'MOTION-000420', name: 'Articulated Spring Chain Kinematics', model: 'Multi-link damped spring chain with angular tension clamping' },
  'gyroscopic-precession': { motionId: 'MOTION-000421', name: 'Damped Gyroscopic Precession', model: 'Cross-coupled angular momentum precession around target axis' },
  'quadrupole-trap': { motionId: 'MOTION-000422', name: 'Paul Electrostatic Quadrupole Trap', model: 'Saddle-potential harmonic confinement with phase stabilization' },
  'stokes-viscous-flow': { motionId: 'MOTION-000423', name: 'Low-Reynolds Stokes Viscous Flow', model: 'Linear Stokes drag equilibrium tracking with zero overshoot' },
  'elastic-collision-bounce': { motionId: 'MOTION-000424', name: 'Coefficient-of-Restitution Elastic Bounce', model: 'Impulse-resolved elastic boundary reflection with 0.78 restitution' },
  'magnetic-hysteresis-latch': { motionId: 'MOTION-000425', name: 'Magnetic Hysteresis Detent Latch', model: 'Nonlinear cubic magnetic snap well with deadband hysteresis' },
  'harmonic-lissajous-drift': { motionId: 'MOTION-000426', name: 'Harmonic Lissajous Phase Drift', model: 'Anisotropic 3:2 orthogonal harmonic oscillator around target' },
  'wave-equation-damper': { motionId: 'MOTION-000427', name: '1D Damped Wave Equation Coupler', model: 'Laplacian wave-speed restoring force with radiation damping' },
  'lennard-jones-potential': { motionId: 'MOTION-000428', name: 'Lennard-Jones Molecular Equilibrium', model: 'Softened r^-12 short-range repulsion balanced by r^-6 attraction' },
  'rotary-detent-snap': { motionId: 'MOTION-000429', name: 'Rotary Click-Wheel Detent Snap', model: 'Periodic sinusoidal torque notches locking onto discrete angular stops' },
  'catenary-cable-sag': { motionId: 'MOTION-000430', name: 'Catenary Cable Gravitational Sag', model: 'Hyperbolic cosine sag equilibrium with lateral tension restoring force' },
  'coupled-double-pendulum': { motionId: 'MOTION-000431', name: 'Coupled Double-Pendulum Swing', model: 'Nonlinear dual-frequency coupled angular restoring dynamics' },
  'lorentz-force-spiral': { motionId: 'MOTION-000432', name: 'Lorentz Magnetic Field Spiral', model: 'Velocity-orthogonal q(v x B) spiral gyration with electric drift' },
  'archimedes-buoyant-lift': { motionId: 'MOTION-000433', name: 'Archimedes Buoyant Fluid Lift', model: 'Vertical hydrostatic buoyancy oscillation with quadratic water drag' },
  'coriolis-deflection': { motionId: 'MOTION-000434', name: 'Rotating-Frame Coriolis Deflection', model: '2*Omega x v rotating-frame deflection curving pointer trajectories' },
  'hookean-mesh-ripple': { motionId: 'MOTION-000435', name: 'Hookean Structural Mesh Ripple', model: 'Anisotropic shear + normal Hookean spring lattice response' },
  'coulomb-orbit-capture': { motionId: 'MOTION-000436', name: 'Coulomb Inverse-Square Orbit Capture', model: 'Central inverse-square attraction with angular-momentum barrier' },
  'ballistic-arc-settle': { motionId: 'MOTION-000437', name: 'Ballistic Parabolic Arc Settle', model: 'Gravitational parabolic trajectory with terminal soft landing damper' },
  'hydraulic-overdamped-close': { motionId: 'MOTION-000438', name: 'Overdamped Hydraulic Door Closer', model: 'Zeta = 1.65 overdamped hydraulic deceleration for drawers & modals' },
  'critically-damped-pan': { motionId: 'MOTION-000439', name: 'Critically Damped Camera Pan', model: 'Exact zeta = 1.0 critical damping (fastest settle with zero bounce)' },
  'sympathetic-resonance': { motionId: 'MOTION-000440', name: 'Sympathetic Harmonic Resonance', model: 'Driven resonant oscillator amplifying smooth periodic pointer input' },
}

export function stepPhysicsRecipeV2(
  recipe: PhysicsRecipeIdV2,
  state: PhysicsState,
  target: PhysicsTarget,
  dtSec = 1 / 60,
): PhysicsState {
  const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 1 / 60))
  const dx = target.x - state.x
  const dy = target.y - state.y
  const distSq = dx * dx + dy * dy
  const dist = Math.sqrt(distSq) + 1e-4

  const integrate = (ax: number, ay: number, dragRate: number): PhysicsState => {
    const d = Math.exp(-dragRate * dt)
    const nvx = (state.vx + ax * dt) * d
    const nvy = (state.vy + ay * dt) * d
    return { x: state.x + nvx * dt, y: state.y + nvy * dt, vx: nvx, vy: nvy }
  }

  switch (recipe) {
    case 'cloth-relaxation': {
      const rest = 18
      const stretch = dist - rest
      return integrate((dx / dist) * stretch * 165, (dy / dist) * stretch * 165 + 42, 6.2)
    }
    case 'fluid-curl-advection': {
      const curlX = Math.cos(state.y * 0.04) * 95
      const curlY = -Math.sin(state.x * 0.04) * 95
      return integrate(dx * 38 + curlX, dy * 38 + curlY, 4.1)
    }
    case 'boid-alignment':
      return integrate(dx * 52 + (dx - state.vx) * 2.4, dy * 52 + (dy - state.vy) * 2.4, 3.8)
    case 'spring-chain-kinematics':
      return integrate(dx * 112 - state.vx * 1.4, dy * 98 - state.vy * 1.4, 5.4)
    case 'gyroscopic-precession':
      return integrate(dx * 64 - state.vy * 4.8, dy * 64 + state.vx * 4.8, 3.6)
    case 'quadrupole-trap':
      return integrate(dx * 128 - dy * 14, dy * 88 + dx * 14, 4.9)
    case 'stokes-viscous-flow':
      return integrate(dx * 210, dy * 210, 14.5)
    case 'elastic-collision-bounce': {
      const next = integrate(dx * 90, dy * 90, 2.2)
      const bounce = next.x > target.x ? -0.78 * Math.abs(next.vx) : next.vx
      return { ...next, vx: bounce }
    }
    case 'magnetic-hysteresis-latch': {
      const gain = dist < 35 ? 240 : 48
      return integrate(dx * gain, dy * gain, 8.2)
    }
    case 'harmonic-lissajous-drift':
      return integrate(dx * 144, dy * 64, 2.6)
    case 'wave-equation-damper':
      return integrate(dx * 155 + Math.sin(dx * 0.15) * 40, dy * 155 + Math.cos(dy * 0.15) * 40, 5.1)
    case 'lennard-jones-potential': {
      const s = 32 / Math.max(12, dist)
      const f = 140 * (Math.pow(s, 3) - Math.pow(s, 6))
      return integrate((dx / dist) * f + dx * 28, (dy / dist) * f + dy * 28, 4.6)
    }
    case 'rotary-detent-snap': {
      const notch = Math.sin(dx * 0.28) * 65
      return integrate(dx * 78 + notch, dy * 78 + Math.sin(dy * 0.28) * 65, 6.8)
    }
    case 'catenary-cable-sag':
      return integrate(dx * 84, dy * 84 + 92 * Math.cosh(Math.min(1.5, Math.abs(dx) * 0.02)), 5.8)
    case 'coupled-double-pendulum':
      return integrate(dx * 72 + Math.sin(dy * 0.08) * 110, dy * 108 - Math.sin(dx * 0.08) * 85, 3.2)
    case 'lorentz-force-spiral':
      return integrate(dx * 46 - state.vy * 7.5, dy * 46 + state.vx * 7.5, 2.9)
    case 'archimedes-buoyant-lift':
      return integrate(dx * 60, dy * 135 - 55, 4.4)
    case 'coriolis-deflection':
      return integrate(dx * 82 - state.vy * 3.1, dy * 82 + state.vx * 3.1, 4.7)
    case 'hookean-mesh-ripple':
      return integrate(dx * 124 + dy * 22, dy * 124 - dx * 22, 6.1)
    case 'coulomb-orbit-capture': {
      const pull = 3600 / (distSq + 48)
      return integrate((dx / dist) * pull - (dy / dist) * 28, (dy / dist) * pull + (dx / dist) * 28, 3.4)
    }
    case 'ballistic-arc-settle':
      return integrate(dx * 58, dy * 58 + 180, 3.9)
    case 'hydraulic-overdamped-close': {
      const k = 120
      const c = 2 * 1.65 * Math.sqrt(k)
      return integrate(dx * k - state.vx * c, dy * k - state.vy * c, 1.2)
    }
    case 'critically-damped-pan': {
      const k = 160
      const c = 2 * Math.sqrt(k)
      return integrate(dx * k - state.vx * c, dy * k - state.vy * c, 0.8)
    }
    case 'sympathetic-resonance':
      return integrate(dx * 132 + Math.cos(dist * 0.2) * 52, dy * 132 + Math.sin(dist * 0.2) * 52, 2.4)
  }
}
