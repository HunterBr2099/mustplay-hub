import { describe, expect, it } from 'vitest';
import { buildRoulettePool, filterRankedGames, matchesPlatform, sortGamesByMode } from './ranking';
import type { CatalogGame, FilterState, UserState } from '../types/catalog';

function makeGame(id: string, title: string, metascore: number, userScore: number, criticCount = 30): CatalogGame {
  return {
    id,
    legacyOrder: 1,
    title,
    year: 2020,
    genre: 'Ação',
    statusNote: '',
    officialPlatforms: 'PC',
    officialLinks: [],
    coverUrl: null,
    scores: {
      metascore,
      criticPlatform: 'PC',
      criticCount,
      userScore,
      userPlatform: 'PC',
      userCount: 500,
      combinedScore: Number(((metascore + userScore * 10) / 2).toFixed(2)),
      criticRankOrigin: null,
      userRankOrigin: null,
      originLabel: '',
      criticUrl: null,
      userUrl: null,
    },
    mainHours: 12,
    hasRecomp: false,
    recompCount: 0,
    editions: [],
    source: 'curated-legacy',
  };
}

describe('ranking', () => {
  const games = [
    makeGame('critic-king', 'Critic King', 98, 7.2),
    makeGame('user-king', 'User King', 72, 9.5),
    makeGame('balanced', 'Balanced Masterpiece', 95, 9.2),
  ];

  it('ordena e filtra elegibilidade corretamente por Críticos (75+), Usuários (7.5+) e Média', () => {
    expect(sortGamesByMode(games, 'critics').map((r) => r.game.id)).toEqual([
      'critic-king',
      'balanced',
    ]);
    expect(sortGamesByMode(games, 'users').map((r) => r.game.id)).toEqual([
      'user-king',
      'balanced',
    ]);
    expect(sortGamesByMode(games, 'combined').map((r) => r.game.id)).toEqual([
      'balanced',
      'critic-king',
      'user-king',
    ]);
  });

  it('oculta jogos marcados como zerados quando hideCompleted está ativo', () => {
    const ranked = sortGamesByMode(games, 'combined');
    const userState: UserState = {
      entries: {
        balanced: { status: 'completed', source: 'ygp', updatedAt: '2026-12-24T00:00:00Z' },
      },
      profiles: {},
    };
    const filters: FilterState = {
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

    const filtered = filterRankedGames(ranked, filters, userState);
    expect(filtered.map((r) => r.game.id)).toEqual(['critic-king', 'user-king']);
  });
});

describe('corte do Top 100', () => {
  const many = Array.from({ length: 120 }, (_, i) => makeGame(`g${i}`, `Jogo Numero ${i}`, 99, 9.9 - i * 0.01));
  const base: FilterState = {
    rankingMode: 'combined',
    topLimit: 100,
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
  const state: UserState = { entries: {}, profiles: {}, library: { g110: { source: 'steam', hours: 1 } } };
  const run = (over: Partial<FilterState>) =>
    filterRankedGames(sortGamesByMode(many, 'combined'), { ...base, ...over }, state).map((r) => r.game.id);

  it('vale ao navegar', () => {
    expect(run({})).toHaveLength(100);
  });

  it('não esconde o que a pessoa busca nem o que ela já tem', () => {
    expect(run({ search: 'numero 115' })).toEqual(['g115']);
    expect(run({ onlyOwned: true })).toEqual(['g110']);
  });
});

describe('buildRoulettePool', () => {
  const games = [
    makeGame('first', 'First', 99, 9.9),
    makeGame('second', 'Second', 95, 9.5),
    makeGame('third', 'Third', 90, 9.0),
  ];
  const userState: UserState = {
    entries: { first: { status: 'completed', source: 'manual', updatedAt: '' } },
    profiles: {},
  };

  it('mantém a posição global mesmo com jogos filtrados ou zerados', () => {
    const pool = buildRoulettePool(games, [games[1], games[2]], 'combined', 'all', userState);
    expect(pool.map((r) => [r.game.id, r.rank])).toEqual([
      ['second', 2],
      ['third', 3],
    ]);
  });

  it('não sorteia jogo zerado nem fora dos filtros', () => {
    expect(buildRoulettePool(games, [games[0], games[2]], 'combined', 'all', userState).map((r) => r.game.id)).toEqual([
      'third',
    ]);
  });

  it('aplica o limite Top 50 sobre a posição global', () => {
    const many = Array.from({ length: 60 }, (_, i) => makeGame(`g${i}`, `Jogo Numero ${i}`, 99, 9.9 - i * 0.01));
    const pool = buildRoulettePool(many, many.slice(45), 'combined', 50, { entries: {}, profiles: {} });
    expect(pool.map((r) => r.rank)).toEqual([46, 47, 48, 49, 50]);
  });
});

describe('matchesPlatform', () => {
  it('não confunde DS com 3DS, Switch com Switch 2 nem gerações de Xbox', () => {
    expect(matchesPlatform('Nintendo 3DS', 'DS')).toBe(false);
    expect(matchesPlatform('Nintendo DS', 'DS')).toBe(true);
    expect(matchesPlatform('Switch 2', 'Switch')).toBe(false);
    expect(matchesPlatform('Nintendo Switch / PC', 'Switch')).toBe(true);
    expect(matchesPlatform('Switch 2', 'Switch 2')).toBe(true);
    expect(matchesPlatform('Xbox 360 / Xbox Series X|S', 'Xbox')).toBe(false);
    expect(matchesPlatform('Xbox', 'Xbox')).toBe(true);
    expect(matchesPlatform('Xbox 360', 'Xbox 360')).toBe(true);
    expect(matchesPlatform('Xbox Series X|S', 'Xbox Series X|S')).toBe(true);
    expect(matchesPlatform('Wii U', 'Wii')).toBe(false);
    expect(matchesPlatform('Wii', 'Wii')).toBe(true);
  });
});
