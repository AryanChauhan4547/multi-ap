import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      colors: {
        background: 'rgb(var(--omni-canvas-rgb) / <alpha-value>)',
        foreground: 'rgb(var(--omni-text-rgb) / <alpha-value>)',
        sidebar: 'rgb(var(--omni-surface-rgb) / <alpha-value>)',
        'sidebar-hover': 'rgb(var(--omni-surface-2-rgb) / <alpha-value>)',
        card: 'rgb(var(--omni-surface-rgb) / <alpha-value>)',
        'card-border': 'rgb(var(--omni-border-rgb) / <alpha-value>)',
        border: 'rgb(var(--omni-border-rgb) / <alpha-value>)',
        primary: 'rgb(var(--omni-accent-rgb) / <alpha-value>)',
        'primary-light': 'var(--omni-ring)',
        secondary: 'rgb(var(--omni-accent-hover-rgb) / <alpha-value>)',
        'text-primary': 'rgb(var(--omni-text-rgb) / <alpha-value>)',
        'text-secondary': 'rgb(var(--omni-text-muted-rgb) / <alpha-value>)',
        'text-tertiary': 'rgb(var(--omni-text-subtle-rgb) / <alpha-value>)',
        success: 'rgb(var(--omni-success-rgb) / <alpha-value>)',
        warning: 'rgb(var(--omni-warning-rgb) / <alpha-value>)',
        error: 'rgb(var(--omni-danger-rgb) / <alpha-value>)',
        'omni-canvas': 'rgb(var(--omni-canvas-rgb) / <alpha-value>)',
        'omni-surface': 'rgb(var(--omni-surface-rgb) / <alpha-value>)',
        'omni-surface-2': 'rgb(var(--omni-surface-2-rgb) / <alpha-value>)',
        'omni-surface-3': 'rgb(var(--omni-surface-3-rgb) / <alpha-value>)',
        'omni-surface-raised': 'rgb(var(--omni-surface-raised-rgb) / <alpha-value>)',
        'omni-border': 'rgb(var(--omni-border-rgb) / <alpha-value>)',
        'omni-border-strong': 'rgb(var(--omni-border-strong-rgb) / <alpha-value>)',
        'omni-text': 'rgb(var(--omni-text-rgb) / <alpha-value>)',
        'omni-text-muted': 'rgb(var(--omni-text-muted-rgb) / <alpha-value>)',
        'omni-text-subtle': 'rgb(var(--omni-text-subtle-rgb) / <alpha-value>)',
        'omni-accent': 'rgb(var(--omni-accent-rgb) / <alpha-value>)',
        'omni-accent-hover': 'rgb(var(--omni-accent-hover-rgb) / <alpha-value>)',
        'omni-accent-solid': 'rgb(var(--omni-accent-solid-rgb) / <alpha-value>)',
        'omni-section-accent': 'var(--omni-section-accent)',
        'omni-section-accent-soft': 'var(--omni-section-accent-soft)',
        'omni-success': 'rgb(var(--omni-success-rgb) / <alpha-value>)',
        'omni-warning': 'rgb(var(--omni-warning-rgb) / <alpha-value>)',
        'omni-danger': 'rgb(var(--omni-danger-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        'omni-sm': 'var(--omni-radius-sm)',
        omni: 'var(--omni-radius)',
        'omni-lg': 'var(--omni-radius-lg)',
        'omni-xl': 'var(--omni-radius-xl)',
      },
      boxShadow: {
        'omni-xs': 'var(--omni-shadow-xs)',
        'omni-sm': 'var(--omni-shadow-sm)',
        'omni-md': 'var(--omni-shadow-md)',
        'omni-lg': 'var(--omni-shadow-lg)',
      },
      backdropBlur: {
        xs: '2px',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-in': 'slideIn 0.2s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-10px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
}
export default config
