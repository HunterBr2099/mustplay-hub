import { describe, expect, it } from 'vitest';
import {
  MAX_RECENT_RELEASE_DAYS,
  classifyRelease,
  isCurrentYearCatalogGame,
  isEligibleForRadar,
  sortReleasedItems,
  sortUpcomingItems,
} from './releases';
import type { ReleaseItem } from '../components/ReleasesView';

const TODAY = new Date(2026, 11, 29); // 2026-12-29

function makeItem(overrides: Partial<ReleaseItem>): ReleaseItem {
  return {
    id: 'test-1',
    title: 'Test Game',
    kind: 'upcoming',
    wishlistRank: null,
    releaseDate: null,
    releaseLabelPt: 'Em breve (TBA)',
    releaseLabelEn: 'Coming soon (TBA)',
    platforms: ['PC'],
    genre: 'Action',
    developer: null,
    publisher: null,
    coverUrl: null,
    synopsis: '',
    synopsisEn: '',
    metascore: null,
    userScore: null,
    ptBr: null,
    steamAppId: null,
    storeUrl: 'https://example.com',
    itadUrl: null,
    metacriticUrl: null,
    trailerUrl: 'https://example.com',
    source: 'metacritic-recent',
    ...overrides,
  };
}

describe('classificação dinâmica de lançamentos e janela de 1 ano', () => {
  it('classifica Phantom Blade Zero (2026-10-29) como já lançado no ano atual e dentro de 1 ano', () => {
    const cls = classifyRelease(
      makeItem({
        title: 'Phantom Blade Zero',
        kind: 'recent',
        releaseDate: '2026-10-29',
        releaseLabelPt: '2026-10-29',
        releaseLabelEn: '2026-10-29',
      }),
      TODAY,
    );
    expect(cls.effectiveKind).toBe('released');
    expect(cls.isToday).toBe(false);
    expect(cls.ageDays).toBe(61);
    expect(cls.launchedYear).toBe(2026);
    expect(cls.isCurrentYear).toBe(true);
    expect(cls.isWithinOneYear).toBe(true);
    expect(isEligibleForRadar(makeItem({ kind: 'recent', releaseDate: '2026-10-29' }), false, TODAY)).toBe(true);
  });

  it('exclui jogos lançados há mais de 365 dias do radar ativo (ex.: Silksong 2025-09-04), exceto se na mira', () => {
    const silksong = makeItem({
      title: 'Hollow Knight: Silksong',
      kind: 'recent',
      releaseDate: '2025-09-04',
      releaseLabelPt: '2025-09-04',
      releaseLabelEn: '2025-09-04',
    });
    const cls = classifyRelease(silksong, TODAY);
    expect(cls.effectiveKind).toBe('released');
    expect(cls.ageDays).toBe(481);
    expect(cls.isCurrentYear).toBe(false);
    expect(cls.isWithinOneYear).toBe(false);
    expect(isEligibleForRadar(silksong, false, TODAY)).toBe(false);
    expect(isEligibleForRadar(silksong, true, TODAY)).toBe(true);
  });

  it('respeita exatamente os limites de 365 dias, 366 dias, hoje (0d) e amanhã (+1d)', () => {
    const exactly365 = makeItem({ kind: 'recent', releaseDate: '2025-12-29' });
    expect(classifyRelease(exactly365, TODAY).ageDays).toBe(MAX_RECENT_RELEASE_DAYS);
    expect(classifyRelease(exactly365, TODAY).isWithinOneYear).toBe(true);

    const day366 = makeItem({ kind: 'recent', releaseDate: '2025-12-28' });
    expect(classifyRelease(day366, TODAY).ageDays).toBe(366);
    expect(classifyRelease(day366, TODAY).isWithinOneYear).toBe(false);

    const launchesToday = makeItem({ kind: 'upcoming', releaseDate: '2026-12-29' });
    const clsToday = classifyRelease(launchesToday, TODAY);
    expect(clsToday.effectiveKind).toBe('released');
    expect(clsToday.isToday).toBe(true);
    expect(clsToday.isWithinOneYear).toBe(true);

    const tomorrow = makeItem({ kind: 'upcoming', releaseDate: '2026-12-30' });
    const clsTomorrow = classifyRelease(tomorrow, TODAY);
    expect(clsTomorrow.effectiveKind).toBe('upcoming');
    expect(clsTomorrow.daysUntil).toBe(1);
    expect(clsTomorrow.isWithinOneYear).toBe(false);
  });

  it('promove automaticamente um item marcado como upcoming no JSON cuja data já passou', () => {
    const staleUpcoming = makeItem({
      kind: 'upcoming',
      releaseDate: '2026-11-15',
      releaseLabelPt: '15/nov./2026',
      releaseLabelEn: '15 Nov, 2026',
    });
    const cls = classifyRelease(staleUpcoming, TODAY);
    expect(cls.effectiveKind).toBe('released');
    expect(cls.isCurrentYear).toBe(true);
    expect(cls.isWithinOneYear).toBe(true);
  });

  it('mantém a notificação de até 1 ano mesmo após a virada de ano civil', () => {
    const jan2027 = new Date(2027, 0, 15); // 2027-01-15
    const cls = classifyRelease(
      makeItem({ kind: 'recent', releaseDate: '2026-10-29' }),
      jan2027,
    );
    expect(cls.effectiveKind).toBe('released');
    expect(cls.ageDays).toBe(78);
    expect(cls.launchedYear).toBe(2026);
    expect(cls.isCurrentYear).toBe(false);
    expect(cls.isWithinOneYear).toBe(true);
  });

  it('identifica jogos do catálogo lançados no ano civil atual', () => {
    expect(isCurrentYearCatalogGame(2026, TODAY)).toBe(true);
    expect(isCurrentYearCatalogGame(2025, TODAY)).toBe(false);
    expect(isCurrentYearCatalogGame(null, TODAY)).toBe(false);
  });

  it('ordena já lançados do mais novo para o mais antigo e próximos da menor data para TBA', () => {
    const released = sortReleasedItems([
      makeItem({ id: 'a', title: 'Older', kind: 'recent', releaseDate: '2026-04-17', metascore: 85 }),
      makeItem({ id: 'b', title: 'Newest', kind: 'recent', releaseDate: '2026-11-19', metascore: 98 }),
    ]);
    expect(released.map((x) => x.id)).toEqual(['b', 'a']);

    const upcoming = sortUpcomingItems([
      makeItem({ id: 'tba', title: 'Judas', releaseDate: null, wishlistRank: null }),
      makeItem({ id: 'later', title: 'Fable', releaseDate: '2027-02-23', wishlistRank: 5 }),
      makeItem({ id: 'soon', title: 'Emberville', releaseDate: '2027-01-07', wishlistRank: 40 }),
      makeItem({ id: 'wish', title: 'Deadlock', releaseDate: null, wishlistRank: 1 }),
    ]);
    expect(upcoming.map((x) => x.id)).toEqual(['soon', 'later', 'wish', 'tba']);
  });
});
