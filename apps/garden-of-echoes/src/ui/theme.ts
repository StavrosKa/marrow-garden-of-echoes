// The theme tokens of the app (art-and-motion.md, "Palette and type"; design 11 item 9). Every hex
// value is copied from the line of art-and-motion.md named in its comment. Scene and screen code
// takes its colours from this module, so a later theme pass changes values here and no call site.
// Token names are fixed here; the journal records them.

export const theme = Object.freeze({
  // Grey ramp, darkest to lightest (art-and-motion.md line 51).
  grey0: '#0A0C14',
  grey1: '#12151F',
  grey2: '#1D2130',
  grey3: '#2E3344',
  grey4: '#474D61',
  grey5: '#6B7186',
  grey6: '#9AA0B2',
  grey7: '#C9CDD8',
  // Base colours (art-and-motion.md line 41 for night, line 43 for lanternWarm).
  night: '#0B1030',
  lanternWarm: '#F0A840',
  // The glow of lanternWarm (art-and-motion.md line 43). The focus ring of the slice is drawn in it (line 58).
  lanternGlow: '#FFE2A0',
  // The rest of the palette, for Bloom, where all seven base colours are on screen (bloom-garden Req 1.2; art-and-motion.md
  // lines 42 to 50): the steps of night, foliage with its shadow and lit tones, the spirits, echoViolet, bloomPink and bone.
  night2: '#142257',
  night3: '#1F4B8A',
  moon: '#2A86C8',
  foliage: '#3F7A55',
  foliageShadow: '#1D3A32',
  foliageLit: '#7FB069',
  spiritBlue: '#4FC3F0',
  spiritGold: '#F7D774',
  echoViolet: '#B48CF2',
  bloomPink: '#EE98C4',
  bone: '#F3EBDD',
  // The themed interface (art-and-theme Req 5.2): secondary text (art-and-motion.md line 50) and the ember of lanternWarm (line 44).
  boneMuted: '#B9B4C7',
  lanternEmber: '#C27A2C',
});

export type ThemeToken = keyof typeof theme;

/** The eight steps of the grey ramp, darkest first. */
export const GREY_TOKENS = ['grey0', 'grey1', 'grey2', 'grey3', 'grey4', 'grey5', 'grey6', 'grey7'] as const;

/** The tokens a placeholder shape may use: the grey ramp and the one accent (art-and-motion.md, "Art direction"). */
export const SHAPE_TOKENS = [...GREY_TOKENS, 'lanternWarm'] as const satisfies readonly ThemeToken[];

const HEX_RADIX = 16;
const HEX_PREFIX_LENGTH = 1;

/** A token as the 0xRRGGBB number that the drawing code takes. */
export function colourNumber(token: ThemeToken): number {
  return Number.parseInt(theme[token].slice(HEX_PREFIX_LENGTH), HEX_RADIX);
}
