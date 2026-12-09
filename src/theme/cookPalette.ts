import { colors, type ColorToken } from './colors';

/**
 * A token at an opacity: "#F7F2EA" at 0.1 → "rgba(247, 242, 234, 0.1)". Every
 * Cook Mode tint is built this way so it stays tied to the token it came from.
 */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`withAlpha needs #RRGGBB, got ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((part) => parseInt(part, 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type CookTheme = 'dark' | 'light';

/** Fill, edge, text and icon of one timer-token state. */
export type CookTimerColors = {
  background: string;
  /** Always drawn (1.5) so the token keeps one size; equals the fill when there is no visible edge. */
  border: string;
  text: ColorToken;
  icon: string;
};

/**
 * Every color Cook Mode paints, per theme. Contrast (WCAG, tints blended over
 * their surface) is noted where it is tight; everything else is well above.
 */
export type CookPalette = {
  background: string;
  statusBar: 'light' | 'dark';
  /** Step text, chip names, idle timer text. */
  text: ColorToken;
  /** Exit and the step counter. */
  label: ColorToken;
  /** Recipe label, card labels, chip amounts, the current dot. */
  accent: ColorToken;
  dotDone: string;
  dotUpcoming: string;
  /** The Aa button and the theme toggle. */
  control: { background: string; text: ColorToken; icon: string };
  chip: { background: string; amount: ColorToken; name: ColorToken };
  card: { background: string; label: ColorToken; text: ColorToken };
  timer: { idle: CookTimerColors; running: CookTimerColors; done: CookTimerColors & { ring: string } };
  previous: { border: string; icon: string };
  next: { background: string; text: ColorToken; icon: string };
  /** The bottom fade over long steps: background at 0, then 1. */
  fade: [string, string];
};

export const cookPalettes: Record<CookTheme, CookPalette> = {
  dark: {
    background: colors.ink,
    statusBar: 'light',
    text: 'cream', // 15.22:1
    label: 'muteOnDark', // 10.05:1
    accent: 'clay', // 6.13:1
    dotDone: withAlpha(colors.cream, 0.55),
    dotUpcoming: withAlpha(colors.cream, 0.2),
    control: { background: withAlpha(colors.cream, 0.12), text: 'cream', icon: colors.cream }, // 10.82:1
    // 10%, not 12%: Clay on 12% is 4.34:1, on 10% it is 4.65:1.
    chip: { background: withAlpha(colors.cream, 0.1), amount: 'clay', name: 'cream' },
    // Clay 4.94:1, muteOnDark 8.09:1 on the 8% card.
    card: { background: withAlpha(colors.cream, 0.08), label: 'clay', text: 'muteOnDark' },
    timer: {
      // Edge Cream 40% on Ink: 3.53:1.
      idle: { background: withAlpha(colors.ink, 0), border: withAlpha(colors.cream, 0.4), text: 'cream', icon: colors.cream },
      // Ink on Clay 6.13:1; the Clay fill is its own edge (6.13:1 on Ink).
      running: { background: colors.clay, border: colors.clay, text: 'ink', icon: colors.ink },
      // Cream on Clay 18% over Ink 11.32:1; Clay edge 6.13:1 on Ink.
      done: {
        background: withAlpha(colors.clay, 0.18),
        border: colors.clay,
        text: 'cream',
        icon: colors.clay,
        ring: colors.clay,
      },
    },
    previous: { border: withAlpha(colors.cream, 0.4), icon: colors.cream }, // 3.53:1
    next: { background: colors.terracotta, text: 'cream', icon: colors.cream }, // 6.97:1
    fade: [withAlpha(colors.ink, 0), withAlpha(colors.ink, 1)],
  },
  light: {
    background: colors.cream,
    statusBar: 'dark',
    text: 'ink', // 15.22:1
    label: 'mute', // 6.62:1
    accent: 'terracotta', // 6.97:1
    dotDone: withAlpha(colors.ink, 0.55),
    dotUpcoming: withAlpha(colors.ink, 0.18),
    control: { background: colors.oat, text: 'ink', icon: colors.ink }, // 12.68:1
    chip: { background: colors.oat, amount: 'terracotta', name: 'ink' }, // 5.81:1 / 12.68:1
    card: { background: colors.white, label: 'terracotta', text: 'mute' }, // 7.76:1 / 7.38:1
    timer: {
      idle: { background: withAlpha(colors.cream, 0), border: colors.ink, text: 'ink', icon: colors.ink },
      // Cream on Terracotta 6.97:1, edge 6.97:1 on Cream.
      running: { background: colors.terracotta, border: colors.terracotta, text: 'cream', icon: colors.cream },
      // Ink on Terracotta 12% over Cream 12.64:1; edge 6.97:1.
      done: {
        background: withAlpha(colors.terracotta, 0.12),
        border: colors.terracotta,
        text: 'ink',
        icon: colors.terracotta,
        ring: colors.terracotta,
      },
    },
    previous: { border: colors.ink, icon: colors.ink },
    next: { background: colors.terracotta, text: 'cream', icon: colors.cream },
    fade: [withAlpha(colors.cream, 0), withAlpha(colors.cream, 1)],
  },
};
