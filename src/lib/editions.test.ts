import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEditions } from './editions';
import { matchExternalTitles } from './matching';
import { filterRankedGames, sortGamesByMode } from './ranking';
import { getEmulatorNamesForGame } from './whereToPlay';
import type { CatalogData, CatalogGame, FilterState, GameEdition } from '../types/catalog';

const read = <T>(name: string) => JSON.parse(readFileSync(`public/data/${name}`, 'utf8')) as T;
const full = read<{ games: Array<CatalogGame & { editions: GameEdition[] }> }>('catalog.json').games;
const list = read<CatalogData>('catalog-list.json').games;

describe('catálogo dividido', () => {
  it('a lista leve tem todos os jogos, e cada um tem a sua ficha', () => {
    expect(list.map((g) => g.id)).toEqual(full.map((g) => g.id));
    expect(full.filter((g) => !existsSync(`public/data/games/${g.id}.json`))).toEqual([]);
    expect(JSON.stringify(list[0])).not.toContain('synopsis');
  });

  it('buscar na lista leve dá o mesmo resultado que no catálogo completo', () => {
    const base: FilterState = {
      rankingMode: 'combined',
      topLimit: 'all',
      search: '',
      genre: 'all',
      platform: 'all',
      maxHours: null,
      onlyRecomp: false,
      onlyOfficialMustPlay: false,
      hideCompleted: true,
      hideHidden: true,
      statusFilter: 'all',
    };
    const find = (games: CatalogGame[], search: string) =>
      filterRankedGames(sortGamesByMode(games, 'combined'), { ...base, search }, { entries: {}, profiles: {} }).map(
        (r) => r.game.id,
      );
    for (const search of ['pcsx2', 'dolphin', 'zelda', 'remastered', 'recomp', 'valve', 'luta']) {
      expect(find(list, search), search).toEqual(find(full, search));
    }
  });

  it('links de emulador e reconhecimento de títulos não mudam', () => {
    expect(list.map(getEmulatorNamesForGame)).toEqual(full.map(getEmulatorNamesForGame));
    const titles = full.flatMap((g) => [g.title, ...g.editions.map((e) => e.title)]);
    expect(matchExternalTitles(titles, list, 'steam')).toEqual(matchExternalTitles(titles, full, 'steam'));
  });
});

describe('loadEditions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('junta as versões unificadas sem repetir e guarda em memória', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      Response.json(url.includes('/a.json') ? [{ title: 'Jogo' }] : [{ title: 'JOGO' }, { title: 'Jogo HD' }]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const game = { id: 'a', mergedIds: ['b'] };
    expect((await loadEditions(game)).map((e) => e.title)).toEqual(['Jogo', 'Jogo HD']);
    await loadEditions(game);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('depois de uma falha, tenta de novo', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    await expect(loadEditions({ id: 'c' })).rejects.toThrow('HTTP 500');
    vi.stubGlobal('fetch', async () => Response.json([{ title: 'Voltou' }]));
    expect(await loadEditions({ id: 'c' })).toHaveLength(1);
  });
});
