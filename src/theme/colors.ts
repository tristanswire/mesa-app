export const colors = {
  /** Primary background */
  cream: '#F7F2EA',
  /** Secondary surface, cards */
  oat: '#E9DDCF',
  /**
   * DECORATIVE on light surfaces (fails AA on Cream). On plain Ink it passes AA
   * (6.13:1), so it can carry labels there, and on Cook Mode's 8% cards (4.94:1)
   * and 10% chips (4.65:1) — but not on 12–14% Cream raised surfaces over Ink
   * (AffiliateCard, capsule active pill), where it drops to ~4.3:1.
   */
  clay: '#C98F63',
  /** Primary CTA, logo. WCAG AA on cream (6.97:1). Darkened from legacy #A85D3B. Never text on Ink (2.18:1). */
  terracotta: '#8A3A1E',
  /** Secondary text, icons and section labels on light surfaces. AA on cream (6.62:1), oat (5.52:1), white (7.38:1). */
  mute: '#5E544B',
  /** Primary text; also the dark surface (Home header, capsule nav, Cook Mode and Post-Cook dark). AAA on cream (15.22:1). */
  ink: '#1F1C19',
  white: '#FFFFFF',
  /** Secondary text and idle icons on Ink. AAA on ink (10.05:1); not for Cream surfaces. */
  muteOnDark: '#CFC6BA',
  /** Tinted ink (45%) for placeholders and inactive labels on cream. Not for body text (fails AA). */
  inkMuted: 'rgba(31, 28, 25, 0.45)',
} as const;

export type ColorToken = keyof typeof colors;
