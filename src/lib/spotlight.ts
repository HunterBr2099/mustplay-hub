import type { CatalogGame, UserState } from '../types/catalog';
import type { GameArtMap } from './gameArt';
import type { RankedGame } from './ranking';

export type SpotlightSlotId = 'now' | 'weekend' | 'twoWeeks' | 'holidays';

export interface SpotlightSlot {
  id: SpotlightSlotId;
  /** true quando o jogo de "now" é um que a pessoa marcou como Jogando. */
  isPlaying: boolean;
  item: RankedGame;
  /** Quantos jogos servem neste espaço de tempo (para saber se dá para sortear outro). */
  optionCount: number;
}

const TIME_SLOTS: Array<{ id: Exclude<SpotlightSlotId, 'now'>; min: number; max: number }> = [
  { id: 'weekend', min: 4, max: 14 },
  { id: 'twoWeeks', min: 20, max: 35 },
  { id: 'holidays', min: 55, max: 130 },
];

function isAvailable(game: CatalogGame, userState: UserState): boolean {
  const status = userState.entries[game.id]?.status;
  return status !== 'completed' && status !== 'hidden';
}

/** Jogos disponíveis para um espaço, do mais bem colocado ao menos. */
export function getSlotOptions(id: SpotlightSlotId, ranked: RankedGame[], userState: UserState): RankedGame[] {
  const available = ranked.filter(({ game }) => isAvailable(game, userState));
  const range = TIME_SLOTS.find((slot) => slot.id === id);
  if (!range) return available;
  return available.filter(
    ({ game }) => game.mainHours !== null && game.mainHours >= range.min && game.mainHours <= range.max,
  );
}

function findPlaying(ranked: RankedGame[], userState: UserState): RankedGame | undefined {
  return ranked
    .filter(({ game }) => userState.entries[game.id]?.status === 'playing')
    .sort((a, b) =>
      (userState.entries[b.game.id]?.updatedAt ?? '').localeCompare(userState.entries[a.game.id]?.updatedAt ?? ''),
    )[0];
}

/**
 * Monta as sugestões do topo: o jogo em andamento (ou um para começar) e um para cada tempo livre.
 * `picks` guarda os sorteios da pessoa; `art` dá preferência a jogos com arte larga entre os 30 primeiros.
 */
export function buildSpotlight(
  ranked: RankedGame[],
  userState: UserState,
  art: GameArtMap,
  picks: Partial<Record<SpotlightSlotId, string>> = {},
): SpotlightSlot[] {
  const used = new Set<string>();
  const slots: SpotlightSlot[] = [];

  for (const id of ['now', ...TIME_SLOTS.map((slot) => slot.id)] as SpotlightSlotId[]) {
    const options = getSlotOptions(id, ranked, userState);
    const playing = id === 'now' ? findPlaying(ranked, userState) : undefined;
    const free = options.filter(({ game }) => !used.has(game.id));
    const item =
      options.find(({ game }) => game.id === picks[id]) ??
      playing ??
      free.find(({ game, rank }) => rank <= 30 && art[game.id]?.wide) ??
      free[0] ??
      options[0];
    if (!item) continue;
    used.add(item.game.id);
    slots.push({ id, item, isPlaying: item.game.id === playing?.game.id, optionCount: options.length });
  }
  return slots;
}

/** Sorteia outro jogo para o mesmo espaço de tempo, entre os 40 mais bem colocados. */
export function pickAnother(
  slot: SpotlightSlot,
  ranked: RankedGame[],
  userState: UserState,
  random: () => number = Math.random,
): string {
  const others = getSlotOptions(slot.id, ranked, userState)
    .filter(({ game }) => game.id !== slot.item.game.id)
    .slice(0, 40);
  return others.length > 0 ? others[Math.floor(random() * others.length)].game.id : slot.item.game.id;
}
