import { describe, expect, it } from 'vitest';
import { filterRankedGames, sortGamesByMode } from './ranking';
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
    makeGame('critic-king', 'Critic King', 98, 7.5),
    makeGame('user-king', 'User King', 84, 9.5),
    makeGame('balanced', 'Balanced Masterpiece', 95, 9.2),
  ];

  it('ordena e filtra elegibilidade corretamente por Críticos (90+), Usuários (8.5+) e Média', () => {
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
      'user-king',
      'critic-king',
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
    expect(filtered.map((r) => r.game.id)).toEqual(['user-king', 'critic-king']);
  });
});
