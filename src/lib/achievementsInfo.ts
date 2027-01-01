export type AchievementAvailability = 'official' | 'official_and_community' | 'community' | 'none';

export interface AchievementSupportInfo {
  kind: AchievementAvailability;
  label: string;
  detail: string;
  sources: string[];
}

const OFFICIAL_PLATFORMS_RE =
  /\b(pc|steam|windows|ps3|ps4|ps5|playstation 3|playstation 4|playstation 5|ps vita|vita|xbox 360|xbox one|xbox series|epic|gog|stadia)\b/i;

const RETRO_ACHIEVEMENTS_RE =
  /\b(nes|snes|super nintendo|n64|nintendo 64|gamecube|gb\b|gbc|gba|game boy|nintendo ds|nds|dsi|ps1|ps2|playstation 1|playstation 2|psx|psp|dreamcast|saturn|mega drive|genesis|master system|arcade|neo geo|pc engine|turbografx|atari|msx|sega cd|32x|game gear|wonderswan|virtual boy|3do|jaguar|colecovision|intellivision)\b/i;

const NINTENDO_MODERN_ONLY_RE = /\b(switch|wii u|wii|3ds|nintendo 3ds)\b/i;

/**
 * Classifica se um jogo possui conquistas/troféus oficiais, pela comunidade
 * (RetroAchievements / RecompAchievements) ou não possui conquistas oficiais.
 */
export function getAchievementSupport(params: {
  officialPlatforms?: string | null;
  year?: number | null;
  hasRecomp?: boolean;
  isMod?: boolean;
}): AchievementSupportInfo {
  const plat = params.officialPlatforms || '';
  const hasOfficial = OFFICIAL_PLATFORMS_RE.test(plat);
  const hasRA = RETRO_ACHIEVEMENTS_RE.test(plat) || (params.year !== null && params.year !== undefined && params.year <= 2006 && !NINTENDO_MODERN_ONLY_RE.test(plat));
  const hasRecomp = Boolean(params.hasRecomp);

  const officialSources: string[] = [];
  if (/\b(pc|steam|windows)\b/i.test(plat)) officialSources.push('Steam/PC');
  if (/\b(ps3|ps4|ps5|playstation 3|playstation 4|playstation 5|vita)\b/i.test(plat)) officialSources.push('PlayStation Troféus');
  if (/\b(xbox 360|xbox one|xbox series)\b/i.test(plat)) officialSources.push('Xbox Conquistas');
  if (officialSources.length === 0 && hasOfficial) officialSources.push('Lojas oficiais');

  const communitySources: string[] = [];
  if (hasRA) communitySources.push('RetroAchievements');
  if (hasRecomp) communitySources.push('RecompAchievements');

  if (hasOfficial && communitySources.length > 0) {
    return {
      kind: 'official_and_community',
      label: 'Conquistas: Oficiais + Comunidade',
      detail: `${officialSources.join(', ')} + ${communitySources.join(', ')}`,
      sources: [...officialSources, ...communitySources],
    };
  }

  if (hasOfficial) {
    return {
      kind: 'official',
      label: 'Conquistas: Oficiais',
      detail: officialSources.join(', '),
      sources: officialSources,
    };
  }

  if (communitySources.length > 0) {
    return {
      kind: 'community',
      label: `Conquistas: Comunidade (${communitySources.join(' / ')})`,
      detail: `Sem troféus nativos no console original, mas suportado via ${communitySources.join(' e ')}.`,
      sources: communitySources,
    };
  }

  return {
    kind: 'none',
    label: 'Sem conquistas oficiais',
    detail: NINTENDO_MODERN_ONLY_RE.test(plat)
      ? 'Exclusivo Nintendo (sem sistema nativo de troféus/conquistas).'
      : 'Sem registro de conquistas oficiais ou da comunidade.',
    sources: [],
  };
}
