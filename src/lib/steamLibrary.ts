import type { CatalogGame, LibraryEntry, SyncMatchCandidate, SyncMatchReport, UserState } from '../types/catalog';
import { COLLECTION_LABEL, matchExternalTitles } from './matching';
import { setGameStatusInState } from './storage';

export interface SteamLibraryPayload {
  /** Tudo que está na conta, com o tempo jogado. Ter o jogo não quer dizer que foi zerado. */
  owned: Array<{ name: string; playtimeMinutes: number }>;
  /** Jogos com o final comprovado por conquistas. */
  beaten: string[];
}

/** Quem jogou pelo menos isto da duração da história provavelmente terminou: vale perguntar. */
const LIKELY_BEATEN_RATIO = 0.9;

/**
 * Aplica uma sincronização da Steam:
 * - guarda a biblioteca ("Já tenho") com as horas jogadas;
 * - marca como zerado só o que as conquistas comprovam;
 * - propõe para revisão os jogos com tempo de sobra para a história;
 * - desfaz os "zerados" antigos que a Steam marcou só por tempo de jogo.
 */
export function applySteamLibrary(
  payload: SteamLibraryPayload,
  catalog: CatalogGame[],
  state: UserState,
): { state: UserState; report: SyncMatchReport } {
  // Do mais jogado ao menos: se duas versões casam com o mesmo jogo, valem as horas da principal
  const owned = [...payload.owned]
    .map((item) => ({ name: item.name.trim(), hours: Math.round(item.playtimeMinutes / 6) / 10 }))
    .sort((a, b) => b.hours - a.hours);
  const hoursByName = new Map<string, number>();
  for (const item of owned) if (!hoursByName.has(item.name)) hoursByName.set(item.name, item.hours);

  const ownedReport = matchExternalTitles([...hoursByName.keys()], catalog, 'steam');
  const ownedMatches = ownedReport.autoMatched;
  const beatenReport = matchExternalTitles(payload.beaten, catalog, 'steam');
  const beatenIds = new Set(beatenReport.autoMatched.map((cand) => cand.gameId));
  const gameById = new Map(catalog.map((game) => [game.id, game]));

  const library: Record<string, LibraryEntry> = {};
  // Quem tem a Master Chief Collection tem os Halo de dentro dela
  for (const cand of ownedReport.needsReview) {
    if (cand.externalTitle.startsWith(COLLECTION_LABEL)) library[cand.gameId] = { source: 'steam', hours: null };
  }
  for (const cand of ownedMatches) {
    library[cand.gameId] = { source: 'steam', hours: hoursByName.get(cand.externalTitle) ?? 0 };
  }

  let next: UserState = { ...state, library };
  for (const cand of beatenReport.autoMatched) {
    const existing = next.entries[cand.gameId];
    if (!existing || existing.source !== 'manual') {
      next = setGameStatusInState(next, cand.gameId, 'completed', 'steam', cand.externalTitle);
    }
  }

  let demotedCount = 0;
  for (const [gameId, entry] of Object.entries(state.entries)) {
    if (entry.source !== 'steam' || entry.status !== 'completed') continue;
    if (!library[gameId] || beatenIds.has(gameId)) continue;
    next = setGameStatusInState(next, gameId, 'unplayed', 'steam');
    demotedCount += 1;
  }

  // Títulos antigos da Steam também contavam como zerados em Lançamentos e Cronologia
  const beatenNames = new Set(payload.beaten);
  next = {
    ...next,
    syncedTitles: (next.syncedTitles ?? []).filter((title) => !hoursByName.has(title) || beatenNames.has(title)),
    syncedBySource: { ...next.syncedBySource, steam: payload.beaten },
  };

  const dismissed = new Set(state.dismissedMatches ?? []);
  const canAsk = (gameId: string) =>
    !dismissed.has(gameId) && (next.entries[gameId]?.status ?? 'unplayed') === 'unplayed';

  const likelyBeaten: SyncMatchCandidate[] = ownedMatches.flatMap((cand) => {
    const mainHours = gameById.get(cand.gameId)?.mainHours ?? null;
    const playedHours = library[cand.gameId].hours;
    if (mainHours === null || playedHours === null || playedHours < mainHours * LIKELY_BEATEN_RATIO || !canAsk(cand.gameId)) return [];
    return [{ ...cand, playedHours, mainHours }];
  });

  return {
    state: next,
    report: {
      source: 'steam',
      totalImported: hoursByName.size,
      autoMatched: beatenReport.autoMatched,
      needsReview: [...beatenReport.needsReview.filter((cand) => canAsk(cand.gameId)), ...likelyBeaten],
      unmatched: [],
      ownedCount: Object.keys(library).length,
      demotedCount,
    },
  };
}
