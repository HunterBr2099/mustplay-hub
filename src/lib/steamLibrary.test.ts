import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import steamHandler from '../../api/sync/steam';
import { applySteamLibrary } from './steamLibrary';
import type { CatalogData, UserGameEntry, UserState } from '../types/catalog';

const { games } = JSON.parse(readFileSync('public/data/catalog.json', 'utf8')) as CatalogData;
const EMPTY: UserState = { entries: {}, profiles: {} };
const own = (name: string, hours: number) => ({ name, playtimeMinutes: hours * 60 });
const entry = (over: Partial<UserGameEntry>): UserGameEntry => ({
  status: 'completed',
  source: 'steam',
  updatedAt: '2026-01-01',
  ...over,
});
const apply = (owned: Array<ReturnType<typeof own>>, beaten: string[] = [], state = EMPTY) =>
  applySteamLibrary({ owned, beaten }, games, state);

describe('applySteamLibrary', () => {
  it('ter o jogo não marca como zerado', () => {
    const { state, report } = apply([own('ELDEN RING', 5), own('Half-Life 2', 0)]);
    expect(state.library).toMatchObject({
      'elden-ring': { source: 'steam', hours: 5 },
      'half-life-2': { source: 'steam', hours: 0 },
    });
    expect(state.entries).toEqual({});
    expect(report).toMatchObject({ ownedCount: 2, needsReview: [], autoMatched: [] });
  });

  it('pergunta quando o tempo jogado dá para terminar a história', () => {
    const { state, report } = apply([own('Half-Life 2', 13), own('Red Dead Redemption 2', 20)]);
    expect(report.needsReview.map((c) => [c.gameId, c.playedHours])).toEqual([['half-life-2', 13]]);
    expect(state.entries).toEqual({});
  });

  it('marca como zerado o que as conquistas comprovam', () => {
    const { state } = apply([own('Halo: The Master Chief Collection', 40)], ['Halo 3']);
    expect(state.entries['halo-3']).toMatchObject({ status: 'completed', source: 'steam' });
    expect(state.library?.['halo-2']).toEqual({ source: 'steam', hours: null });
    expect(state.entries['halo-2']).toBeUndefined();
  });

  it('desfaz zerados antigos por tempo de jogo, mas respeita o que a pessoa marcou', () => {
    const before: UserState = {
      ...EMPTY,
      entries: {
        'elden-ring': entry({}),
        'half-life-2': entry({ source: 'manual' }),
        'portal-2': entry({ source: 'ygp' }),
        celeste: entry({ personalRating: 9 }),
        'metroid-prime': entry({}),
      },
    };
    const { state, report } = apply([own('ELDEN RING', 3), own('Half-Life 2', 3), own('Portal 2', 3), own('Celeste', 2)], [], before);
    expect(state.entries['elden-ring']).toBeUndefined();
    expect(state.entries['half-life-2'].status).toBe('completed');
    expect(state.entries['portal-2'].status).toBe('completed');
    expect(state.entries.celeste).toMatchObject({ status: 'unplayed', personalRating: 9 });
    expect(state.entries['metroid-prime'].status).toBe('completed'); // não veio na biblioteca: não mexe
    expect(report.demotedCount).toBe(2);
  });

  it('não pergunta de novo o que já foi ignorado, zerado ou está em andamento', () => {
    const before: UserState = {
      ...EMPTY,
      dismissedMatches: ['half-life-2'],
      entries: { 'portal-2': entry({ status: 'playing', source: 'manual' }), celeste: entry({ source: 'manual' }) },
    };
    const { report } = apply([own('Half-Life 2', 99), own('Portal 2', 99), own('Celeste', 99)], [], before);
    expect(report.needsReview).toEqual([]);
  });

  it('tira dos títulos antigos o que só estava lá por tempo de jogo', () => {
    const before = { ...EMPTY, syncedTitles: ['Jogo Fora do Ranking', 'Zerado no YGP'], syncedBySource: { ygp: ['X'] } };
    const { state } = apply([own('Jogo Fora do Ranking', 3)], [], before);
    expect(state.syncedTitles).toEqual(['Zerado no YGP']);
    expect(state.syncedBySource).toEqual({ ygp: ['X'], steam: [] });
  });

  it('usa as horas da versão mais jogada', () => {
    const { state } = apply([own('Half-Life: Source', 1), own('Half-Life', 12)]);
    expect(state.library?.['half-life'].hours).toBe(12);
  });
});

describe('API da Steam', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function call(library: unknown, achievements: unknown[] = []) {
    vi.stubEnv('STEAM_API_KEY', 'chave-de-teste');
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(url.includes('GetOwnedGames') ? { response: library } : { playerstats: { achievements } }),
    );
    const res = { statusCode: 0, body: '', setHeader() {}, end(text: string) { this.body = text; } };
    const req = { url: '/?profile=76561190000000000', headers: {}, socket: {} };
    await steamHandler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
    return { status: res.statusCode, data: JSON.parse(res.body) };
  }

  it('devolve a biblioteca inteira e só chama de zerado o que tem conquista', async () => {
    const { status, data } = await call(
      {
        games: [
          { appid: 1, name: 'DARK SOULS™ III', playtime_forever: 600 },
          { appid: 2, name: 'Halo: The Master Chief Collection', playtime_forever: 600 },
        ],
      },
      [{ achieved: 1, name: 'Finish the Fight' }],
    );
    expect(status).toBe(200);
    expect(data.owned).toHaveLength(2);
    expect(data.beaten).toEqual(['Halo 3']);

    const { state } = applySteamLibrary(data, games, EMPTY);
    expect(state.library?.['dark-souls-iii'].hours).toBe(10);
    expect(Object.keys(state.entries)).toEqual(['halo-3']);
  });

  it('avisa quando a biblioteca está privada', async () => {
    const { status, data } = await call({});
    expect(status).toBe(403);
    expect(data.error).toContain('privada');
  });
});
