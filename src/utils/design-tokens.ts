export const designTokens = {
  colors: {
    background: 'var(--background)',
    foreground: 'var(--foreground)',
    sidebar: 'var(--sidebar)',
    primary: 'var(--primary)',
    secondary: 'var(--secondary)',
    textSecondary: 'var(--text-secondary)',
    border: 'var(--border)',
    success: 'var(--success)',
    warning: 'var(--warning)',
    error: 'var(--error)',
    card: 'var(--card)',
  },
  radius: '0.5rem',
  shadow: '0 1px 3px rgba(0,0,0,0.1)',
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '2rem',
    xl: '4rem',
  },
  animation: {
    fadeIn: '0.2s ease-out',
    slideIn: '0.2s ease-out',
  },
} as const;
