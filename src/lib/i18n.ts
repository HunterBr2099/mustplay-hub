export type Language = 'pt-BR' | 'en';

export interface Translations {
  heroSub: (date: string) => string;
  syncBacklog: string;
  randomPick: string;
  feedback: string;
  rankCombinedDesc: string;
  rankCriticsDesc: string;
  rankUsersDesc: string;
  searchPlaceholder: string;
  allGenres: string;
  allPlatforms: string;
  anyDuration: string;
  anyStatus: string;
  unplayed: string;
  playing: string;
  completed: string;
  hidden: string;
  hideCompleted: string;
  hideHidden: string;
  onlyRecomp: string;
  showBeyondTop100: string;
  officialMustPlay: string;
  clearFilters: string;
  btnCompleted: string;
  btnMarkCompleted: string;
  btnPlaying: string;
  btnHidden: string;
  btnHide: string;
  platforms: string;
  synopsis: string;
  howToPlay: string;
  source: string;
  consultPage: string;
  communityProjects: string;
  recompLabel: string;
  emulatorLabel: string;
  whereToBuy: string;
  otherVersions: (count: number, kinds: string) => string;
  expandBeyondTop100: (extraCount: number) => string;
  loadingMore: string;
  noGamesFound: string;
  scoreAverage: string;
  scoreCritics: string;
  scoreUsers: string;
  markedVia: (src: string) => string;
  syncShort: string;
  navLabel: string;
  navRanking: string;
  navReleases: string;
  navTimelines: string;
  menuMore: string;
  menuStats: string;
  menuShareCard: string;
  menuMarkdown: string;
  menuLanguage: string;
  menuLight: string;
  menuDark: string;
  spotLabel: string;
  spotQuestion: string;
  spotContinue: string;
  spotStart: string;
  spotWeekend: string;
  spotTwoWeeks: string;
  spotHolidays: string;
  spotWhere: string;
  spotAnother: string;
  spotNote: (rank: number, year: number | null) => string;
  spotNotePlaying: (rank: number) => string;
  progressBeaten: (count: number) => string;
  progressHours: string;
  filtersLabel: string;
  filters: string;
  viewModeLabel: string;
  viewList: string;
  viewCovers: string;
  upToHours: (hours: number) => string;
  timeRangeLabel: string;
  onlyPtBr: string;
  timeLineHint: string;
  loadingSheet: string;
  sheetFailed: string;
  tryAgain: string;
  owned: string;
  ownedOnSteam: (hours: number | null) => string;
  onlyOwned: string;
}

const PT_BR: Translations = {
  heroSub: (date) =>
    `Catálogo Metacritic (Críticos, Usuários e Média) com HowLongToBeat, Recomps/Decomps e sincronização de backlog. Atualizado em ${date}.`,
  syncBacklog: 'Sincronizar Backlog',
  randomPick: 'Sortear jogo',
  feedback: 'Feedback',
  rankCombinedDesc: 'Críticos + Usuários (peso igual)',
  rankCriticsDesc: 'Ordenado pela nota da imprensa',
  rankUsersDesc: 'Ordenado pela nota dos jogadores',
  searchPlaceholder: 'Buscar jogo, gênero, plataforma, emulador (ex.: PCSX2, Dolphin) ou recomp...',
  allGenres: 'Todos os gêneros',
  allPlatforms: 'Todas as plataformas',
  anyDuration: 'Qualquer duração',
  anyStatus: 'Qualquer status',
  unplayed: 'Não jogados',
  playing: 'Jogando agora',
  completed: 'Já zerados',
  hidden: 'Ocultos',
  hideCompleted: 'Ocultar já zerados',
  hideHidden: 'Ocultar ignorados',
  onlyRecomp: 'Só com Recomp/Decomp (PC)',
  showBeyondTop100: 'Mostrar além do Top 100 (todos os 75+ verdes)',
  officialMustPlay: 'Selo oficial Must-Play (90+ e 15+ críticas)',
  clearFilters: 'Limpar filtros',
  btnCompleted: 'Zerado',
  btnMarkCompleted: 'Zerei',
  btnPlaying: 'Jogando',
  btnHidden: 'Oculto',
  btnHide: 'Ocultar',
  platforms: 'Plataformas',
  synopsis: 'Sinopse',
  howToPlay: 'Como jogar / emuladores',
  source: 'Fonte',
  consultPage: 'Consultar Metacritic',
  communityProjects: 'Projetos comunitários (PC)',
  recompLabel: 'Recomp / Decomp (PC):',
  emulatorLabel: 'Emulador desta edição:',
  whereToBuy: 'Onde comprar:',
  otherVersions: (count, kinds) => `Outras versões (${count}): ${kinds}`,
  expandBeyondTop100: (extraCount) => `Expandir além do Top 100 (ver mais ${extraCount} jogos elegíveis)`,
  loadingMore: 'Carregando mais jogos...',
  noGamesFound: 'Nenhum jogo encontrado com os filtros atuais.',
  scoreAverage: 'Média',
  scoreCritics: 'Críticos',
  scoreUsers: 'Usuários',
  markedVia: (src) => `Marcado via ${src}`,
  syncShort: 'Sincronizar',
  navLabel: 'Seções principais',
  navRanking: 'Ranking',
  navReleases: 'Lançamentos',
  navTimelines: 'Cronologia',
  menuMore: 'Mais',
  menuStats: 'Estatísticas',
  menuShareCard: 'Cartão para compartilhar',
  menuMarkdown: 'Copiar lista para o Discord',
  menuLanguage: 'Switch to English',
  menuLight: 'Tema claro',
  menuDark: 'Tema escuro',
  spotLabel: 'O que jogar agora',
  spotQuestion: 'Quanto tempo você tem?',
  spotContinue: 'Continuar jogando',
  spotStart: 'Comece por aqui',
  spotWeekend: 'Um fim de semana',
  spotTwoWeeks: 'Duas semanas',
  spotHolidays: 'As férias inteiras',
  spotWhere: 'Ver onde jogar',
  spotAnother: 'Sortear outro',
  spotNote: (rank, year) => `${rank}º do ranking${year ? `, lançado em ${year}` : ''}.`,
  spotNotePlaying: (rank) => `Você já começou este. É o ${rank}º do ranking.`,
  progressBeaten: (count) => (count === 1 ? 'zerado' : 'zerados'),
  progressHours: 'de história',
  filtersLabel: 'Filtros',
  filters: 'Filtros',
  viewModeLabel: 'Modo de visualização',
  viewList: 'Lista',
  viewCovers: 'Capas',
  upToHours: (hours) => `Até ${hours} horas`,
  timeRangeLabel: 'Tempo máximo para zerar',
  onlyPtBr: 'Só com PT-BR oficial',
  loadingSheet: 'Carregando a ficha...',
  sheetFailed: 'Não foi possível carregar a ficha.',
  tryAgain: 'Tentar de novo',
  owned: 'Já tenho',
  ownedOnSteam: (hours) => {
    if (hours === null) return 'Na sua Steam, em uma coletânea';
    return hours > 0 ? `Na sua Steam, ${Math.max(1, Math.round(hours))} h jogadas` : 'Na sua Steam, ainda não jogado';
  },
  onlyOwned: 'Só os que já tenho',
  timeLineHint: 'A barra embaixo de cada jogo é o tempo para zerar.',
};

const EN: Translations = {
  heroSub: (date) =>
    `Metacritic catalog (Critics, Users & Average) with HowLongToBeat, PC Recomps/Decomps, and backlog sync. Updated on ${date}.`,
  syncBacklog: 'Sync Backlog',
  randomPick: 'Random Pick',
  feedback: 'Feedback',
  rankCombinedDesc: 'Critics + Users (equal weight)',
  rankCriticsDesc: 'Sorted by press reviews',
  rankUsersDesc: 'Sorted by player reviews',
  searchPlaceholder: 'Search game, genre, platform, emulator (e.g. PCSX2, Dolphin) or recomp...',
  allGenres: 'All genres',
  allPlatforms: 'All platforms',
  anyDuration: 'Any length',
  anyStatus: 'Any status',
  unplayed: 'Unplayed',
  playing: 'Playing now',
  completed: 'Completed',
  hidden: 'Hidden',
  hideCompleted: 'Hide completed',
  hideHidden: 'Hide ignored',
  onlyRecomp: 'PC Recomp/Decomp only',
  showBeyondTop100: 'Show beyond Top 100 (all 75+ green)',
  officialMustPlay: 'Official Must-Play seal (90+ & 15+ reviews)',
  clearFilters: 'Clear filters',
  btnCompleted: 'Completed',
  btnMarkCompleted: 'Beat it',
  btnPlaying: 'Playing',
  btnHidden: 'Hidden',
  btnHide: 'Hide',
  platforms: 'Platforms',
  synopsis: 'Synopsis',
  howToPlay: 'How to play / emulators',
  source: 'Source',
  consultPage: 'View on Metacritic',
  communityProjects: 'Community PC projects',
  recompLabel: 'PC Recomp / Decomp:',
  emulatorLabel: 'Emulator for this edition:',
  whereToBuy: 'Where to buy:',
  otherVersions: (count, kinds) => `Other versions (${count}): ${kinds}`,
  expandBeyondTop100: (extraCount) => `Expand beyond Top 100 (see ${extraCount} more eligible games)`,
  loadingMore: 'Loading more games...',
  noGamesFound: 'No games match the current filters.',
  scoreAverage: 'Average',
  scoreCritics: 'Critics',
  scoreUsers: 'Users',
  markedVia: (src) => `Synced via ${src}`,
  syncShort: 'Sync',
  navLabel: 'Main sections',
  navRanking: 'Ranking',
  navReleases: 'Releases',
  navTimelines: 'Timelines',
  menuMore: 'More',
  menuStats: 'Stats',
  menuShareCard: 'Share card',
  menuMarkdown: 'Copy list for Discord',
  menuLanguage: 'Mudar para português',
  menuLight: 'Light theme',
  menuDark: 'Dark theme',
  spotLabel: 'What to play now',
  spotQuestion: 'How much time do you have?',
  spotContinue: 'Keep playing',
  spotStart: 'Start here',
  spotWeekend: 'One weekend',
  spotTwoWeeks: 'Two weeks',
  spotHolidays: 'The whole holidays',
  spotWhere: 'See where to play',
  spotAnother: 'Pick another',
  spotNote: (rank, year) => `#${rank} in the ranking${year ? `, released in ${year}` : ''}.`,
  spotNotePlaying: (rank) => `You already started this one. It is #${rank} in the ranking.`,
  progressBeaten: () => 'beaten',
  progressHours: 'of story',
  filtersLabel: 'Filters',
  filters: 'Filters',
  viewModeLabel: 'View mode',
  viewList: 'List',
  viewCovers: 'Covers',
  upToHours: (hours) => `Up to ${hours} hours`,
  timeRangeLabel: 'Maximum time to beat',
  onlyPtBr: 'PT-BR official only',
  loadingSheet: 'Loading details...',
  sheetFailed: 'Could not load the details.',
  tryAgain: 'Try again',
  owned: 'Owned',
  ownedOnSteam: (hours) => {
    if (hours === null) return 'In your Steam library, in a collection';
    return hours > 0 ? `In your Steam library, ${Math.max(1, Math.round(hours))} h played` : 'In your Steam library, not played yet';
  },
  onlyOwned: 'Only games I own',
  timeLineHint: 'The bar under each game is its time to beat.',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'en' ? EN : PT_BR;
}
