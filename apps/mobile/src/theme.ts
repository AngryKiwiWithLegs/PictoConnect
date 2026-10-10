// One small set of design tokens. Colors carry meaning, so they never change
// between screens: green = yes, red = no, amber = "Didn't get it", violet = the circle
// and the highlighted word (they point at the same thing).

export const color = {
  bg: '#F5F3EE',
  surface: '#FFFFFF',
  ink: '#1D2125',
  muted: '#6B7177',
  faint: '#A7ABB0',
  line: '#E3DFD6',
  yes: '#1E9E5A',
  no: '#D64541',
  lost: '#E8A912',
  lostInk: '#4A3500',
  focus: '#7B3FE4',
  focusSoft: '#EFE7FD',
  tutorInk: '#1B6FD1',
  learnerInk: '#E2621B',
  online: '#1E9E5A',
  offline: '#B9BDC2',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
