import type { CatalogGame, FilterState, RankingMode, UserState } from '../types/catalog';
import { genreSearchText, getGenreIds } from './genres';
import { normalizeTitle } from './matching';
import { getEmulatorNamesForGame } from './whereToPlay';

export interface RankedGame {
  game: CatalogGame;
  rank: number;
  displayScore: number | null;
}

const DISTINCT_REBOOT_TITLES = new Set([
  'god of war',
  'doom',
  'tomb raider',
  'prey',
  'call of duty',
  'call of duty modern warfare',
  'call of duty modern warfare 2',
  'call of duty modern warfare 3',
]);

const searchIndexCache = new WeakMap<CatalogGame, string>();
const platformHaystackCache = new WeakMap<CatalogGame, string>();
const genreIdsCache = new WeakMap<CatalogGame, ReturnType<typeof getGenreIds>>();

function getCachedGenreIds(game: CatalogGame): ReturnType<typeof getGenreIds> {
  let ids = genreIdsCache.get(game);
  if (!ids) {
    ids = getGenreIds(game.genre);
    genreIdsCache.set(game, ids);
  }
  return ids;
}

function getCachedPlatformHaystack(game: CatalogGame): string {
  let hay = platformHaystackCache.get(game);
  if (hay === undefined) {
    hay = `${game.officialPlatforms} ${game.scores.criticPlatform ?? ''} ${game.scores.userPlatform ?? ''}`;
    platformHaystackCache.set(game, hay);
  }
  return hay;
}

function getCachedSearchIndex(game: CatalogGame): string {
  let idx = searchIndexCache.get(game);
  if (idx === undefined) {
    const parts: string[] = [
      game.title,
      genreSearchText(game.genre),
      game.developer ?? '',
      game.publisher ?? '',
      game.officialPlatforms,
      ...getEmulatorNamesForGame(game),
    ];
    for (const ed of game.editions) {
      parts.push(ed.title, ed.howToPlay);
      for (const proj of ed.communityProjects) {
        parts.push(proj.name);
      }
    }
    idx = parts.join('\n').toLowerCase();
    searchIndexCache.set(game, idx);
  }
  return idx;
}

/**
 * Unifica entradas da mesma obra (versões de plataformas diferentes, remakes e remasters)
 * em um único card, mantendo a melhor nota no modo atual e juntando as edições.
 * Reboots com mesmo nome e anos distintos (ex.: God of War 2005 vs 2018) permanecem separados.
 */
export function mergeGameVersions(games: CatalogGame[], mode: RankingMode): CatalogGame[] {
  const groups = new Map<string, CatalogGame[]>();
  for (const g of games) {
    const baseKey = normalizeTitle(g.title) || g.id;
    const key = DISTINCT_REBOOT_TITLES.has(baseKey) && g.year ? `${baseKey}::${g.year}` : baseKey;
    const list = groups.get(key);
    if (list) list.push(g);
    else groups.set(key, [g]);
  }

  const merged: CatalogGame[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      merged.push(group[0]);
      continue;
    }

    // Prioriza entrada curada com dados ricos (HLTB/recomp) e depois maior nota no modo atual
    const sorted = [...group].sort((a, b) => {
      const aCurated = a.source === 'curated-legacy' ? 1 : 0;
      const bCurated = b.source === 'curated-legacy' ? 1 : 0;
      if (bCurated !== aCurated) return bCurated - aCurated;
      return (getModeScore(b, mode) ?? -1) - (getModeScore(a, mode) ?? -1);
    });

    const primary = sorted[0];
    const seenEditionTitles = new Set(primary.editions.map((e) => e.title.toLowerCase()));
    const combinedEditions = [...primary.editions];
    const extraAliases = new Set<string>(primary.aliases ?? []);

    let bestMeta = primary.scores.metascore;
    let bestUser = primary.scores.userScore;
    let bestCombined = primary.scores.combinedScore;

    for (const other of sorted.slice(1)) {
      extraAliases.add(other.title);
      if (other.scores.metascore !== null && (bestMeta === null || other.scores.metascore > bestMeta)) {
        bestMeta = other.scores.metascore;
      }
      if (other.scores.userScore !== null && (bestUser === null || other.scores.userScore > bestUser)) {
        bestUser = other.scores.userScore;
      }
      if (other.scores.combinedScore !== null && (bestCombined === null || other.scores.combinedScore > bestCombined)) {
        bestCombined = other.scores.combinedScore;
      }
      for (const ed of other.editions) {
        const key = ed.title.toLowerCase();
        if (!seenEditionTitles.has(key)) {
          seenEditionTitles.add(key);
          combinedEditions.push(ed);
        }
      }
    }

    merged.push({
      ...primary,
      aliases: Array.from(extraAliases),
      mergedIds: sorted.slice(1).map((other) => other.id),
      editions: combinedEditions,
      hasRecomp: combinedEditions.some((e) => e.communityProjects.length > 0),
      recompCount: combinedEditions.reduce((acc, e) => acc + e.communityProjects.length, 0),
      scores: {
        ...primary.scores,
        metascore: bestMeta,
        userScore: bestUser,
        combinedScore:
          bestMeta !== null && bestUser !== null
            ? Number(((bestMeta + bestUser * 10) / 2).toFixed(2))
            : bestCombined,
      },
    });
  }

  return merged;
}

/**
 * Calcula a pontuação principal usada para ordenação de acordo com o modo escolhido.
 */
export function getModeScore(game: CatalogGame, mode: RankingMode): number | null {
  const { metascore, userScore, combinedScore } = game.scores;
  if (mode === 'critics') return metascore;
  if (mode === 'users') return userScore !== null ? Number((userScore * 10).toFixed(2)) : null;
  if (combinedScore !== null) return combinedScore;
  if (metascore !== null && userScore !== null) {
    return Number(((metascore + userScore * 10) / 2).toFixed(2));
  }
  if (metascore !== null) return metascore;
  if (userScore !== null) return Number((userScore * 10).toFixed(2));
  return null;
}

/**
 * Ordena e filtra elegibilidade dos jogos conforme o modo de ranking:
 * - 'critics': apenas jogos com Metascore >= 75 (faixa verde no Metacritic)
 * - 'users': apenas jogos com User Score >= 7.5 (faixa verde no Metacritic)
 * - 'combined': apenas jogos com média combinada >= 75 (faixa verde)
 */
export function sortGamesByMode(games: CatalogGame[], mode: RankingMode): RankedGame[] {
  const eligible = games.filter((game) => {
    if (mode === 'critics') return (game.scores.metascore ?? 0) >= 75;
    if (mode === 'users') return (game.scores.userScore ?? 0) >= 7.5;
    return (getModeScore(game, 'combined') ?? 0) >= 75;
  });

  const withScores = eligible.map((game) => ({
    game,
    score: getModeScore(game, mode),
  }));

  withScores.sort((a, b) => {
    const scoreA = a.score ?? -1;
    const scoreB = b.score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;

    // Desempate secundário priorizando quantidade de avaliações
    if (mode === 'critics') {
      const cA = a.game.scores.criticCount ?? 0;
      const cB = b.game.scores.criticCount ?? 0;
      if (cB !== cA) return cB - cA;
      const uCountA = a.game.scores.userCount ?? 0;
      const uCountB = b.game.scores.userCount ?? 0;
      if (uCountB !== uCountA) return uCountB - uCountA;
      return (b.game.scores.userScore ?? -1) - (a.game.scores.userScore ?? -1);
    }
    if (mode === 'users') {
      const uCountA = a.game.scores.userCount ?? 0;
      const uCountB = b.game.scores.userCount ?? 0;
      if (uCountB !== uCountA) return uCountB - uCountA;
      const cA = a.game.scores.criticCount ?? 0;
      const cB = b.game.scores.criticCount ?? 0;
      if (cB !== cA) return cB - cA;
      return (b.game.scores.metascore ?? -1) - (a.game.scores.metascore ?? -1);
    }
    // combined tie-break: total reviews (critics + users), then criticCount, then metascore, then title
    const totalA = (a.game.scores.criticCount ?? 0) + (a.game.scores.userCount ?? 0);
    const totalB = (b.game.scores.criticCount ?? 0) + (b.game.scores.userCount ?? 0);
    if (totalB !== totalA) return totalB - totalA;
    const mA = a.game.scores.metascore ?? -1;
    const mB = b.game.scores.metascore ?? -1;
    if (mB !== mA) return mB - mA;
    const uA = a.game.scores.userScore ?? -1;
    const uB = b.game.scores.userScore ?? -1;
    if (uB !== uA) return uB - uA;
    return a.game.title.localeCompare(b.game.title);
  });

  return withScores.map((item, idx) => ({
    game: item.game,
    rank: idx + 1,
    displayScore: item.score,
  }));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Compara plataforma com fronteiras precisas para evitar colisões como
 * "DS" casar "3DS", "Switch" casar "Switch 2" ou "Xbox" misturar 4 gerações.
 */
export function matchesPlatform(haystack: string, platform: string): boolean {
  const key = platform.trim().toLowerCase();
  if (!key || key === 'all') return true;
  if (key === 'ds') return /(?:nintendo\s+ds\b|(?<!3)\bds\b)/i.test(haystack);
  if (key === '3ds') return /\b3ds\b/i.test(haystack);
  if (key === 'switch') return /\bswitch(?!\s*2)\b/i.test(haystack);
  if (key === 'switch 2') return /\bswitch\s*2\b/i.test(haystack);
  if (key === 'wii') return /\bwii(?!\s*u)\b/i.test(haystack);
  if (key === 'wii u') return /\bwii\s*u\b/i.test(haystack);
  if (key === 'xbox') return /\bxbox(?!\s*(?:360|one|series|live))\b/i.test(haystack);
  if (key === 'xbox 360') return /\bxbox\s*360\b/i.test(haystack);
  if (key === 'xbox one') return /\bxbox\s*one\b/i.test(haystack);
  if (key === 'xbox series' || key === 'xbox series x|s') return /\bxbox\s*series\b/i.test(haystack);
  if (key === 'ps1') return /\b(?:ps1|psx|playstation\s*1|playstation(?=\s*[,.)/-]|$))\b/i.test(haystack);
  if (key === 'ps vita') return /\b(?:ps\s*vita|playstation\s*vita|vita)\b/i.test(haystack);
  if (key === 'psp') return /\b(?:psp|playstation\s*portable)\b/i.test(haystack);
  if (key === 'gba') return /\b(?:gba|game\s*boy\s*advance)\b/i.test(haystack);
  if (key === 'pc') return /\b(?:pc|windows|steam|gog|epic)\b/i.test(haystack);
  return new RegExp(`\\b${escapeRegex(key)}\\b`, 'i').test(haystack);
}

/** O corte do Top 100 vale para navegar; quem busca um jogo ou olha a própria biblioteca quer o catálogo todo. */
export function isLimitedToTop100(filters: FilterState): boolean {
  return filters.topLimit === 100 && !filters.search.trim() && !filters.onlyOwned;
}

/**
 * Aplica filtros interativos ao catálogo já ranqueado, preservando a posição global no modo atual.
 */
export function filterRankedGames(
  ranked: RankedGame[],
  filters: FilterState,
  userState: UserState,
): RankedGame[] {
  const q = filters.search.trim().toLowerCase();

  const onlyTop100 = isLimitedToTop100(filters);

  const filtered = ranked.filter(({ game, rank }) => {
    if (onlyTop100 && rank > 100) return false;
    const entry = userState.entries[game.id];
    const status = entry?.status ?? 'unplayed';

    if (filters.statusFilter === 'completed_or_hidden') {
      if (status !== 'completed' && status !== 'hidden') return false;
    } else if (filters.statusFilter !== 'all') {
      if (status !== filters.statusFilter) return false;
    } else {
      if (filters.hideCompleted && status === 'completed') return false;
      if (filters.hideHidden && status === 'hidden') return false;
    }

    if (filters.onlyRecomp && !game.hasRecomp) return false;
    if (filters.onlyPtBr && !game.ptBr) return false;
    if (filters.onlyOwned && !userState.library?.[game.id]) return false;

    if (filters.decade && filters.decade !== 'all') {
      const y = game.year;
      if (y === null) return false;
      if (filters.decade === '1990s' && y > 1999) return false;
      if (filters.decade === '2000s' && (y < 2000 || y > 2009)) return false;
      if (filters.decade === '2010s' && (y < 2010 || y > 2019)) return false;
      if (filters.decade === '2020s' && y < 2020) return false;
    }

    if (filters.onlyOfficialMustPlay) {
      const m = game.scores.metascore ?? 0;
      const c = game.scores.criticCount ?? 0;
      if (m < 90 || c < 15) return false;
    }

    if (filters.genre !== 'all') {
      if (!getCachedGenreIds(game).some((id) => id === filters.genre)) return false;
    }

    if (filters.platform !== 'all') {
      if (!matchesPlatform(getCachedPlatformHaystack(game), filters.platform)) return false;
    }

    if (filters.maxHours !== null) {
      if (game.mainHours === null || game.mainHours > filters.maxHours) return false;
    }

    if (q) {
      if (!getCachedSearchIndex(game).includes(q)) return false;
    }

    return true;
  });

  const sortBy = filters.sortBy ?? 'score';
  if (sortBy === 'most_reviewed') {
    const getReviewCount = (g: CatalogGame) => {
      if (filters.rankingMode === 'critics') return g.scores.criticCount ?? 0;
      if (filters.rankingMode === 'users') return g.scores.userCount ?? 0;
      return (g.scores.criticCount ?? 0) + (g.scores.userCount ?? 0);
    };
    return [...filtered].sort((a, b) => {
      const cA = getReviewCount(a.game);
      const cB = getReviewCount(b.game);
      if (cB !== cA) return cB - cA;
      return a.rank - b.rank;
    });
  }
  if (sortBy === 'shortest') {
    return [...filtered].sort((a, b) => {
      const hA = a.game.mainHours ?? Number.POSITIVE_INFINITY;
      const hB = b.game.mainHours ?? Number.POSITIVE_INFINITY;
      if (hA !== hB) return hA - hB;
      return a.rank - b.rank;
    });
  }
  if (sortBy === 'newest') {
    return [...filtered].sort((a, b) => {
      const yA = a.game.year ?? -1;
      const yB = b.game.year ?? -1;
      if (yB !== yA) return yB - yA;
      return a.rank - b.rank;
    });
  }
  if (sortBy === 'oldest') {
    return [...filtered].sort((a, b) => {
      const yA = a.game.year ?? 9999;
      const yB = b.game.year ?? 9999;
      if (yA !== yB) return yA - yB;
      return a.rank - b.rank;
    });
  }

  return filtered;
}

/**
 * Jogos que a roleta pode sortear: os que passaram nos filtros da tela e ainda não foram
 * zerados/ocultados, com a posição global no modo escolhido (a mesma exibida nos cards).
 */
export function buildRoulettePool(
  allGames: CatalogGame[],
  filteredGames: CatalogGame[],
  mode: RankingMode,
  topLimit: 'all' | 100 | 50,
  userState: UserState,
): RankedGame[] {
  const filteredIds = new Set(filteredGames.map((g) => g.id));
  return sortGamesByMode(mergeGameVersions(allGames, mode), mode).filter(({ game, rank }) => {
    if (!filteredIds.has(game.id)) return false;
    if (topLimit !== 'all' && rank > topLimit) return false;
    const status = userState.entries[game.id]?.status;
    return status !== 'completed' && status !== 'hidden';
  });
}
