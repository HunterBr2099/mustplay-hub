import { describe, expect, it } from 'vitest';
import type { RankedGame } from './ranking';
import { buildSpotlight, pickAnother } from './spotlight';
import type { CatalogGame, GameStatus, UserState } from '../types/catalog';

const ranked: RankedGame[] = [
  ['primeiro', 40],
  ['curto', 10],
  ['curto-com-arte', 13],
  ['medio', 30],
  ['longo', 80],
  ['sem-tempo', null],
].map(([id, mainHours], i) => ({
  game: { id, title: id, mainHours } as CatalogGame,
  rank: i + 1,
  displayScore: 90,
}));

const withStatus = (entries: Record<string, [GameStatus, string]>): UserState => ({
  entries: Object.fromEntries(
    Object.entries(entries).map(([id, [status, updatedAt]]) => [id, { status, updatedAt, source: 'manual' }]),
  ),
  profiles: {},
});
const nobody = withStatus({});
const ids = (state: UserState, ...rest: [Parameters<typeof buildSpotlight>[2]?, Parameters<typeof buildSpotlight>[3]?]) =>
  Object.fromEntries(buildSpotlight(ranked, state, rest[0] ?? {}, rest[1]).map((s) => [s.id, s.item.game.id]));

describe('buildSpotlight', () => {
  it('sugere o melhor colocado para cada tempo livre', () => {
    expect(ids(nobody)).toEqual({ now: 'primeiro', weekend: 'curto', twoWeeks: 'medio', holidays: 'longo' });
  });

  it('prefere quem tem arte larga', () => {
    const art = { primeiro: { wide: 'x' }, 'curto-com-arte': { wide: 'x' } };
    expect(ids(nobody, art)).toMatchObject({ now: 'primeiro', weekend: 'curto-com-arte' });
  });

  it('começa pelo jogo em andamento mais recente', () => {
    const state = withStatus({ medio: ['playing', '2026-01-01'], longo: ['playing', '2026-02-01'] });
    const [now] = buildSpotlight(ranked, state, {});
    expect([now.item.game.id, now.isPlaying]).toEqual(['longo', true]);
  });

  it('não sugere jogo zerado nem oculto, e some com o espaço sem opções', () => {
    const state = withStatus({ primeiro: ['completed', ''], curto: ['hidden', ''], longo: ['completed', ''] });
    expect(ids(state)).toEqual({ now: 'curto-com-arte', weekend: 'curto-com-arte', twoWeeks: 'medio' });
  });

  it('respeita o sorteio, mas o descarta quando o jogo é zerado', () => {
    const picks = { weekend: 'curto-com-arte' };
    expect(ids(nobody, {}, picks).weekend).toBe('curto-com-arte');
    expect(ids(withStatus({ 'curto-com-arte': ['completed', ''] }), {}, picks).weekend).toBe('curto');
  });
});

describe('pickAnother', () => {
  it('sorteia outro jogo do mesmo tempo livre', () => {
    const weekend = buildSpotlight(ranked, nobody, {}).find((s) => s.id === 'weekend')!;
    expect(pickAnother(weekend, ranked, nobody)).toBe('curto-com-arte');
  });

  it('mantém o jogo quando ele é a única opção', () => {
    const holidays = buildSpotlight(ranked, nobody, {}).find((s) => s.id === 'holidays')!;
    expect(pickAnother(holidays, ranked, nobody)).toBe('longo');
  });
});
