export type PhysicsRecipeId =
  | 'verlet-ribbon'
  | 'magnetic-dipole'
  | 'pendulum-settle'
  | 'elastic-tether'
  | 'orbital-slingshot'
  | 'spring-detent'
  | 'inertia-momentum'
  | 'repulsion-swarm'
  | 'harmonic-wave'
  | 'gravity-well'

export interface PhysicsState {
  x: number
  y: number
  vx: number
  vy: number
}

export interface PhysicsTarget {
  x: number
  y: number
}

export interface PhysicsRecipeSpec {
  motionId: string
  name: string
  model: string
}

export const PHYSICS_RECIPES: Readonly<Record<PhysicsRecipeId, PhysicsRecipeSpec>> = {
  'verlet-ribbon': {
    motionId: 'MOTION-000261',
    name: 'Verlet Ribbon Follow',
    model: 'Velocity-Verlet second-order integration with compliant ribbon stiffness',
  },
  'magnetic-dipole': {
    motionId: 'MOTION-000262',
    name: 'Magnetic Dipole Pull',
    model: 'Softened inverse-square dipole attraction with viscous eddy damping',
  },
  'pendulum-settle': {
    motionId: 'MOTION-000263',
    name: 'Pendulum Angular Settle',
    model: 'Damped nonlinear pendulum angular restoring torque with radial constraint',
  },
  'elastic-tether': {
    motionId: 'MOTION-000264',
    name: 'Thresholded Elastic Tether',
    model: 'Slack deadzone radius with piecewise-linear Hookean tether beyond threshold',
  },
  'orbital-slingshot': {
    motionId: 'MOTION-000265',
    name: 'Orbital Slingshot Arc',
    model: 'Central attraction coupled with orthogonal tangential swirl impulse',
  },
  'spring-detent': {
    motionId: 'MOTION-000266',
    name: 'Quantized Spring Detent',
    model: 'Discrete spatial detent grid capture with critically damped micro-spring',
  },
  'inertia-momentum': {
    motionId: 'MOTION-000267',
    name: 'Viscous Inertia Momentum',
    model: 'Exponential viscous drag decay with gentle asymptotic target steering',
  },
  'repulsion-swarm': {
    motionId: 'MOTION-000268',
    name: 'Short-Range Repulsion Swarm',
    model: 'Inverse-square short-range exclusion zone balanced by weak far-field cohesion',
  },
  'harmonic-wave': {
    motionId: 'MOTION-000269',
    name: 'Harmonic Wave Coupling',
    model: 'Damped harmonic oscillator with orthogonal sinusoidal phase coupling',
  },
  'gravity-well': {
    motionId: 'MOTION-000270',
    name: 'Inverse-R Gravity Well',
    model: 'Softened inverse-distance gravitational capture with escape-speed cap',
  },
}

const EPS = 1e-4

export function stepPhysicsRecipe(
  recipe: PhysicsRecipeId,
  state: PhysicsState,
  target: PhysicsTarget,
  dtSec = 1 / 60,
): PhysicsState {
  const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 1 / 60))
  const dx = target.x - state.x
  const dy = target.y - state.y
  const distSq = dx * dx + dy * dy
  const dist = Math.sqrt(distSq)

  switch (recipe) {
    case 'verlet-ribbon': {
      const k = 140
      const drag = Math.exp(-7.5 * dt)
      const ax0 = dx * k
      const ay0 = dy * k
      const nx = state.x + state.vx * dt + 0.5 * ax0 * dt * dt
      const ny = state.y + state.vy * dt + 0.5 * ay0 * dt * dt
      const ax1 = (target.x - nx) * k
      const ay1 = (target.y - ny) * k
      const nvx = (state.vx + 0.5 * (ax0 + ax1) * dt) * drag
      const nvy = (state.vy + 0.5 * (ay0 + ay1) * dt) * drag
      return { x: nx, y: ny, vx: nvx, vy: nvy }
    }

    case 'magnetic-dipole': {
      const dipoleStrength = 4200
      const softening = 24
      const inv = dipoleStrength / (distSq + softening)
      const ux = dist > EPS ? dx / dist : 0
      const uy = dist > EPS ? dy / dist : 0
      const damping = Math.exp(-5.8 * dt)
      const nvx = (state.vx + ux * inv * dt) * damping
      const nvy = (state.vy + uy * inv * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'pendulum-settle': {
      const gOverL = 32
      const radialK = 48
      const rx = state.x - target.x
      const ry = state.y - target.y
      const r = Math.hypot(rx, ry)
      const theta = Math.atan2(rx, Math.max(0.25, Math.abs(ry) + 1.0))
      const angularAcc = -gOverL * Math.sin(theta)
      const ax = angularAcc * 18 - rx * radialK * 0.45
      const ay = -ry * radialK - Math.cos(theta) * 0.25 * r
      const damping = Math.exp(-4.2 * dt)
      const nvx = (state.vx + ax * dt) * damping
      const nvy = (state.vy + ay * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'elastic-tether': {
      const slackRadius = 18
      const tetherK = 220
      let ax = 0
      let ay = 0
      if (dist > slackRadius) {
        const stretch = dist - slackRadius
        ax = (dx / dist) * stretch * tetherK
        ay = (dy / dist) * stretch * tetherK
      }
      const damping = Math.exp(-6.5 * dt)
      const nvx = (state.vx + ax * dt) * damping
      const nvy = (state.vy + ay * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'orbital-slingshot': {
      const centralK = 95
      const swirlGain = 140
      const ux = dist > EPS ? dx / dist : 0
      const uy = dist > EPS ? dy / dist : 0
      const tx = -uy
      const ty = ux
      const swirlFalloff = 1 / (1 + dist * 0.04)
      const ax = dx * centralK + tx * swirlGain * swirlFalloff
      const ay = dy * centralK + ty * swirlGain * swirlFalloff
      const damping = Math.exp(-3.4 * dt)
      const nvx = (state.vx + ax * dt) * damping
      const nvy = (state.vy + ay * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'spring-detent': {
      const gridStep = 16
      const snappedX = Math.round(target.x / gridStep) * gridStep
      const snappedY = Math.round(target.y / gridStep) * gridStep
      const sdx = snappedX - state.x
      const sdy = snappedY - state.y
      const stiffness = 310
      const criticalDamp = 2 * Math.sqrt(stiffness)
      const ax = sdx * stiffness - state.vx * criticalDamp
      const ay = sdy * stiffness - state.vy * criticalDamp
      const nvx = state.vx + ax * dt
      const nvy = state.vy + ay * dt
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'inertia-momentum': {
      const viscosity = 3.2
      const steer = 18
      const decay = Math.exp(-viscosity * dt)
      const nvx = state.vx * decay + dx * steer * dt
      const nvy = state.vy * decay + dy * steer * dt
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'repulsion-swarm': {
      const repelRadius = 48
      const repelK = 6800
      const cohesionK = 14
      const ux = dist > EPS ? dx / dist : 1
      const uy = dist > EPS ? dy / dist : 0
      let ax = 0
      let ay = 0
      if (dist < repelRadius) {
        const rep = repelK / (distSq + 16)
        ax = -ux * rep
        ay = -uy * rep
      } else {
        ax = dx * cohesionK
        ay = dy * cohesionK
      }
      const damping = Math.exp(-5.2 * dt)
      const nvx = (state.vx + ax * dt) * damping
      const nvy = (state.vy + ay * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'harmonic-wave': {
      const omegaSq = 110
      const waveFreq = 0.08
      const waveAmp = 42
      const ax = dx * omegaSq + Math.cos(dy * waveFreq) * waveAmp
      const ay = dy * omegaSq + Math.sin(dx * waveFreq) * waveAmp
      const damping = Math.exp(-4.6 * dt)
      const nvx = (state.vx + ax * dt) * damping
      const nvy = (state.vy + ay * dt) * damping
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }

    case 'gravity-well': {
      const gravityG = 880
      const maxSpeed = 420
      const ux = dist > EPS ? dx / dist : 0
      const uy = dist > EPS ? dy / dist : 0
      const pull = gravityG / (dist + 6)
      const damping = Math.exp(-2.8 * dt)
      let nvx = (state.vx + ux * pull * dt) * damping
      let nvy = (state.vy + uy * pull * dt) * damping
      const speed = Math.hypot(nvx, nvy)
      if (speed > maxSpeed) {
        const scale = maxSpeed / speed
        nvx *= scale
        nvy *= scale
      }
      return {
        x: state.x + nvx * dt,
        y: state.y + nvy * dt,
        vx: nvx,
        vy: nvy,
      }
    }
  }
}
