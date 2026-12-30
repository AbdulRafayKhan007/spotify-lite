export const colors = {
  background: '#07080D',
  backgroundDeep: '#04050A',
  surface: '#10121B',
  surfaceElevated: '#181B28',
  surfaceHigh: '#232739',
  border: '#252A3D',
  borderSoft: 'rgba(255, 255, 255, 0.09)',
  primary: '#1DB954',
  primaryBright: '#22E06B',
  accent: '#8B5CF6',
  accentPink: '#F472B6',
  accentCyan: '#22D3EE',
  text: '#FFFFFF',
  textMuted: '#A9AFC6',
  textDim: '#6E748C',
  danger: '#F45B69',
  warning: '#FFB347',
  black: '#000000',
  white: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.72)',
  backdrop: 'rgba(0, 0, 0, 0.68)',
};

/** Reusable gradient pairs for hero cards, buttons, and backgrounds. */
export const gradients = {
  night: ['#0C1022', '#07080D'] as const,
  aurora: ['#1B0F3B', '#0B1530', '#07080D'] as const,
  primary: ['#3BF07F', '#0FA958'] as const,
  violet: ['#7C3AED', '#DB2777'] as const,
  ocean: ['#0EA5E9', '#6366F1'] as const,
  sunset: ['#F97316', '#DB2777'] as const,
  glass: ['rgba(255, 255, 255, 0.12)', 'rgba(255, 255, 255, 0.04)'] as const,
};

/** Soft dark drop shadow shared by raised cards and controls. */
export const glow = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.4,
  shadowRadius: 18,
  elevation: 10,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  pill: 999,
};

/** The app stays phone-sized when opened in a desktop browser. */
export const WEB_MAX_WIDTH = 560;
