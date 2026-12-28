import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectHubGamesFromAchievements } from '../../api/_hubAchievements';
import { getTimelineMatchKeys, matchExternalTitles, mergeSyncReports, normalizeTitle } from './matching';
import type { CatalogData, CatalogGame } from '../types/catalog';

const SAMPLE_CATALOG: CatalogGame[] = [
  {
    id: 'the-legend-of-zelda-ocarina-of-time',
    legacyOrder: 1,
    title: 'The Legend of Zelda: Ocarina of Time',
    year: 1998,
    genre: 'Ação e aventura',
    statusNote: '',
    officialPlatforms: 'Nintendo 64, 3DS',
    officialLinks: [],
    coverUrl: null,
    scores: {
      metascore: 99,
      criticPlatform: 'Nintendo 64',
      criticCount: 22,
      userScore: 9.1,
      userPlatform: 'Nintendo 64',
      userCount: 14916,
      combinedScore: 95,
      criticRankOrigin: 1,
      userRankOrigin: 7,
      originLabel: 'Críticos #1 · Usuários #7',
      criticUrl: null,
      userUrl: null,
    },
    mainHours: 26.75,
    hasRecomp: true,
    recompCount: 1,
    editions: [],
    source: 'curated-legacy',
  },
  {
    id: 'the-witcher-3-wild-hunt',
    legacyOrder: 10,
    title: 'The Witcher 3: Wild Hunt',
    year: 2015,
    genre: 'RPG de ação',
    statusNote: '',
    officialPlatforms: 'PC, PS5',
    officialLinks: [],
    coverUrl: null,
    scores: {
      metascore: 94,
      criticPlatform: 'PS5',
      criticCount: 37,
      userScore: 8.7,
      userPlatform: 'PS5',
      userCount: 793,
      combinedScore: 90.5,
      criticRankOrigin: 40,
      userRankOrigin: 6,
      originLabel: 'Críticos #40 · Usuários #6',
      criticUrl: null,
      userUrl: null,
    },
    mainHours: 51.6,
    hasRecomp: false,
    recompCount: 0,
    editions: [],
    source: 'curated-legacy',
  },
];

describe('matching', () => {
  it('normaliza sufixos de edição e numerais romanos', () => {
    expect(normalizeTitle('The Witcher III: Wild Hunt - Complete Edition (PS5)')).toBe(
      'witcher 3 wild hunt',
    );
    expect(normalizeTitle('The Legend of Zelda: Ocarina of Time 3D')).toBe(
      'legend of zelda ocarina of time',
    );
  });

  it('reconhece jogos do YGP com variações de edição e expande coletâneas como Master Chief Collection', () => {
    const extendedCatalog: CatalogGame[] = [
      ...SAMPLE_CATALOG,
      {
        ...SAMPLE_CATALOG[0],
        id: 'halo-combat-evolved',
        title: 'Halo: Combat Evolved',
        year: 2001,
      },
    ];

    const report = matchExternalTitles(
      [
        'The Legend of Zelda: Ocarina of Time 3D',
        'The Witcher 3: Wild Hunt – Complete Edition',
        'Halo: The Master Chief Collection',
        'Jogo Inexistente 999',
      ],
      extendedCatalog,
      'ygp',
    );

    expect(report.autoMatched.map((m) => m.gameId)).toEqual([
      'the-legend-of-zelda-ocarina-of-time',
      'the-witcher-3-wild-hunt',
    ]);
    expect(report.needsReview.map((m) => m.gameId)).toEqual(['halo-combat-evolved']);
    expect(report.unmatched).toEqual(['Jogo Inexistente 999']);
  });

  it('não confunde Super Mario 3D World com Super Mario World', () => {
    expect(normalizeTitle('Super Mario 3D World')).toBe('super mario 3d world');
    expect(normalizeTitle('Super Mario World')).toBe('super mario world');
  });

  it('bloqueia falsos positivos de spin-offs e aceita Master Collection Version automaticamente', () => {
    const catalog: CatalogGame[] = [
      { ...SAMPLE_CATALOG[0], id: 'mgs1', title: 'Metal Gear Solid' },
      { ...SAMPLE_CATALOG[0], id: 'mgs2', title: 'Metal Gear Solid 2: Sons of Liberty' },
      { ...SAMPLE_CATALOG[0], id: 'mgs4', title: 'Metal Gear Solid 4: Guns of the Patriots' },
      { ...SAMPLE_CATALOG[0], id: 'gta-vc', title: 'Grand Theft Auto: Vice City' },
      { ...SAMPLE_CATALOG[0], id: 're1', title: 'Resident Evil (Remake)' },
      { ...SAMPLE_CATALOG[0], id: 're2', title: 'Resident Evil 2' },
      { ...SAMPLE_CATALOG[0], id: 're3', title: 'Resident Evil 3: Nemesis' },
      { ...SAMPLE_CATALOG[0], id: 'myth', title: 'Myth: The Fallen Lords' },
      { ...SAMPLE_CATALOG[0], id: 'cod1', title: 'Call of Duty' },
      { ...SAMPLE_CATALOG[0], id: 'hl1', title: 'Half-Life' },
      { ...SAMPLE_CATALOG[0], id: 'smbw', title: 'Super Mario Bros. Wonder' },
    ];

    const report = matchExternalTitles(
      [
        'Metal Gear Solid 4: Guns of the Patriots - Master Collection Version',
        'Grand Theft Auto: Vice City Stories',
        'Resident Evil: Survivor',
        'Resident Evil Requiem',
        'Lords of the Fallen',
        'Call of Duty: WWII',
        'Call of Duty HQ',
        'Resident Evil: Revelations 2',
        'Half-Life: Decay',
        'New Super Mario Bros.',
        'Resident Evil 3',
      ],
      catalog,
      'ygp',
    );

    expect(report.autoMatched.map((m) => m.gameId)).toEqual(['mgs4']);
    expect(report.needsReview.map((m) => m.gameId)).toEqual(['re3']);
  });

  it("reconhece Demon's Souls com variações de apóstrofo, plataforma e remake", () => {
    const catalog: CatalogGame[] = [{ ...SAMPLE_CATALOG[0], id: 'demons-souls', title: "Demon's Souls" }];
    for (const raw of ["Demon's Souls", "Demon’s Souls", "Demon's Souls (PS5)", "Demon's Souls Remake", 'Demons Souls']) {
      const rep = matchExternalTitles([raw], catalog, 'ygp');
      expect(rep.autoMatched.map((m) => m.gameId)).toEqual(['demons-souls']);
    }
  });

  it('evita falsos positivos em Super Smash Bros. Ultimate, Call of Duty (2003), Tomb Raider (1996) e DMC 1', () => {
    const catalog: CatalogGame[] = [
      { ...SAMPLE_CATALOG[0], id: 'smash-ultimate', title: 'Super Smash Bros. Ultimate', year: 2018 },
      { ...SAMPLE_CATALOG[0], id: 'cod-2003', title: 'Call of Duty', year: 2003 },
      { ...SAMPLE_CATALOG[0], id: 'tomb-raider-1996', title: 'Tomb Raider', year: 1996 },
      {
        ...SAMPLE_CATALOG[0],
        id: 'dmc-1',
        title: 'Devil May Cry',
        year: 2001,
        editions: [
          {
            type: 'Remaster',
            title: 'Devil May Cry HD Collection (2012)',
            year: 2012,
            coverUrl: null,
            coverAlt: '',
            synopsis: '',
            howToPlay: '',
            sourceUrl: null,
            communityProjects: [],
            hltb: { main: '-', mainHours: null, mainSides: '-', mainSidesHours: null, completionist: '-', completionistHours: null, allPlayStyles: '-', allPlayStylesHours: null, url: null, note: null },
            trailer: null,
          },
        ],
      },
    ];

    const rep = matchExternalTitles(
      [
        'Super Smash Bros.',
        'Call of Duty',
        'Tomb Raider (2013)',
        'Tomb Raider: Definitive Edition',
        'Devil May Cry HD Collection',
      ],
      catalog,
      'ygp',
    );

    expect(rep.autoMatched).toEqual([]);
    // Call of Duty sem ano e DMC HD Collection vão para revisão manual, nunca auto-marcados
    expect(rep.needsReview.map((m) => m.gameId)).toContain('cod-2003');
    expect(rep.needsReview.map((m) => m.gameId)).toContain('dmc-1');
    expect(rep.needsReview.map((m) => m.gameId)).not.toContain('smash-ultimate');
    expect(rep.needsReview.map((m) => m.gameId)).not.toContain('tomb-raider-1996');
  });

  it('reconhece variações de Call of Duty, Half-Life e títulos compostos da Ordem Cronológica', () => {
    expect(normalizeTitle('Half-Life 2: Episode One')).toBe('half life 2 episode 1');
    expect(normalizeTitle('Half-Life 2: Episode 1')).toBe('half life 2 episode 1');
    expect(normalizeTitle('Half-Life 2: Episode Two')).toBe('half life 2 episode 2');
    expect(normalizeTitle('Call of Duty: WWII')).toBe('call of duty ww2');
    expect(normalizeTitle('Call of Duty: WW2')).toBe('call of duty ww2');
    expect(normalizeTitle('Call of Duty: Modern Warfare 2 Campaign Remastered')).toBe('call of duty modern warfare 2');

    expect(getTimelineMatchKeys('Half-Life (Remake: Black Mesa)')).toEqual(
      expect.arrayContaining(['half life', 'black mesa']),
    );
    expect(getTimelineMatchKeys('Resident Evil 4 + DLC Separate Ways')).toContain('resident evil 4');
    expect(getTimelineMatchKeys('God of War Ragnarök + DLC Valhalla')).toContain('god of war ragnarok');
    expect(getTimelineMatchKeys('Call of Duty: Modern Warfare I, II e III (Reboot)')).toEqual(
      expect.arrayContaining([
        'call of duty modern warfare',
        'call of duty modern warfare 2',
        'call of duty modern warfare 3',
      ]),
    );
  });

  it('detecta Call of Duty: Black Ops 6 e Halo individuais por conquistas dentro do hub/coletânea', () => {
    const codDetected = detectHubGamesFromAchievements('Call of Duty®', [
      { name: 'Case Closed', description: 'Complete the Campaign in Black Ops 6' },
    ]);
    expect(codDetected).toEqual(['Call of Duty: Black Ops 6']);

    const haloDetected = detectHubGamesFromAchievements('Halo: The Master Chief Collection', [
      { name: 'The Maw', description: 'Halo: CE: Complete The Maw' },
      { name: 'Finish the Fight', description: 'Halo 3: Complete the Campaign' },
    ]);
    expect(haloDetected).toEqual(['Halo: Combat Evolved', 'Halo 3']);

    const reVillageDlc = detectHubGamesFromAchievements('Resident Evil Village', [
      { name: 'Teenage Angst', description: 'Complete Shadows of Rose on Standard difficulty.' },
    ]);
    expect(reVillageDlc).toEqual(['Resident Evil Village: Shadows of Rose']);

    const arkhamDlc = detectHubGamesFromAchievements('Batman: Arkham Knight', [
      { name: 'A Heart Broken in Two', description: 'Complete A Matter of Family.' },
    ]);
    expect(arkhamDlc).toEqual(['DLC Batgirl: A Matter of Family']);
  });

  it('não confunde Silent Hill f com Silent Hill (1999) nem Modern Warfare II (2022) com MW2 (2009)', () => {
    const catalog: CatalogGame[] = [
      { ...SAMPLE_CATALOG[0], id: 'silent-hill', title: 'Silent Hill', year: 1999 },
      { ...SAMPLE_CATALOG[0], id: 'cod-mw2-2009', title: 'Call of Duty: Modern Warfare 2', year: 2009 },
    ];
    const rep = matchExternalTitles(
      ['Silent Hill f', 'Call of Duty: Modern Warfare II', 'Call of Duty: Modern Warfare II (2022)'],
      catalog,
      'ygp',
    );
    expect(rep.autoMatched).toEqual([]);
    expect(rep.needsReview).toEqual([]);
  });
});

describe('nomes de loja com ™ e ®', () => {
  const { games } = JSON.parse(readFileSync('public/data/catalog.json', 'utf8')) as CatalogData;
  const autoId = (title: string) => matchExternalTitles([title], games, 'steam').autoMatched[0]?.gameId;

  it('não cola "tm" na palavra anterior', () => {
    expect(normalizeTitle('DARK SOULS™ III')).toBe(normalizeTitle('Dark Souls III'));
    expect(autoId('Sekiro™: Shadows Die Twice - GOTY Edition')).toBe('sekiro-shadows-die-twice');
    expect(autoId('BioShock™')).toBe('bioshock');
  });

  it('reconhece com ™ todo jogo do catálogo que é reconhecido sem ele', () => {
    const plain = matchExternalTitles(games.map((g) => g.title), games, 'steam');
    const marked = matchExternalTitles(games.map((g) => g.title.replace(/^[^:]+/, '$&™')), games, 'steam');
    expect(plain.autoMatched.length).toBeGreaterThan(400);
    expect(marked.autoMatched.map((m) => m.gameId)).toEqual(plain.autoMatched.map((m) => m.gameId));
  });

  it('mantém o nome original da loja no relatório', () => {
    expect(matchExternalTitles(['Jogo Fora do Catálogo™'], games, 'steam').unmatched).toEqual([
      'Jogo Fora do Catálogo™',
    ]);
  });
});

describe('títulos ambíguos', () => {
  const godOfWar: CatalogGame = { ...SAMPLE_CATALOG[0], id: 'god-of-war', title: 'God of War', year: 2018 };
  const ragnarok: CatalogGame = { ...SAMPLE_CATALOG[0], id: 'ragnarok', title: 'God of War: Ragnarok', year: 2022 };

  it.each([[[godOfWar, ragnarok]], [[ragnarok, godOfWar]]])('sugere o próprio God of War, não Ragnarok', (catalog) => {
    const report = matchExternalTitles(['God of War'], catalog, 'steam');
    expect(report.autoMatched).toEqual([]);
    expect(report.needsReview.map((c) => c.gameId)).toEqual(['god-of-war']);
  });

  it('não sugere Ragnarok para o God of War de 2005 e ainda reconhece o Ragnarok', () => {
    const catalog = [godOfWar, ragnarok];
    expect(matchExternalTitles(['God of War (2005)'], catalog, 'steam').needsReview).toEqual([]);
    expect(matchExternalTitles(['God of War Ragnarök'], catalog, 'steam').autoMatched[0]?.gameId).toBe('ragnarok');
  });
});

describe('mergeSyncReports', () => {
  const cand = (gameId: string) => ({
    externalTitle: gameId,
    gameId,
    gameTitle: gameId,
    confidence: 0.9,
    reason: 'token' as const,
  });
  const steam = {
    source: 'steam' as const,
    totalImported: 3,
    autoMatched: [cand('a')],
    needsReview: [cand('halo-2'), cand('halo-3')],
    unmatched: ['x'],
  };
  const xbox = {
    source: 'xbox' as const,
    totalImported: 2,
    autoMatched: [cand('halo-3')],
    needsReview: [cand('mass-effect'), cand('halo-2'), cand('a')],
    unmatched: ['x', 'y'],
  };

  it('soma as revisões das plataformas, sem repetir nem reperguntar o que já foi marcado', () => {
    const merged = mergeSyncReports(mergeSyncReports(null, steam), xbox);
    expect(merged.needsReview.map((c) => c.gameId)).toEqual(['halo-2', 'mass-effect']);
    expect(merged.autoMatched.map((c) => c.gameId)).toEqual(['a', 'halo-3']);
    expect(merged.sources).toEqual(['steam', 'xbox']);
    expect(merged.totalImported).toBe(5);
    expect(merged.unmatched).toEqual(['x', 'y']);
  });
});
