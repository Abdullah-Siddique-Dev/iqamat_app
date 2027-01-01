/** The only place for visual values. Source: docs/design.md §1 and §3. */
export const colors = {
  bg: '#152036',
  surface: '#1b2a47',
  border: '#253a5c',
  primary: '#03a9f4',
  primaryPressed: '#0290d1',
  /** White on `primary` fails the contrast rule, dark navy passes (design.md §2). */
  onPrimary: '#152036',
  text: '#ffffff',
  textMuted: '#8a9bb5',
  success: '#00e396',
  danger: '#f44336',
  /** `danger` is too dark for small text (design.md §2). */
  dangerText: '#ff8a80',
  /** Edge of an input: must stand out from the background by 3:1. */
  inputBorder: '#8a9bb5',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { control: 8, card: 12 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 28 } as const;
export const touchTarget = 48;
