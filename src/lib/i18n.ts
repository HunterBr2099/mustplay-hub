export type Language = 'pt-BR' | 'en';

export interface Translations {
  betaPill: string;
  heroSub: (date: string) => string;
  syncBacklog: string;
  randomPick: string;
  markdown: string;
  feedback: string;
  showingNow: string;
  completedGames: string;
  playingNow: string;
  remainingHours: string;
  rankCombined: string;
  rankCombinedDesc: string;
  rankCritics: string;
  rankCriticsDesc: string;
  rankUsers: string;
  rankUsersDesc: string;
  searchPlaceholder: string;
  allGenres: string;
  allPlatforms: string;
  anyDuration: string;
  upTo10h: string;
  upTo20h: string;
  upTo40h: string;
  upTo70h: string;
  anyStatus: string;
  unplayed: string;
  playing: string;
  completed: string;
  hidden: string;
  hideCompleted: string;
  hideHidden: string;
  onlyRecomp: string;
  mergeVersions: string;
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
  openHltb: string;
  otherVersions: (count: number, kinds: string) => string;
  expandBeyondTop100: (extraCount: number) => string;
  loadingMore: string;
  noGamesFound: string;
  scoreAverage: string;
  scoreCritics: string;
  scoreUsers: string;
  markedVia: (src: string) => string;
  noData: string;
}

const PT_BR: Translations = {
  betaPill: 'Beta Pública',
  heroSub: (date) =>
    `Catálogo Metacritic (Críticos, Usuários e Média) com HowLongToBeat, Recomps/Decomps e sincronização de backlog. Atualizado em ${date}.`,
  syncBacklog: 'Sincronizar Backlog',
  randomPick: 'Sortear jogo',
  markdown: 'Markdown',
  feedback: 'Feedback',
  showingNow: 'Exibindo agora',
  completedGames: 'Jogos zerados',
  playingNow: 'Jogando agora',
  remainingHours: 'Horas restantes (HLTB Main)',
  rankCombined: 'Os 2 juntos (Média)',
  rankCombinedDesc: 'Críticos + Usuários (peso igual)',
  rankCritics: 'Só Críticos (Metascore)',
  rankCriticsDesc: 'Ordenado pela nota da imprensa',
  rankUsers: 'Só Usuários (User Score)',
  rankUsersDesc: 'Ordenado pela nota dos jogadores',
  searchPlaceholder: 'Buscar jogo, gênero, plataforma, emulador (ex.: PCSX2, Dolphin) ou recomp...',
  allGenres: 'Todos os gêneros',
  allPlatforms: 'Todas as plataformas',
  anyDuration: 'Qualquer duração',
  upTo10h: 'Curtíssimo (até 10 h)',
  upTo20h: 'Curto (até 20 h)',
  upTo40h: 'Médio (até 40 h)',
  upTo70h: 'Longo (até 70 h)',
  anyStatus: 'Qualquer status',
  unplayed: 'Não jogados',
  playing: 'Jogando agora',
  completed: 'Já zerados',
  hidden: 'Ocultos',
  hideCompleted: 'Ocultar já zerados',
  hideHidden: 'Ocultar ignorados',
  onlyRecomp: 'Só com Recomp/Decomp (PC)',
  mergeVersions: 'Não separar por plataforma, remake ou remaster',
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
  openHltb: 'Abrir no HowLongToBeat',
  otherVersions: (count, kinds) => `Outras versões (${count}): ${kinds}`,
  expandBeyondTop100: (extraCount) => `Expandir além do Top 100 (ver mais ${extraCount} jogos elegíveis)`,
  loadingMore: 'Carregando mais jogos...',
  noGamesFound: 'Nenhum jogo encontrado com os filtros atuais.',
  scoreAverage: 'Média',
  scoreCritics: 'Críticos',
  scoreUsers: 'Usuários',
  markedVia: (src) => `Marcado via ${src}`,
  noData: 'sem dado',
};

const EN: Translations = {
  betaPill: 'Public Beta',
  heroSub: (date) =>
    `Metacritic catalog (Critics, Users & Average) with HowLongToBeat, PC Recomps/Decomps, and backlog sync. Updated on ${date}.`,
  syncBacklog: 'Sync Backlog',
  randomPick: 'Random Pick',
  markdown: 'Markdown',
  feedback: 'Feedback',
  showingNow: 'Showing now',
  completedGames: 'Completed games',
  playingNow: 'Playing now',
  remainingHours: 'Remaining hours (HLTB Main)',
  rankCombined: 'Combined (Average)',
  rankCombinedDesc: 'Critics + Users (equal weight)',
  rankCritics: 'Critics Only (Metascore)',
  rankCriticsDesc: 'Sorted by press reviews',
  rankUsers: 'Users Only (User Score)',
  rankUsersDesc: 'Sorted by player reviews',
  searchPlaceholder: 'Search game, genre, platform, emulator (e.g. PCSX2, Dolphin) or recomp...',
  allGenres: 'All genres',
  allPlatforms: 'All platforms',
  anyDuration: 'Any length',
  upTo10h: 'Very short (up to 10 h)',
  upTo20h: 'Short (up to 20 h)',
  upTo40h: 'Medium (up to 40 h)',
  upTo70h: 'Long (up to 70 h)',
  anyStatus: 'Any status',
  unplayed: 'Unplayed',
  playing: 'Playing now',
  completed: 'Completed',
  hidden: 'Hidden',
  hideCompleted: 'Hide completed',
  hideHidden: 'Hide ignored',
  onlyRecomp: 'PC Recomp/Decomp only',
  mergeVersions: 'Merge platforms, remakes & remasters',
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
  openHltb: 'Open on HowLongToBeat',
  otherVersions: (count, kinds) => `Other versions (${count}): ${kinds}`,
  expandBeyondTop100: (extraCount) => `Expand beyond Top 100 (see ${extraCount} more eligible games)`,
  loadingMore: 'Loading more games...',
  noGamesFound: 'No games match the current filters.',
  scoreAverage: 'Average',
  scoreCritics: 'Critics',
  scoreUsers: 'Users',
  markedVia: (src) => `Synced via ${src}`,
  noData: 'no data',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'en' ? EN : PT_BR;
}
