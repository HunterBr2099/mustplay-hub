/**
 * Cores do site a partir da arte dos jogos.
 *
 * public/data/game-art.json (gerado por scripts/build_game_art.mjs) guarda duas cores por jogo.
 * Aqui elas viram um tema completo, com a luminosidade corrigida até o texto ficar legível.
 */

export interface GameArt {
  /** Cor dominante da arte: define o clima do fundo. */
  base?: string;
  /** Cor mais viva da arte: define os destaques. */
  accent?: string;
  /** Arte horizontal (1920x620) da Steam, quando existe. */
  wide?: string;
  /** Posição horizontal do personagem na arte larga, de 0 a 1. */
  focus?: number;
}

export type GameArtMap = Record<string, GameArt>;
export type ColorScheme = 'dark' | 'light';

export const FALLBACK_ART = { base: '#3d4a5c', accent: '#ffb52e' } as const;

const MIN_CONTRAST = 4.5;

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function hexToRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function hexToHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

function hslToHex({ h, s, l }: Hsl): string {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre duas cores (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Identifica matizes amarelos/oliva que ficam amarronzados quando escurecidos no tema claro. */
function isMuddyLightHue(h: number): boolean {
  return h >= 26 && h <= 92;
}

/** Refina matiz e saturação no tema claro para evitar cores apagadas ou terrosas demais. */
function refineLightHue(h: number, s: number): { h: number; s: number } {
  if (s <= 12) return { h: 218, s: 62 };
  if (h >= 26 && h < 66) return { h: 16, s: Math.max(s, 76) };
  if (h >= 66 && h <= 92) return { h: 150, s: Math.max(s, 68) };
  return { h, s: Math.max(s, 66) };
}

/** Clareia (no escuro) ou escurece (no claro) a cor até ela ser legível sobre o fundo. */
function makeReadable(color: string, background: string, scheme: ColorScheme): string {
  const hsl = hexToHsl(color);
  if (scheme === 'light') {
    const refined = refineLightHue(hsl.h, hsl.s);
    hsl.h = refined.h;
    hsl.s = refined.s;
    hsl.l = 46;
  } else {
    // Cores quase cinzas continuam discretas; as demais não podem ficar lavadas
    if (hsl.s > 12) hsl.s = Math.max(hsl.s, 45);
    hsl.l = Math.max(hsl.l, 58);
  }

  let result = hslToHex(hsl);
  while (contrastRatio(result, background) < MIN_CONTRAST && hsl.l > 0 && hsl.l < 100) {
    hsl.l = Math.max(0, Math.min(100, hsl.l + (scheme === 'dark' ? 2 : -2)));
    result = hslToHex(hsl);
  }
  return result;
}

/** Ajusta a luminosidade até atingir o contraste mínimo contra o fundo. */
function adjustToContrast(hsl: Hsl, background: string, step: number, minRatio: number): string {
  const next = { ...hsl };
  let result = hslToHex(next);
  while (contrastRatio(result, background) < minRatio && next.l > 0 && next.l < 100) {
    next.l = Math.max(0, Math.min(100, next.l + step));
    result = hslToHex(next);
  }
  return result;
}

export interface SiteTheme {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  heroBg: string;
  heroAccent: string;
}

export function buildSiteTheme(art: GameArt | undefined, scheme: ColorScheme): SiteTheme {
  const { h, s } = hexToHsl(art?.base ?? FALLBACK_ART.base);
  const shade = (sat: number, l: number) => hslToHex({ h, s: Math.min(s, sat), l });
  const accentSource = art?.accent ?? FALLBACK_ART.accent;

  if (scheme === 'light') {
    const surfH = h >= 185 && h <= 265 ? h : 220;
    const bg = hslToHex({ h: surfH, s: 16, l: 93.5 });
    const surface = hslToHex({ h: surfH, s: 18, l: 99 });
    const surface2 = hslToHex({ h: surfH, s: 16, l: 90 });
    const surface3 = hslToHex({ h: surfH, s: 15, l: 85.5 });
    const border = hslToHex({ h: surfH, s: 17, l: 81.5 });
    const borderStrong = adjustToContrast({ h: surfH, s: 15, l: 48 }, surface2, -2, 3);
    const text = hslToHex({ h: surfH, s: 24, l: 10.5 });
    const muted = adjustToContrast({ h: surfH, s: 15, l: 34 }, surface3, -2, 4.5);

    const accentHsl = hexToHsl(accentSource);
    const chosenAccent =
      isMuddyLightHue(accentHsl.h) && s >= 25 && !isMuddyLightHue(h)
        ? (art?.base ?? FALLBACK_ART.base)
        : accentSource;
    let accent = makeReadable(chosenAccent, surface3, 'light');
    if (contrastRatio('#ffffff', accent) < MIN_CONTRAST) {
      accent = adjustToContrast(hexToHsl(accent), '#ffffff', -2, MIN_CONTRAST);
    }

    const heroBg = shade(48, 9.5);
    const heroAccent = makeReadable(accentSource, heroBg, 'dark');
    return {
      bg,
      surface,
      surface2,
      surface3,
      border,
      borderStrong,
      text,
      muted,
      accent,
      onAccent: '#ffffff',
      heroBg,
      heroAccent,
    };
  }

  const bg = shade(48, 7.5);
  const surface2 = shade(48, 15.5);
  const surface3 = shade(46, 20);
  const accent = makeReadable(accentSource, surface3, 'dark');
  return {
    bg,
    surface: shade(48, 12.5),
    surface2,
    surface3,
    border: shade(38, 27),
    borderStrong: adjustToContrast({ h, s: Math.min(s, 36), l: 44 }, surface2, 2, 3),
    text: '#f6f3ef',
    muted: shade(14, 77),
    accent,
    onAccent: bg,
    heroBg: bg,
    heroAccent: accent,
  };
}

/** Cor própria de um jogo dentro de uma lista (número, linha de tempo e botão). */
export function gameTone(art: GameArt | undefined, scheme: ColorScheme): string | undefined {
  if (!art?.accent) return undefined; // sem cor própria: o CSS usa o destaque do site
  if (scheme === 'light') {
    let tone = makeReadable(art.accent, '#d6dce6', 'light');
    if (contrastRatio('#ffffff', tone) < MIN_CONTRAST) {
      tone = adjustToContrast(hexToHsl(tone), '#ffffff', -2, MIN_CONTRAST);
    }
    return tone;
  }
  return makeReadable(art.accent, '#3a382a', 'dark');
}

/** Texto sobre um botão pintado com gameTone(). */
export function onTone(scheme: ColorScheme): string {
  return scheme === 'dark' ? '#120d0b' : '#ffffff';
}

/** A capa do catálogo tem 528px; o pódio e o destaque precisam da versão maior do IGDB. */
export function largeCover(url: string | null): string | null {
  return url ? url.replace(/(images\.igdb\.com\/.*\/)t_[a-z0-9_]+\//, '$1t_1080p/') : null;
}
