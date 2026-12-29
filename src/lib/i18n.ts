export type Language = 'pt-BR' | 'en' | 'ru';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['pt-BR', 'en', 'ru'];

export function normalizeLanguage(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  const low = raw.trim().toLowerCase();
  if (low === 'pt' || low === 'pt-br' || low.startsWith('pt-')) return 'pt-BR';
  if (low === 'en' || low.startsWith('en-')) return 'en';
  if (low === 'ru' || low.startsWith('ru-')) return 'ru';
  return null;
}

export function detectInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'pt-BR';
  const urlLang = normalizeLanguage(new URLSearchParams(window.location.search).get('lang'));
  if (urlLang) return urlLang;
  try {
    const saved = normalizeLanguage(localStorage.getItem('mustplay_lang'));
    if (saved) return saved;
  } catch {
    // Ignore storage access errors
  }
  const navLang = normalizeLanguage(navigator.language);
  return navLang ?? 'pt-BR';
}

const ruPluralRules =
  typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function'
    ? new Intl.PluralRules('ru')
    : null;

/** Regras eslavas de plural (1 / 2–4 / 5+ e 11–14). */
export function pluralRu(count: number, one: string, few: string, many: string): string {
  const n = Math.abs(Math.trunc(count));
  if (ruPluralRules) {
    const rule = ruPluralRules.select(n);
    if (rule === 'one') return one;
    if (rule === 'few') return few;
    return many;
  }
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function pickLocalized(
  lang: Language,
  pt: string | undefined,
  en?: string | undefined,
  ru?: string | undefined,
): string {
  if (lang === 'ru') return ru || en || pt || '';
  if (lang === 'en') return en || pt || '';
  return pt || en || '';
}

export function formatScore(value: number, lang: Language): string {
  return value.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatHoursCompact(hours: number, lang: Language): string {
  const rounded = Math.max(1, Math.round(hours));
  if (lang === 'ru') return `${rounded}\u00A0ч`;
  if (lang === 'pt-BR') return `${rounded}\u00A0h`;
  return `${rounded}h`;
}

export function formatReleaseLabel(label: string, releaseDate: string | null, lang: Language): string {
  const trimmed = label.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? trimmed
    : !trimmed && releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate.trim())
      ? releaseDate.trim()
      : null;
  if (iso) {
    const parsed = new Date(`${iso}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(
        lang === 'en' ? 'en-US' : lang,
        lang === 'en' ? { dateStyle: 'medium' } : undefined,
      );
    }
  }
  if (lang === 'ru') {
    if (/em breve \(tba\)|coming soon \(tba\)/i.test(trimmed)) return 'Скоро (TBA)';
    if (/^tba$/i.test(trimmed)) return 'Дата не объявлена';
  }
  return label;
}

export function translateApiError(rawError: string | undefined, lang: Language): string {
  if (!rawError) {
    if (lang === 'en') return 'Failed to query the integration.';
    if (lang === 'ru') return 'Не удалось обратиться к сервису интеграции.';
    return 'Falha ao consultar a integração.';
  }
  if (lang === 'pt-BR') return rawError;

  const patterns: Array<[RegExp, string, string]> = [
    [
      /biblioteca da steam está privada/i,
      'Your Steam library is private. Under Profile › Edit Profile › Privacy Settings, set "Game details" to Public and try again.',
      'Ваша библиотека Steam скрыта. В разделе «Профиль › Редактировать профиль › Приватность» откройте «Доступ к игровой информации» и повторите попытку.',
    ],
    [
      /perfil steam não encontrado/i,
      'Steam profile not found. Check that the username or URL is correct.',
      'Профиль Steam не найден. Проверьте правильность имени или ссылки.',
    ],
    [
      /steam_api_key não configurada/i,
      'STEAM_API_KEY is not configured on the server.',
      'Ключ STEAM_API_KEY не настроен на сервере.',
    ],
    [
      /ra_api_key não configurada/i,
      'RA_API_KEY is not configured on the server.',
      'Ключ RA_API_KEY не настроен на сервере.',
    ],
    [
      /openxbl_api_key não configurada/i,
      'OPENXBL_API_KEY is not configured on the server. Sync Xbox games via Your Gamer Profile (YGP) instead.',
      'Ключ OPENXBL_API_KEY не настроен на сервере. Вы можете синхронизировать игры Xbox через Your Gamer Profile (YGP).',
    ],
    [
      /limite temporário da api gratuita do xbox/i,
      'Temporary OpenXBL free-tier rate limit reached. Wait a few minutes or sync via YGP / Exophase.',
      'Достигнут временный лимит бесплатного API Xbox (OpenXBL). Подождите несколько минут или используйте YGP / Exophase.',
    ],
    [
      /gamertag não encontrada/i,
      'Xbox gamertag not found or profile is private.',
      'Тег игрока Xbox не найден или профиль скрыт.',
    ],
    [
      /não encontrado em recompachievements/i,
      'Profile not found on recompachievements.org.',
      'Профиль не найден на recompachievements.org.',
    ],
    [
      /não foi possível ler o perfil do your gamer profile/i,
      'Could not read the Your Gamer Profile page right now. Make sure the profile is public and try again.',
      'Не удалось прочитать профиль Your Gamer Profile. Убедитесь, что он открыт, и попробуйте снова.',
    ],
    [
      /envio direto está indisponível/i,
      'Direct submission is currently unavailable. Please open an issue at https://github.com/HunterBr2099/mustplay-hub/issues.',
      'Прямая отправка сейчас недоступна. Пожалуйста, создайте обращение на https://github.com/HunterBr2099/mustplay-hub/issues.',
    ],
    [
      /muitas requisições seguidas/i,
      'Too many requests in a row. Please wait a moment and try again.',
      'Слишком много запросов подряд. Подождите немного и повторите попытку.',
    ],
  ];

  for (const [regex, enMsg, ruMsg] of patterns) {
    if (regex.test(rawError)) return lang === 'ru' ? ruMsg : enMsg;
  }
  return rawError;
}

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
  spotTagline: string;
  spotHoursUnit: string;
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
  // Novos tokens globais (PT-BR / EN / RU)
  langSelectLabel: string;
  close: string;
  cancel: string;
  copyLink: string;
  linkCopied: string;
  linkCopyFailed: string;
  backToTop: string;
  topShort: string;
  loadingCatalog: string;
  catalogLoadError: string;
  loadingReleases: string;
  releasesLoadError: string;
  loadingTimelines: string;
  timelinesLoadError: string;
  gameGridLabel: string;
  fullGameSheet: string;
  detailsLabel: string;
  expandLabel: string;
  noCover: string;
  noCoverAvailable: string;
  noData: string;
  openOnHltb: string;
  watchTrailer: string;
  searchTrailerYt: string;
  watchTrailerYt: string;
  playerLoadFailPrefix: string;
  openSourceLink: string;
  ptBrDubbed: string;
  ptBrSubtitled: string;
  myRating: string;
  personalRatingAria: string;
  personalNotePlaceholder: string;
  otherOfficialPorts: string;
  sourceShort: string;
  recompCountLabel: (count: number) => string;
  catalogReleasedYear: (year: number) => string;
  viewDetailsAria: (title: string) => string;
  sourceLabels: Record<string, string>;
  editionKinds: {
    remake: string;
    remaster: string;
    port: string;
    expanded: string;
    edition: string;
  };
  hltbLabels: readonly [string, string, string, string];
  decadeLabels: {
    aria: string;
    all: string;
    d1990s: string;
    d2000s: string;
    d2010s: string;
    d2020s: string;
  };
  sortLabels: {
    aria: string;
    score: string;
    mostReviewed: string;
    shortest: string;
    newest: string;
    oldest: string;
  };
  statusCompletedOrHidden: string;
  progressRestored: string;
  markdownCopied: (count: number) => string;
  markdownTitle: (modeLabel: string, count: number) => string;
  markdownNoMeta: string;
  markdownNoUser: string;
  statusUpdated: (label: string) => string;
  statusUnplayedLabel: string;
  backlogSummaryGames: (count: number) => string;
  backlogSummaryHours: (formattedHours: string) => string;
  backlogTop100Notice: string;
  backlogShowAllGames: (total: number) => string;
  backlogHidingBeaten: (count: number) => string;
  backlogShowBeaten: string;
  notFoundTitle: string;
  notFoundDesc: (path: string) => string;
  notFoundBack: string;
  meta: {
    rankingTitle: string;
    rankingDesc: string;
    releasesTitle: string;
    releasesDesc: string;
    timelinesTitle: string;
    timelinesDesc: string;
    notFoundTitle: string;
  };
  footer: {
    openSourceBy: string;
    contributor: string;
    formula: string;
    formulaExpr: string;
    independent: string;
    noRoms: string;
    rightsPrefix: string;
    rightsBtn: string;
    rightsOr: string;
    rightsIssues: string;
  };
  sync: {
    title: string;
    tabs: { connections: string; ygp: string; recomp: string; backup: string };
    intro: string;
    syncAll: (count: number) => string;
    syncingAll: string;
    fillAtLeastOne: string;
    openSite: string;
    openMyProfile: string;
    openXboxProfile: string;
    syncNow: string;
    syncing: string;
    syncBtn: string;
    reading: string;
    searching: string;
    ygpExtReadyBadge: string;
    ygpRecommendedBadge: string;
    ygpSub: string;
    ygpExtHintBefore: string;
    ygpExtHintLink: string;
    ygpExtHintAfter: string;
    exophaseExtReadyBadge: (ver: string) => string;
    exophaseReqExtBadge: (ver: string) => string;
    exophaseSub: string;
    exophaseNeedExtError: (ver: string) => string;
    exophaseReadError: string;
    steamReadyBadge: string;
    steamKeyBadge: string;
    steamSub: string;
    steamGetKey: string;
    raReadyBadge: string;
    raKeyBadge: string;
    raSub: string;
    raGetKey: string;
    recompAutoBadge: string;
    recompSub: string;
    xboxReadyBadge: string;
    xboxYgpBadge: string;
    xboxSubReady: string;
    xboxSubYgp: string;
    otherStoresTitle: string;
    ygpTabIntro: string;
    ygpAutoSyncBtn: string;
    ygpReadingProfile: string;
    ygpExtDetected: string;
    ygpInstallTitle: string;
    ygpDownloadExt: string;
    ygpStep1: string;
    ygpStep2: string;
    ygpStep3Before: string;
    ygpStep3After: string;
    bookmarkletSummary: string;
    bookmarkletDragLabel: string;
    bookmarkletDragHint: string;
    bookmarkletCopyCode: string;
    bookmarkletCodeCopied: string;
    bookmarkletMobileHint: string;
    recompTabIntro: string;
    recompSyncProfile: string;
    backupTabIntro: string;
    backupPasteBtn: string;
    backupDownload: string;
    backupRestore: string;
    backupEmptyError: string;
    backupProcessed: (count: number) => string;
    backupInvalidFile: string;
    backupRestoredOk: string;
    resultsHeader: string;
    resultsOk: (count: number) => string;
    resultsError: (count: number) => string;
    resultOwned: (count: number) => string;
    resultImported: (count: number) => string;
    resultEmptyOwned: string;
    resultEmptyBeaten: string;
    networkError: string;
    serverConnError: string;
    extTimeoutYgp: string;
    extTimeoutExophase: string;
    ygpReadError: string;
    placeholders: {
      ygp: string;
      exophase: string;
      steam: string;
      ra: string;
      recomp: string;
      xbox: string;
      paste: string;
    };
    ariaLabels: {
      ygp: string;
      exophase: string;
      steam: string;
      ra: string;
      recomp: string;
      xbox: string;
      paste: string;
    };
    review: {
      title: (sources: string) => string;
      received: (total: number, matched: number) => string;
      ownedNote: (count: number) => string;
      demotedNote: (count: number) => string;
      askTitle: (count: number) => string;
      confirmAll: string;
      playedVsMain: (played: number, main: number) => string;
      confidence: (pct: number) => string;
      confirm: string;
      ignore: string;
      done: string;
      toastSteamOwned: (count: number) => string;
      toastMatched: (src: string, count: number) => string;
    };
  };
  roulette: {
    title: string;
    modeGroupAria: string;
    scopeAria: string;
    scopeAll: string;
    scope100: string;
    scope50: string;
    emptyPool: string;
    drawingFrom: (count: number, modeLabel: string) => string;
    spinning: string;
    pickedBadge: (rank: number, modeLabel: string) => string;
    mainStoryLabel: (hours: number) => string;
    whereToPlay: string;
    spinAgain: string;
    spinningBtn: string;
    viewSheet: string;
    modeCombined: string;
    modeCritics: string;
    modeUsers: string;
  };
  feedbackModal: {
    title: string;
    introBefore: string;
    introLink: string;
    subject: string;
    message: string;
    messagePlaceholder: string;
    contact: string;
    contactPlaceholder: string;
    send: string;
    sending: string;
    tooShort: string;
    sendError: string;
    connError: string;
    sentOk: string;
    categories: readonly string[];
  };
  stats: {
    dialogAria: string;
    title: string;
    beatenCatalog: string;
    ofTotal: (total: number) => string;
    hoursCompleted: string;
    avgRating: string;
    ratedGames: (count: number) => string;
    byDecade: string;
    d1990s: string;
    topGenres: string;
    emptyGenres: string;
    bySource: string;
    topRated: string;
    importedList: string;
  };
  releases: {
    sectionAria: string;
    title: string;
    intro: string;
    tabAll: (n: number) => string;
    tabUpcoming: (n: number) => string;
    tabRecent: (n: number) => string;
    tabWatchlist: (n: number) => string;
    sectionReleasedTitle: (year: number) => string;
    sectionReleasedSub: string;
    sectionUpcomingTitle: string;
    sectionUpcomingSub: string;
    badgeReleasedYear: (year: number) => string;
    badgeReleasedToday: (year: number) => string;
    badgeReleased: string;
    badgeUpcomingLabel: (label: string) => string;
    statusReleasedNote: (year: number | null) => string;
    statusUpcomingNote: (label: string) => string;
    hideBeaten: string;
    searchPlaceholder: string;
    searchAria: string;
    platformAria: string;
    emptyWatchlist: string;
    browseAll: (n: number) => string;
    emptyFilter: string;
    watch: string;
    watching: string;
    inWatchlist: string;
    addToWatchlist: string;
    markBeatenTitle: string;
    releasePrefix: (formatted: string) => string;
    countdownInDays: (days: number) => string;
    countdownToday: string;
    countdownAgo: (days: number) => string;
    comingSoon: string;
    studioLabel: string;
    genreLabel: string;
    trailerLabel: string;
  };
  timelines: {
    sectionAria: string;
    title: string;
    intro: string;
    franchisesCount: (n: number) => string;
    entriesCount: (n: number) => string;
    canonicalEntries: (n: number) => string;
    completedCount: (done: number, total: number) => string;
    searchFranchisePlaceholder: string;
    searchFranchiseAria: string;
    sortAria: string;
    sortAlpha: string;
    sortEntries: string;
    sortProgress: string;
    emptyFranchise: string;
    allFranchises: string;
    switchFranchiseAria: string;
    yourProgress: string;
    progressHint: string;
    tabAll: (n: number) => string;
    tabGames: (n: number) => string;
    tabScreen: (n: number) => string;
    tabReading: (n: number) => string;
    hideCompleted: string;
    filterEntriesPlaceholder: string;
    filterEntriesAria: string;
    emptyEntries: string;
    markDone: string;
    markedDone: string;
    syncedRemove: string;
    markDoneTitle: string;
    unmarkDoneTitle: string;
    statusLabel: string;
    officialPlatforms: string;
    emulatorsPcPorts: string;
    noteLabel: string;
    emulatorsShort: string;
    referenceShort: string;
    recompRaShort: string;
    rankedBadge: (rank: number) => string;
    storeGames: string;
    storeScreen: string;
    storeReading: string;
    storeOther: string;
    mediaLabels: Record<string, string>;
  };
  shareCard: {
    title: string;
    nameLabel: string;
    namePlaceholder: string;
    previewAlt: string;
    copyImage: string;
    imageCopied: string;
    downloadPng: string;
  };
}

const PT_BR: Translations = {
  heroSub: (date) =>
    `Catálogo Metacritic (Críticos, Usuários e Média) com HowLongToBeat, Recomps/Decomps e sincronização de backlog. Atualizado em ${date}.`,
  syncBacklog: 'Sincronizar backlog',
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
  showBeyondTop100: 'Mostrar além do Top 100 (todos os jogos 75+)',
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
  menuLanguage: 'Idioma',
  menuLight: 'Tema claro',
  menuDark: 'Tema escuro',
  spotLabel: 'O que jogar agora',
  spotQuestion: 'Quanto tempo você tem?',
  spotTagline: 'Os melhores jogos do Metacritic, pelo tempo que você tem.',
  spotHoursUnit: 'de história (HLTB)',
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
  viewCovers: 'Grade',
  upToHours: (hours) => `Até ${hours} horas`,
  timeRangeLabel: 'Tempo máximo para zerar',
  onlyPtBr: 'Só com PT-BR oficial',
  timeLineHint: 'A barra embaixo de cada jogo é o tempo para zerar.',
  loadingSheet: 'Carregando a ficha...',
  sheetFailed: 'Não foi possível carregar a ficha.',
  tryAgain: 'Tentar de novo',
  owned: 'Já tenho',
  ownedOnSteam: (hours) => {
    if (hours === null) return 'Na sua Steam, em uma coletânea';
    return hours > 0 ? `Na sua Steam, ${Math.max(1, Math.round(hours))} h jogadas` : 'Na sua Steam, ainda não jogado';
  },
  onlyOwned: 'Só os que já tenho',
  langSelectLabel: 'Selecionar idioma',
  close: 'Fechar',
  cancel: 'Cancelar',
  copyLink: 'Copiar link',
  linkCopied: 'Link copiado!',
  linkCopyFailed: 'Não foi possível copiar o link.',
  backToTop: 'Voltar ao topo',
  topShort: 'Topo',
  loadingCatalog: 'Carregando catálogo Must-Play...',
  catalogLoadError: 'Não foi possível carregar o catálogo de jogos.',
  loadingReleases: 'Carregando radar de grandes lançamentos...',
  releasesLoadError: 'Não foi possível carregar os lançamentos.',
  loadingTimelines: 'Carregando linhas do tempo cronológicas...',
  timelinesLoadError: 'Não foi possível carregar as linhas do tempo.',
  gameGridLabel: 'Grade de jogos',
  fullGameSheet: 'Ficha completa do jogo',
  detailsLabel: 'Detalhes',
  expandLabel: 'Expandir',
  noCover: 'Sem capa',
  noCoverAvailable: 'Sem capa disponível',
  noData: 'Sem dados',
  openOnHltb: 'Abrir no HowLongToBeat',
  watchTrailer: 'Assistir ao trailer',
  searchTrailerYt: 'Buscar trailer oficial no YouTube',
  watchTrailerYt: 'Assistir trailer oficial (YouTube)',
  playerLoadFailPrefix: 'Se o player não carregar, ',
  openSourceLink: 'abra direto na fonte',
  ptBrDubbed: 'PT-BR Dublado',
  ptBrSubtitled: 'PT-BR Legendas',
  myRating: 'Minha nota:',
  personalRatingAria: 'Nota pessoal de 1 a 10',
  personalNotePlaceholder: 'Comentário rápido pessoal (salvo neste navegador)...',
  otherOfficialPorts: 'Outros ports oficiais',
  sourceShort: 'Ficha',
  recompCountLabel: (count) => `${count} Recomp/Decomp PC`,
  catalogReleasedYear: (year) => `Lançado em ${year}`,
  viewDetailsAria: (title) => `${title} — Ver detalhes`,
  sourceLabels: {
    manual: 'Manual',
    ygp: 'YGP',
    exophase: 'Exophase',
    recompachievements: 'RecompLauncher',
    steam: 'Steam',
    retroachievements: 'RetroAchievements',
    psn: 'PlayStation',
    xbox: 'Xbox',
    text: 'Lista importada',
  },
  editionKinds: {
    remake: 'Remake',
    remaster: 'Remaster',
    port: 'Port',
    expanded: 'Edição expandida',
    edition: 'Edição',
  },
  hltbLabels: ['História principal', 'História + extras', '100% (Complecionista)', 'Média geral'],
  decadeLabels: {
    aria: 'Década',
    all: 'Todas as décadas',
    d1990s: 'Anos 90 e antes',
    d2000s: 'Anos 2000 (2000–2009)',
    d2010s: 'Anos 2010 (2010–2019)',
    d2020s: 'Anos 2020 (2020+)',
  },
  sortLabels: {
    aria: 'Ordenação',
    score: 'Ordem: Maior nota',
    mostReviewed: 'Ordem: Mais avaliados',
    shortest: 'Ordem: Mais curto (HLTB)',
    newest: 'Ordem: Mais novo',
    oldest: 'Ordem: Cronológica (antigos)',
  },
  statusCompletedOrHidden: 'Só zerados e ignorados',
  progressRestored: 'Progresso restaurado com sucesso!',
  markdownCopied: (count) => `Top ${count} copiado em Markdown para o Discord!`,
  markdownTitle: (modeLabel, count) => `### Must-Play Hub (${modeLabel}) — ${count} ${count === 1 ? 'jogo' : 'jogos'}`,
  markdownNoMeta: 's/ Metascore',
  markdownNoUser: 's/ User Score',
  statusUpdated: (label) => `Status atualizado para "${label}"!`,
  statusUnplayedLabel: 'Não jogado',
  backlogSummaryGames: (count) => `${count} ${count === 1 ? 'jogo neste recorte' : 'jogos neste recorte'}`,
  backlogSummaryHours: (h) => `~${h} restantes (HLTB)`,
  backlogTop100Notice: 'Filtrando apenas no Top 100.',
  backlogShowAllGames: (total) => `Buscar em todos os ${total} jogos`,
  backlogHidingBeaten: (count) => `Ocultando ${count} ${count === 1 ? 'zerado' : 'zerados'}`,
  backlogShowBeaten: 'Mostrar todos',
  notFoundTitle: 'Página não encontrada',
  notFoundDesc: (path) => `A rota "${path}" não existe neste catálogo.`,
  notFoundBack: 'Voltar para o Ranking',
  meta: {
    rankingTitle: 'Must-Play Hub | Ranking Metacritic Críticos e Usuários',
    rankingDesc:
      'Ranking público de jogos Must-Play do Metacritic (Críticos, Usuários e Média) com HowLongToBeat, Recomps/Decomps de PC, roleta de sorteio e sincronização de backlog.',
    releasesTitle: 'Grandes Lançamentos | Must-Play Hub',
    releasesDesc:
      'Radar de jogos mais aguardados (Steam Wishlist e exclusivos de console) e destaques recém-lançados com Metacritic.',
    timelinesTitle: 'Ordem Cronológica das Franquias | Must-Play Hub',
    timelinesDesc:
      'Linha do tempo canônica de grandes franquias de jogos reunindo games, DLCs, filmes, séries, animes, livros, HQs e mangás.',
    notFoundTitle: '404 — Página não encontrada | Must-Play Hub',
  },
  footer: {
    openSourceBy: 'Projeto open-source criado por',
    contributor: 'Contribuidores:',
    formula: 'Fórmula da média combinada:',
    formulaExpr: '(Críticos + Usuários × 10) / 2',
    independent:
      'Projeto independente e sem fins lucrativos. Não possui afiliação nem endosso de Metacritic, HowLongToBeat, Valve Corporation (Steam), Sony, Microsoft (Xbox), Nintendo, RetroAchievements, Your Gamer Profile ou RecompAchievements. Integração Steam via Steam Web API.',
    noRoms:
      'Este site não hospeda nem distribui ROMs, ISOs, BIOS ou arquivos protegidos por direitos autorais; os links são apenas informativos para lojas oficiais, emuladores e projetos open-source. Seu backlog e perfis salvos ficam armazenados localmente no navegador (localStorage). A extensão opcional lê apenas seu perfil público direto no navegador, sem enviar seus dados para servidores externos.',
    rightsPrefix:
      'Titulares de direitos autorais ou responsáveis por plataformas podem solicitar remoção imediata de qualquer conteúdo ou link pelo canal de',
    rightsBtn: 'Feedback / Contato',
    rightsOr: 'ou diretamente via',
    rightsIssues: 'GitHub Issues',
  },
  sync: {
    title: 'Conexões e sincronização de backlog',
    tabs: {
      connections: 'Plataformas de jogos',
      ygp: 'Your Gamer Profile (YGP)',
      recomp: 'RecompLauncher',
      backup: 'Colar lista ou backup',
    },
    intro:
      'Seus perfis e jogos marcados ficam salvos automaticamente neste navegador para você não precisar preencher toda hora.',
    syncAll: (count) => `Sincronizar todas (${count})`,
    syncingAll: 'Sincronizando tudo...',
    fillAtLeastOne: 'Preencha pelo menos um perfil abaixo para sincronizar.',
    openSite: 'Abrir site',
    openMyProfile: 'Abrir meu perfil',
    openXboxProfile: 'Abrir perfil Xbox',
    syncNow: 'Sincronizar agora',
    syncing: 'Sincronizando...',
    syncBtn: 'Sincronizar',
    reading: 'Lendo...',
    searching: 'Buscando...',
    ygpExtReadyBadge: 'Extensão ativa · automático',
    ygpRecommendedBadge: 'Recomendado · todas as plataformas',
    ygpSub:
      'Lê toda a aba Finished do seu perfil público (PlayStation, Xbox, Steam, Switch, GOG, Epic, Battle.net, Ubisoft, EA e RPCS3).',
    ygpExtHintBefore: 'Para leitura automática sem bloqueio do Cloudflare no YGP, ative a extensão ou o bookmarklet na aba',
    ygpExtHintLink: 'Your Gamer Profile (YGP)',
    ygpExtHintAfter: '.',
    exophaseExtReadyBadge: (ver) => `Extensão v${ver} · automático`,
    exophaseReqExtBadge: (ver) => `Requer extensão v${ver}`,
    exophaseSub:
      'Lê seus jogos concluídos (35%+ ou platinados) no perfil público do Exophase (PSN, Xbox, Steam, RetroAchievements, Nintendo, GOG, Epic, Ubisoft e EA).',
    exophaseNeedExtError: (ver) =>
      `Instale ou atualize a extensão do navegador (v${ver}) na aba YGP para sincronizar o Exophase sem bloqueio do Cloudflare.`,
    exophaseReadError: 'Não foi possível ler o perfil do Exophase pela extensão.',
    steamReadyBadge: 'API pronta',
    steamKeyBadge: 'Requer STEAM_API_KEY (grátis)',
    steamSub:
      'API oficial (perfil público). Mostra no ranking os jogos que você já tem e pergunta quais dos mais jogados você zerou.',
    steamGetKey: 'Gerar chave grátis',
    raReadyBadge: 'API pronta',
    raKeyBadge: 'Requer RA_API_KEY (grátis)',
    raSub: 'API oficial. Informe seu usuário ou link do perfil para puxar jogos clássicos com selo Beaten ou Mastered.',
    raGetKey: 'Pegar chave grátis',
    recompAutoBadge: 'Automático · sem chave',
    recompSub:
      'Informe o link do seu perfil em recompachievements.org ou recomplauncher.com (ou só o usuário) para puxar jogos Beaten e Mastered.',
    xboxReadyBadge: 'API pronta',
    xboxYgpBadge: 'Já incluído via YGP (ou chave OpenXBL)',
    xboxSubReady: 'Informe sua Gamertag do Xbox (perfil público) para puxar jogos com progresso em conquistas.',
    xboxSubYgp:
      'Informe sua Gamertag do Xbox (perfil público). Sem chave OpenXBL, seus jogos de Xbox já entram automaticamente pelo YGP.',
    otherStoresTitle: 'Outras lojas (sincronizadas automaticamente via YGP)',
    ygpTabIntro: 'Informe seu usuário ou o link do perfil público no Your Gamer Profile e clique em sincronizar.',
    ygpAutoSyncBtn: 'Sincronizar automaticamente',
    ygpReadingProfile: 'Lendo perfil...',
    ygpExtDetected:
      'Extensão Must-Play Hub Sync detectada! Clique em Sincronizar automaticamente acima para ler todos os seus jogos zerados do YGP sem sair desta tela.',
    ygpInstallTitle: 'Ativar a extensão Must-Play Hub Sync (1 única vez, ~15 s):',
    ygpDownloadExt: 'Baixar extensão (.zip)',
    ygpStep1: 'Baixe o arquivo mustplay-hub-extension.zip acima e extraia em uma pasta.',
    ygpStep2:
      'Abra chrome://extensions (ou brave://extensions / edge://extensions), ative o Modo do desenvolvedor, clique em Carregar sem compactação e selecione a pasta extraída.',
    ygpStep3Before:
      'Recarregue esta página: o aviso ficará verde e o botão Sincronizar automaticamente vai ler todo o seu',
    ygpStep3After: 'em 1 clique.',
    bookmarkletSummary: 'Alternativa sem instalar extensão (Bookmarklet de 1 clique)',
    bookmarkletDragLabel: 'Sincronizar Must-Play',
    bookmarkletDragHint: 'Arraste o botão ao lado para a barra de favoritos e clique nele quando estiver na aba Finished do YGP.',
    bookmarkletCopyCode: 'Copiar código do bookmarklet',
    bookmarkletCodeCopied: 'Código copiado! Crie um favorito e cole no campo de URL.',
    bookmarkletMobileHint: 'No celular, recomendamos usar a aba Colar lista ou backup.',
    recompTabIntro: 'Integra seus jogos com selo Beaten ou Mastered do RecompLauncher / RecompAchievements.',
    recompSyncProfile: 'Sincronizar perfil',
    backupTabIntro:
      'Cole uma lista de jogos que você já zerou (um por linha ou separados por vírgula) para cruzar automaticamente com o catálogo:',
    backupPasteBtn: 'Marcar lista como zerada',
    backupDownload: 'Baixar backup JSON',
    backupRestore: 'Restaurar JSON',
    backupEmptyError: 'Cole pelo menos um nome de jogo (um por linha).',
    backupProcessed: (count) => `${count} ${count === 1 ? 'linha processada e cruzada' : 'linhas processadas e cruzadas'} com o catálogo.`,
    backupInvalidFile: 'Arquivo de backup inválido.',
    backupRestoredOk: 'Backup restaurado com sucesso!',
    resultsHeader: 'Resultado da sincronização',
    resultsOk: (count) => `${count} OK`,
    resultsError: (count) => `${count} com erro`,
    resultOwned: (count) => `${count} do ranking na sua biblioteca`,
    resultImported: (count) => `${count} ${count === 1 ? 'jogo importado' : 'jogos importados'}`,
    resultEmptyOwned: 'Conectado, mas nenhum jogo do ranking na sua biblioteca',
    resultEmptyBeaten: 'Conectado, mas nenhum jogo zerado encontrado',
    networkError: 'Erro de rede',
    serverConnError: 'Erro de conexão com o servidor de sincronização. Tente novamente.',
    extTimeoutYgp: 'Tempo esgotado ao aguardar resposta da extensão.',
    extTimeoutExophase: 'Tempo esgotado ao aguardar resposta da extensão para o Exophase.',
    ygpReadError: 'Não foi possível ler o perfil do YGP pela extensão.',
    placeholders: {
      ygp: 'Usuário ou https://yourgamerprofile.com/seu_perfil',
      exophase: 'https://www.exophase.com/user/seu_perfil/',
      steam: 'SteamID64, usuário ou steamcommunity.com/id/seu_perfil',
      ra: 'Usuário ou retroachievements.org/user/seu_perfil',
      recomp: 'Usuário ou recompachievements.org/account/seu_perfil',
      xbox: 'Ex.: HunterBr#1991',
      paste: 'Ex.:\nThe Legend of Zelda: Ocarina of Time\nElden Ring\nChrono Trigger',
    },
    ariaLabels: {
      ygp: 'Usuário ou link do Your Gamer Profile',
      exophase: 'Link do perfil no Exophase',
      steam: 'SteamID64, usuário ou link do perfil Steam',
      ra: 'Usuário ou link do RetroAchievements',
      recomp: 'Usuário ou link do RecompAchievements',
      xbox: 'Gamertag do Xbox',
      paste: 'Lista de jogos zerados',
    },
    review: {
      title: (sources) => `Resumo da sincronização (${sources})`,
      received: (total, matched) =>
        `Recebemos ${total} ${total === 1 ? 'título' : 'títulos'}. ${matched} ${matched === 1 ? 'jogo foi marcado' : 'jogos foram marcados'} automaticamente como ${matched === 1 ? 'zerado' : 'zerados'}.`,
      ownedNote: (count) =>
        ` Do ranking, ${count} ${count === 1 ? 'está' : 'estão'} na sua Steam, com a etiqueta «Já tenho».`,
      demotedNote: (count) =>
        count === 1
          ? 'Um jogo tinha sido marcado como zerado só pelo tempo de jogo e voltou para «Já tenho». Confirme os que você realmente terminou.'
          : `${count} jogos tinham sido marcados como zerados só pelo tempo de jogo e voltaram para «Já tenho». Confirme os que você realmente terminou.`,
      askTitle: (count) => `Você zerou estes? (${count})`,
      confirmAll: 'Confirmar todos',
      playedVsMain: (played, main) => `Você jogou ${played} h; a história leva ${main} h`,
      confidence: (pct) => `Confiança: ${pct}%`,
      confirm: 'Confirmar',
      ignore: 'Ignorar',
      done: 'Concluir',
      toastSteamOwned: (count) => `Steam: você já tem ${count} ${count === 1 ? 'jogo' : 'jogos'} do ranking.`,
      toastMatched: (src, count) => `Sincronização (${src}): ${count} ${count === 1 ? 'jogo reconhecido' : 'jogos reconhecidos'}!`,
    },
  },
  roulette: {
    title: 'Roleta Must-Play',
    modeGroupAria: 'Critério do sorteio',
    scopeAria: 'Faixa do ranking',
    scopeAll: 'Todos filtrados',
    scope100: 'Apenas Top 100',
    scope50: 'Apenas Top 50',
    emptyPool: 'Nenhum jogo não zerado disponível nessa faixa ou filtro.',
    drawingFrom: (count, modeLabel) =>
      `Sorteando entre ${count} ${count === 1 ? 'jogo não zerado' : 'jogos não zerados'} (${modeLabel}).`,
    spinning: 'Girando...',
    pickedBadge: (rank, modeLabel) => `Sorteado · ${rank}º (${modeLabel})`,
    mainStoryLabel: (hours) => `História principal: ~${hours} h`,
    whereToPlay: 'Onde jogar / comprar / emuladores:',
    spinAgain: 'Girar novamente',
    spinningBtn: 'Sorteando...',
    viewSheet: 'Ver ficha',
    modeCombined: 'Média (2 juntos)',
    modeCritics: 'Só Críticos',
    modeUsers: 'Só Usuários',
  },
  feedbackModal: {
    title: 'Enviar feedback',
    introBefore:
      'Encontrou algum bug, trailer fora do ar ou jogo ausente, ou quer enviar uma sugestão ou solicitação? Escreva abaixo ou ',
    introLink: 'abra uma issue no GitHub',
    subject: 'Assunto',
    message: 'Mensagem',
    messagePlaceholder: 'Conte o que você encontrou ou o que podemos melhorar...',
    contact: 'Seu Discord ou e-mail (opcional)',
    contactPlaceholder: 'Ex.: @seu_usuario no Discord',
    send: 'Enviar feedback',
    sending: 'Enviando...',
    tooShort: 'Escreva pelo menos 5 caracteres na mensagem.',
    sendError: 'Não foi possível enviar seu feedback.',
    connError: 'Erro de conexão ao enviar o feedback.',
    sentOk: 'Feedback enviado com sucesso! Obrigado por ajudar a melhorar o Must-Play Hub.',
    categories: [
      'Sugestão de recurso',
      'Reportar bug',
      'Jogo faltando ou nota desatualizada',
      'Trailer quebrado ou novo Recomp/Decomp',
      'Outro',
    ],
  },
  stats: {
    dialogAria: 'Estatísticas pessoais',
    title: 'Painel de estatísticas pessoais',
    beatenCatalog: 'Zerados (catálogo)',
    ofTotal: (total) => `de ${total}`,
    hoursCompleted: 'Horas concluídas',
    avgRating: 'Sua nota média',
    ratedGames: (count) => `${count} ${count === 1 ? 'jogo avaliado' : 'jogos avaliados'}`,
    byDecade: 'Progresso por década',
    d1990s: 'Anos 90 e antes',
    topGenres: 'Gêneros mais zerados',
    emptyGenres: 'Marque ou sincronize jogos zerados para ver seus gêneros favoritos.',
    bySource: 'Origem dos jogos zerados',
    topRated: 'Suas maiores notas pessoais',
    importedList: 'Lista importada',
  },
  releases: {
    sectionAria: 'Radar de grandes lançamentos',
    title: 'Radar de grandes lançamentos',
    intro:
      'Próximos lançamentos mais aguardados no PC e nos consoles, separados com clareza dos jogos já lançados nos últimos 12 meses (Metacritic 82+).',
    tabAll: (n) => `Todos (${n})`,
    tabUpcoming: (n) => `Em breve (${n})`,
    tabRecent: (n) => `Já lançados (${n})`,
    tabWatchlist: (n) => `Na minha mira (${n})`,
    sectionReleasedTitle: (year) => `Já lançados · ${year}`,
    sectionReleasedSub: 'Lançados nos últimos 12 meses — já disponíveis para jogar',
    sectionUpcomingTitle: 'Próximos lançamentos',
    sectionUpcomingSub: 'Ainda não lançados — mais aguardados no PC e nos consoles',
    badgeReleasedYear: (year) => `Já lançado · ${year}`,
    badgeReleasedToday: (year) => `Lançou hoje · ${year}`,
    badgeReleased: 'Já lançado',
    badgeUpcomingLabel: (label) => `Em breve · ${label}`,
    statusReleasedNote: (year) => (year ? `Lançado em ${year} · Já disponível` : 'Já lançado · Disponível'),
    statusUpcomingNote: (label) => `Previsto: ${label}`,
    hideBeaten: 'Ocultar já zerados',
    searchPlaceholder: 'Buscar lançamento, estúdio, gênero...',
    searchAria: 'Buscar lançamentos',
    platformAria: 'Filtrar lançamentos por plataforma',
    emptyWatchlist:
      'Sua lista «Na minha mira» está vazia. Explore todos os lançamentos e clique no ícone de marcador para acompanhar jogos aqui.',
    browseAll: (n) => `Ver todos os lançamentos (${n})`,
    emptyFilter: 'Nenhum lançamento encontrado com os filtros atuais.',
    watch: 'Quero jogar',
    watching: 'Na mira',
    inWatchlist: 'Na minha mira',
    addToWatchlist: 'Quero jogar',
    markBeatenTitle: 'Marcar como zerado',
    releasePrefix: (f) => `Lançamento: ${f}`,
    countdownInDays: (d) => `Faltam ${d} ${d === 1 ? 'dia' : 'dias'}`,
    countdownToday: 'Lança hoje!',
    countdownAgo: (d) => `Lançado há ${d}d`,
    comingSoon: 'Em breve',
    studioLabel: 'Estúdio',
    genreLabel: 'Gênero',
    trailerLabel: 'Ver trailer',
  },
  timelines: {
    sectionAria: 'Ordem cronológica das franquias',
    title: 'Ordem cronológica das franquias',
    intro:
      'Ordem canônica da história (não de lançamento) reunindo jogos, DLCs, filmes, séries, animes, livros, HQs, mangás e audiodramas, com links para adquirir, emuladores, recomps PC e RetroAchievements.',
    franchisesCount: (n) => `${n} ${n === 1 ? 'franquia' : 'franquias'}`,
    entriesCount: (n) => `${n} ${n === 1 ? 'obra' : 'obras'}`,
    canonicalEntries: (n) => `${n} ${n === 1 ? 'obra canônica' : 'obras canônicas'}`,
    completedCount: (d, total) => `${d} / ${total} concluídos`,
    searchFranchisePlaceholder: 'Buscar franquia ou um jogo, filme, livro, HQ ou mangá específico...',
    searchFranchiseAria: 'Buscar franquia ou obra',
    sortAria: 'Ordenar franquias',
    sortAlpha: 'Ordem: A – Z',
    sortEntries: 'Ordem: Mais obras',
    sortProgress: 'Ordem: Maior progresso',
    emptyFranchise: 'Nenhuma franquia encontrada para essa busca.',
    allFranchises: 'Todas as franquias',
    switchFranchiseAria: 'Trocar franquia',
    yourProgress: 'Seu progresso',
    progressHint:
      'Jogos zerados no seu backlog sincronizado marcam sozinhos. Clique em qualquer obra para marcar livros, filmes, mangás ou jogos.',
    tabAll: (n) => `Tudo (${n})`,
    tabGames: (n) => `Jogos e DLCs (${n})`,
    tabScreen: (n) => `Filmes / Séries / Animes (${n})`,
    tabReading: (n) => `Livros / HQs / Mangás (${n})`,
    hideCompleted: 'Ocultar concluídos',
    filterEntriesPlaceholder: 'Filtrar por título, ano/era, plataforma, emulador ou ramificação...',
    filterEntriesAria: 'Filtrar obras da franquia',
    emptyEntries: 'Nenhuma obra encontrada com os filtros atuais.',
    markDone: 'Marcar concluído',
    markedDone: 'Concluído',
    syncedRemove: 'Zerado (Sync) · Remover',
    markDoneTitle: 'Marcar como concluído',
    unmarkDoneTitle: 'Clique para remover de concluídos',
    statusLabel: 'Status',
    officialPlatforms: 'Plataformas oficiais',
    emulatorsPcPorts: 'Emuladores / Ports PC',
    noteLabel: 'Nota',
    emulatorsShort: 'Emuladores:',
    referenceShort: 'Referência:',
    recompRaShort: 'Recomp / RA:',
    rankedBadge: (rank) => `No Ranking ${rank}º · Ver ficha`,
    storeGames: 'Onde comprar:',
    storeScreen: 'Onde assistir / adquirir:',
    storeReading: 'Onde adquirir / ler:',
    storeOther: 'Onde encontrar:',
    mediaLabels: {
      game: 'Jogo',
      dlc: 'DLC / Expansão',
      movie: 'Filme',
      series: 'Série',
      anime: 'Anime',
      book: 'Livro',
      comic: 'HQ / Quadrinho',
      manga: 'Mangá',
      other: 'Áudio / Peça / Extra',
    },
  },
  shareCard: {
    title: 'Prévia do cartão de progresso (PNG)',
    nameLabel: 'Seu nome / apelido no cartão (opcional):',
    namePlaceholder: 'Ex.: Hunter',
    previewAlt: 'Prévia do cartão de progresso',
    copyImage: 'Copiar imagem',
    imageCopied: 'Imagem copiada!',
    downloadPng: 'Baixar PNG',
  },
};

const EN: Translations = {
  heroSub: (date) =>
    `Metacritic catalog (Critics, Users & Average) with HowLongToBeat, PC Recomps/Decomps, and backlog sync. Updated on ${date}.`,
  syncBacklog: 'Sync backlog',
  randomPick: 'Random pick',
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
  completed: 'Beaten',
  hidden: 'Hidden',
  hideCompleted: 'Hide beaten',
  hideHidden: 'Hide ignored',
  onlyRecomp: 'PC Recomp/Decomp only',
  showBeyondTop100: 'Show beyond Top 100 (all 75+ positive scores)',
  officialMustPlay: 'Official Must-Play badge (90+ & 15+ critic reviews)',
  clearFilters: 'Clear filters',
  btnCompleted: 'Beaten',
  btnMarkCompleted: 'Mark beaten',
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
  menuLanguage: 'Language',
  menuLight: 'Light theme',
  menuDark: 'Dark theme',
  spotLabel: 'What to play now',
  spotQuestion: 'How much time do you have?',
  spotTagline: 'The best Metacritic games, matched to the time you have.',
  spotHoursUnit: 'to beat (HLTB)',
  spotContinue: 'Keep playing',
  spotStart: 'Start here',
  spotWeekend: 'One weekend',
  spotTwoWeeks: 'Two weeks',
  spotHolidays: 'A full vacation',
  spotWhere: 'See where to play',
  spotAnother: 'Pick another',
  spotNote: (rank, year) => `#${rank} in the ranking${year ? `, released in ${year}` : ''}.`,
  spotNotePlaying: (rank) => `Currently playing · Ranked #${rank} overall.`,
  progressBeaten: () => 'beaten',
  progressHours: 'of main story',
  filtersLabel: 'Filters',
  filters: 'Filters',
  viewModeLabel: 'View mode',
  viewList: 'List',
  viewCovers: 'Grid',
  upToHours: (hours) => `Up to ${hours} hours`,
  timeRangeLabel: 'Maximum time to beat',
  onlyPtBr: 'Official PT-BR support only',
  timeLineHint: 'The bar under each game is its time to beat.',
  loadingSheet: 'Loading details...',
  sheetFailed: 'Could not load details.',
  tryAgain: 'Try again',
  owned: 'Owned',
  ownedOnSteam: (hours) => {
    if (hours === null) return 'In your Steam library, inside a collection';
    return hours > 0 ? `In your Steam library, ${Math.max(1, Math.round(hours))}h played` : 'In your Steam library, not played yet';
  },
  onlyOwned: 'Only games I own',
  langSelectLabel: 'Select language',
  close: 'Close',
  cancel: 'Cancel',
  copyLink: 'Copy link',
  linkCopied: 'Link copied!',
  linkCopyFailed: 'Could not copy link.',
  backToTop: 'Back to top',
  topShort: 'Top',
  loadingCatalog: 'Loading Must-Play catalog...',
  catalogLoadError: 'Could not load the game catalog.',
  loadingReleases: 'Loading big releases radar...',
  releasesLoadError: 'Could not load releases.',
  loadingTimelines: 'Loading chronological timelines...',
  timelinesLoadError: 'Could not load timelines.',
  gameGridLabel: 'Game grid',
  fullGameSheet: 'Full game details',
  detailsLabel: 'Details',
  expandLabel: 'Expand',
  noCover: 'No cover',
  noCoverAvailable: 'No cover available',
  noData: 'No data',
  openOnHltb: 'Open on HowLongToBeat',
  watchTrailer: 'Watch trailer',
  searchTrailerYt: 'Search official trailer on YouTube',
  watchTrailerYt: 'Watch official trailer (YouTube)',
  playerLoadFailPrefix: 'If the player fails to load, ',
  openSourceLink: 'open directly on source',
  ptBrDubbed: 'PT-BR Audio & Sub',
  ptBrSubtitled: 'PT-BR Subtitles',
  myRating: 'My rating:',
  personalRatingAria: 'Personal rating 1 to 10',
  personalNotePlaceholder: 'Quick personal note (saved locally)...',
  otherOfficialPorts: 'Other official ports',
  sourceShort: 'Source',
  recompCountLabel: (count) => `${count} PC Recomp/Decomp`,
  catalogReleasedYear: (year) => `Released ${year}`,
  viewDetailsAria: (title) => `${title} — View details`,
  sourceLabels: {
    manual: 'Manual',
    ygp: 'YGP',
    exophase: 'Exophase',
    recompachievements: 'RecompLauncher',
    steam: 'Steam',
    retroachievements: 'RetroAchievements',
    psn: 'PlayStation',
    xbox: 'Xbox',
    text: 'Imported list',
  },
  editionKinds: {
    remake: 'Remake',
    remaster: 'Remaster',
    port: 'Port',
    expanded: 'Expanded edition',
    edition: 'Edition',
  },
  hltbLabels: ['Main Story', 'Main + Sides', 'Completionist', 'All PlayStyles'],
  decadeLabels: {
    aria: 'Decade',
    all: 'All decades',
    d1990s: '1990s & earlier',
    d2000s: '2000s (2000–2009)',
    d2010s: '2010s (2010–2019)',
    d2020s: '2020s (2020+)',
  },
  sortLabels: {
    aria: 'Sort order',
    score: 'Sort: Highest score',
    mostReviewed: 'Sort: Most reviewed',
    shortest: 'Sort: Shortest first (HLTB)',
    newest: 'Sort: Newest first',
    oldest: 'Sort: Chronological (oldest)',
  },
  statusCompletedOrHidden: 'Beaten & hidden only',
  progressRestored: 'Progress restored successfully!',
  markdownCopied: (count) => `Top ${count} copied as Markdown for Discord!`,
  markdownTitle: (modeLabel, count) => `### Must-Play Hub (${modeLabel}) — ${count} ${count === 1 ? 'game' : 'games'}`,
  markdownNoMeta: 'no Metascore',
  markdownNoUser: 'no User Score',
  statusUpdated: (label) => `Status updated to "${label}"!`,
  statusUnplayedLabel: 'Unplayed',
  backlogSummaryGames: (count) => `${count} ${count === 1 ? 'game in this view' : 'games in this view'}`,
  backlogSummaryHours: (h) => `~${h} remaining (HLTB)`,
  backlogTop100Notice: 'Filtering within the Top 100 only.',
  backlogShowAllGames: (total) => `Search all ${total} games`,
  backlogHidingBeaten: (count) => `Hiding ${count} beaten`,
  backlogShowBeaten: 'Show all',
  notFoundTitle: 'Page not found',
  notFoundDesc: (path) => `The route "${path}" does not exist in this catalog.`,
  notFoundBack: 'Back to Ranking',
  meta: {
    rankingTitle: 'Must-Play Hub | Metacritic Critics & Users Ranking',
    rankingDesc:
      'Public Metacritic Must-Play ranking (Critics, Users & Average) with HowLongToBeat, PC Recomps/Decomps, random picker, and backlog sync.',
    releasesTitle: 'Big Releases Radar | Must-Play Hub',
    releasesDesc: 'Top wishlisted PC games, major console exclusives, and acclaimed recent releases with Metacritic scores.',
    timelinesTitle: 'Franchise Chronological Order | Must-Play Hub',
    timelinesDesc:
      'Canonical lore timelines covering games, DLCs, movies, series, anime, books, comics, manga, and audio dramas.',
    notFoundTitle: '404 — Page not found | Must-Play Hub',
  },
  footer: {
    openSourceBy: 'Open-source project by',
    contributor: 'Contributors:',
    formula: 'Combined score formula:',
    formulaExpr: '(Metascore + User Score × 10) / 2',
    independent:
      'Independent, non-commercial fan project. Not affiliated with or endorsed by Metacritic, HowLongToBeat, Valve Corporation (Steam), Sony, Microsoft (Xbox), Nintendo, RetroAchievements, Your Gamer Profile, or RecompAchievements. Powered by Steam Web API.',
    noRoms:
      'This site does not host or distribute ROMs, ISOs, BIOS files, or copyrighted game assets; all links point strictly to official stores, emulators, and open-source community projects. Your backlog and connected profile links are stored locally in your browser (localStorage). The optional browser extension only reads your public profile directly in your browser and never sends your data to external servers.',
    rightsPrefix: 'Copyright holders or platform owners may request immediate content or link removal via',
    rightsBtn: 'Feedback / Contact',
    rightsOr: 'or directly via',
    rightsIssues: 'GitHub Issues',
  },
  sync: {
    title: 'Backlog connections & sync',
    tabs: {
      connections: 'Game platforms',
      ygp: 'Your Gamer Profile (YGP)',
      recomp: 'RecompLauncher',
      backup: 'Paste list or backup',
    },
    intro: 'Your profiles and marked games are saved automatically in this browser so you do not have to re-enter them.',
    syncAll: (count) => `Sync all (${count})`,
    syncingAll: 'Syncing all...',
    fillAtLeastOne: 'Fill in at least one profile below to sync.',
    openSite: 'Open site',
    openMyProfile: 'Open my profile',
    openXboxProfile: 'Open Xbox profile',
    syncNow: 'Sync now',
    syncing: 'Syncing...',
    syncBtn: 'Sync',
    reading: 'Reading...',
    searching: 'Searching...',
    ygpExtReadyBadge: 'Extension active · automatic',
    ygpRecommendedBadge: 'Recommended · all platforms',
    ygpSub:
      'Reads the full Finished tab of your public profile (PlayStation, Xbox, Steam, Switch, GOG, Epic, Battle.net, Ubisoft, EA, and RPCS3).',
    ygpExtHintBefore: 'For automatic reading without Cloudflare blocks on YGP, enable the extension or bookmarklet on the',
    ygpExtHintLink: 'Your Gamer Profile (YGP)',
    ygpExtHintAfter: ' tab.',
    exophaseExtReadyBadge: (ver) => `Extension v${ver} · automatic`,
    exophaseReqExtBadge: (ver) => `Requires extension v${ver}`,
    exophaseSub:
      'Reads completed games (35%+ or platinum) from your public Exophase profile (PSN, Xbox, Steam, RetroAchievements, Nintendo, GOG, Epic, Ubisoft, and EA).',
    exophaseNeedExtError: (ver) =>
      `Install or update the browser extension (v${ver}) on the YGP tab to sync Exophase without Cloudflare blocks.`,
    exophaseReadError: 'Could not read your Exophase profile via the extension.',
    steamReadyBadge: 'API ready',
    steamKeyBadge: 'Requires STEAM_API_KEY (free)',
    steamSub: 'Official API (public profile). Shows games you already own and asks which heavily played ones you beat.',
    steamGetKey: 'Get free key',
    raReadyBadge: 'API ready',
    raKeyBadge: 'Requires RA_API_KEY (free)',
    raSub: 'Official API. Enter your username or profile URL to pull classic games marked Beaten or Mastered.',
    raGetKey: 'Get free key',
    recompAutoBadge: 'Automatic · no key needed',
    recompSub:
      'Enter your recompachievements.org or recomplauncher.com profile link (or username) to pull Beaten and Mastered games.',
    xboxReadyBadge: 'API ready',
    xboxYgpBadge: 'Already included via YGP (or OpenXBL key)',
    xboxSubReady: 'Enter your Xbox gamertag (public profile) to pull games with achievement progress.',
    xboxSubYgp: 'Enter your Xbox gamertag (public profile). Without an OpenXBL key, Xbox games sync via YGP.',
    otherStoresTitle: 'Other stores (synced automatically via YGP)',
    ygpTabIntro: 'Enter your username or public profile URL on Your Gamer Profile and click sync.',
    ygpAutoSyncBtn: 'Sync automatically',
    ygpReadingProfile: 'Reading profile...',
    ygpExtDetected:
      'Must-Play Hub Sync extension detected! Click Sync automatically above to import your beaten YGP games without leaving this modal.',
    ygpInstallTitle: 'Enable the Must-Play Hub Sync extension (one-time, ~15 s):',
    ygpDownloadExt: 'Download extension (.zip)',
    ygpStep1: 'Download mustplay-hub-extension.zip above and extract it to a folder.',
    ygpStep2:
      'Open chrome://extensions (or brave://extensions / edge://extensions), turn on Developer mode, click Load unpacked, and select the extracted folder.',
    ygpStep3Before: 'Reload this page: the notice will turn green and Sync automatically will read your',
    ygpStep3After: 'profile in one click.',
    bookmarkletSummary: 'No-extension alternative (1-click bookmarklet)',
    bookmarkletDragLabel: 'Sync Must-Play',
    bookmarkletDragHint: 'Drag the link beside this text to your bookmarks bar and click it on your YGP Finished tab.',
    bookmarkletCopyCode: 'Copy bookmarklet code',
    bookmarkletCodeCopied: 'Code copied! Create a bookmark and paste it into the URL field.',
    bookmarkletMobileHint: 'On mobile, use the Paste list or backup tab instead.',
    recompTabIntro: 'Imports games with Beaten or Mastered badges from RecompLauncher / RecompAchievements.',
    recompSyncProfile: 'Sync profile',
    backupTabIntro: 'Paste a list of games you have beaten (one per line or comma-separated) to match against the catalog:',
    backupPasteBtn: 'Mark list as beaten',
    backupDownload: 'Download JSON backup',
    backupRestore: 'Restore JSON',
    backupEmptyError: 'Paste at least one game title (one per line).',
    backupProcessed: (count) => `${count} ${count === 1 ? 'line processed and matched' : 'lines processed and matched'} against the catalog.`,
    backupInvalidFile: 'Invalid backup file.',
    backupRestoredOk: 'Backup restored successfully!',
    resultsHeader: 'Sync results',
    resultsOk: (count) => `${count} OK`,
    resultsError: (count) => `${count} failed`,
    resultOwned: (count) => `${count} ranked games in your library`,
    resultImported: (count) => `${count} ${count === 1 ? 'game imported' : 'games imported'}`,
    resultEmptyOwned: 'Connected, but no ranked games found in your library',
    resultEmptyBeaten: 'Connected, but no beaten games found',
    networkError: 'Network error',
    serverConnError: 'Connection error with the sync server. Please try again.',
    extTimeoutYgp: 'Timed out waiting for the extension response.',
    extTimeoutExophase: 'Timed out waiting for the Exophase extension response.',
    ygpReadError: 'Could not read your YGP profile via the extension.',
    placeholders: {
      ygp: 'Username or https://yourgamerprofile.com/your_profile',
      exophase: 'https://www.exophase.com/user/your_profile/',
      steam: 'SteamID64, username, or steamcommunity.com/id/your_profile',
      ra: 'Username or retroachievements.org/user/your_profile',
      recomp: 'Username or recompachievements.org/account/your_profile',
      xbox: 'e.g. HunterBr#1991',
      paste: 'e.g.\nThe Legend of Zelda: Ocarina of Time\nElden Ring\nChrono Trigger',
    },
    ariaLabels: {
      ygp: 'Your Gamer Profile username or URL',
      exophase: 'Exophase profile URL',
      steam: 'SteamID64, username, or Steam profile URL',
      ra: 'RetroAchievements username or URL',
      recomp: 'RecompAchievements username or URL',
      xbox: 'Xbox gamertag',
      paste: 'List of beaten games',
    },
    review: {
      title: (sources) => `Sync summary (${sources})`,
      received: (total, matched) =>
        `Received ${total} ${total === 1 ? 'title' : 'titles'}. ${matched} ${matched === 1 ? 'game was' : 'games were'} automatically marked as beaten.`,
      ownedNote: (count) =>
        ` ${count} ranked ${count === 1 ? 'game is' : 'games are'} in your Steam library with the "Owned" tag.`,
      demotedNote: (count) =>
        count === 1
          ? 'One game had been marked beaten from playtime alone and moved back to "Owned". Confirm the ones you actually finished.'
          : `${count} games had been marked beaten from playtime alone and moved back to "Owned". Confirm the ones you actually finished.`,
      askTitle: (count) => `Did you beat these? (${count})`,
      confirmAll: 'Confirm all',
      playedVsMain: (played, main) => `You played ${played}h; main story takes ${main}h`,
      confidence: (pct) => `Confidence: ${pct}%`,
      confirm: 'Confirm',
      ignore: 'Ignore',
      done: 'Done',
      toastSteamOwned: (count) => `Steam: you own ${count} ranked ${count === 1 ? 'game' : 'games'}.`,
      toastMatched: (src, count) => `Sync (${src}): ${count} ${count === 1 ? 'game matched' : 'games matched'}!`,
    },
  },
  roulette: {
    title: 'Must-Play Roulette',
    modeGroupAria: 'Ranking criteria',
    scopeAria: 'Ranking range',
    scopeAll: 'All filtered',
    scope100: 'Top 100 only',
    scope50: 'Top 50 only',
    emptyPool: 'No unbeaten games match this range or filter.',
    drawingFrom: (count, modeLabel) =>
      `Drawing from ${count} unbeaten ${count === 1 ? 'game' : 'games'} (${modeLabel}).`,
    spinning: 'Spinning...',
    pickedBadge: (rank, modeLabel) => `Picked · #${rank} (${modeLabel})`,
    mainStoryLabel: (hours) => `Main story: ~${hours}h`,
    whereToPlay: 'Where to play / buy / emulators:',
    spinAgain: 'Spin again',
    spinningBtn: 'Spinning...',
    viewSheet: 'View details',
    modeCombined: 'Average (both)',
    modeCritics: 'Critics only',
    modeUsers: 'Users only',
  },
  feedbackModal: {
    title: 'Send feedback',
    introBefore: 'Found a bug, broken trailer, or missing game, or want to suggest an improvement? Write below or ',
    introLink: 'open a GitHub issue',
    subject: 'Topic',
    message: 'Message',
    messagePlaceholder: 'Tell us what you found or how we can improve...',
    contact: 'Discord or e-mail (optional)',
    contactPlaceholder: 'e.g. @username on Discord',
    send: 'Send feedback',
    sending: 'Sending...',
    tooShort: 'Please write at least 5 characters.',
    sendError: 'Could not send your feedback.',
    connError: 'Connection error while sending feedback.',
    sentOk: 'Feedback sent! Thanks for helping improve Must-Play Hub.',
    categories: [
      'Feature suggestion',
      'Report a bug',
      'Missing game or outdated score',
      'Broken trailer or new Recomp/Decomp',
      'Other',
    ],
  },
  stats: {
    dialogAria: 'Personal statistics',
    title: 'Personal gaming dashboard',
    beatenCatalog: 'Beaten (catalog)',
    ofTotal: (total) => `of ${total}`,
    hoursCompleted: 'Hours completed',
    avgRating: 'Personal avg rating',
    ratedGames: (count) => `${count} ${count === 1 ? 'rated game' : 'rated games'}`,
    byDecade: 'Progress by decade',
    d1990s: '1990s & earlier',
    topGenres: 'Top beaten genres',
    emptyGenres: 'Mark or sync beaten games to see your favorite genres.',
    bySource: 'Completed games by source',
    topRated: 'Your top rated games',
    importedList: 'Imported list',
  },
  releases: {
    sectionAria: 'Big releases radar',
    title: 'Big releases radar',
    intro:
      'Most anticipated upcoming PC & console games, clearly separated from critically acclaimed titles released within the last 12 months (Metacritic 82+).',
    tabAll: (n) => `All (${n})`,
    tabUpcoming: (n) => `Upcoming (${n})`,
    tabRecent: (n) => `Out now (${n})`,
    tabWatchlist: (n) => `Watchlist (${n})`,
    sectionReleasedTitle: (year) => `Out now · ${year}`,
    sectionReleasedSub: 'Released within the last 12 months — available to play now',
    sectionUpcomingTitle: 'Upcoming releases',
    sectionUpcomingSub: 'Not yet released — most anticipated on PC and consoles',
    badgeReleasedYear: (year) => `Out now · ${year}`,
    badgeReleasedToday: (year) => `Out today · ${year}`,
    badgeReleased: 'Out now',
    badgeUpcomingLabel: (label) => `Upcoming · ${label}`,
    statusReleasedNote: (year) => (year ? `Released in ${year} · Available now` : 'Out now · Available'),
    statusUpcomingNote: (label) => `Expected: ${label}`,
    hideBeaten: 'Hide beaten',
    searchPlaceholder: 'Search upcoming or recent game, studio, genre...',
    searchAria: 'Search releases',
    platformAria: 'Filter releases by platform',
    emptyWatchlist: 'Your watchlist is empty. Browse all releases and click the bookmark icon to track games here.',
    browseAll: (n) => `Browse all releases (${n})`,
    emptyFilter: 'No releases match the current filters.',
    watch: 'Watch',
    watching: 'Watching',
    inWatchlist: 'In watchlist',
    addToWatchlist: 'Add to watchlist',
    markBeatenTitle: 'Mark as beaten',
    releasePrefix: (f) => `Release: ${f}`,
    countdownInDays: (d) => `In ${d} ${d === 1 ? 'day' : 'days'}`,
    countdownToday: 'Releases today!',
    countdownAgo: (d) => `Out ${d}d ago`,
    comingSoon: 'Coming soon',
    studioLabel: 'Studio',
    genreLabel: 'Genre',
    trailerLabel: 'Watch trailer',
  },
  timelines: {
    sectionAria: 'Franchise chronological order',
    title: 'Chronological order of gaming franchises',
    intro:
      'Canonical lore order covering games, DLCs, movies, series, anime, books, comics, manga, and audio dramas, with store links, emulators, PC recomps, and RetroAchievements.',
    franchisesCount: (n) => `${n} ${n === 1 ? 'franchise' : 'franchises'}`,
    entriesCount: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
    canonicalEntries: (n) => `${n} canonical ${n === 1 ? 'entry' : 'entries'}`,
    completedCount: (d, total) => `${d} / ${total} completed`,
    searchFranchisePlaceholder: 'Search franchise or specific game, movie, book, manga...',
    searchFranchiseAria: 'Search franchise or entry',
    sortAria: 'Sort franchises',
    sortAlpha: 'Sort: A – Z',
    sortEntries: 'Sort: Most entries',
    sortProgress: 'Sort: Highest progress',
    emptyFranchise: 'No franchise found for this search.',
    allFranchises: 'All franchises',
    switchFranchiseAria: 'Switch franchise',
    yourProgress: 'Your progress',
    progressHint:
      'Synced beaten games are auto-checked across all platforms. Click any item to mark books, movies, manga, or games.',
    tabAll: (n) => `All (${n})`,
    tabGames: (n) => `Games & DLCs (${n})`,
    tabScreen: (n) => `Movies / Series / Anime (${n})`,
    tabReading: (n) => `Books / Comics / Manga (${n})`,
    hideCompleted: 'Hide completed',
    filterEntriesPlaceholder: 'Filter by title, year/era, platform, emulator, or timeline branch...',
    filterEntriesAria: 'Filter franchise entries',
    emptyEntries: 'No entries match the current filters.',
    markDone: 'Mark completed',
    markedDone: 'Completed',
    syncedRemove: 'Beaten (Sync) · Remove',
    markDoneTitle: 'Mark as completed',
    unmarkDoneTitle: 'Click to remove from completed',
    statusLabel: 'Status',
    officialPlatforms: 'Official platforms',
    emulatorsPcPorts: 'Emulators / PC ports',
    noteLabel: 'Note',
    emulatorsShort: 'Emulators:',
    referenceShort: 'Reference:',
    recompRaShort: 'Recomp / RA:',
    rankedBadge: (rank) => `Ranked #${rank} · View details`,
    storeGames: 'Where to buy:',
    storeScreen: 'Where to watch:',
    storeReading: 'Where to buy / read:',
    storeOther: 'Where to find:',
    mediaLabels: {
      game: 'Game',
      dlc: 'DLC / Expansion',
      movie: 'Movie',
      series: 'Series',
      anime: 'Anime',
      book: 'Book',
      comic: 'Comic',
      manga: 'Manga',
      other: 'Audio / Stage / Extra',
    },
  },
  shareCard: {
    title: 'Shareable progress card (PNG)',
    nameLabel: 'Your name / nickname (optional):',
    namePlaceholder: 'e.g. Hunter',
    previewAlt: 'Progress card preview',
    copyImage: 'Copy image',
    imageCopied: 'Image copied!',
    downloadPng: 'Download PNG',
  },
};

const RU: Translations = {
  heroSub: (date) =>
    `Каталог Metacritic (критики, игроки и средняя оценка) с HowLongToBeat, ПК-рекомпиляциями и синхронизацией бэклога. Обновлено ${date}.`,
  syncBacklog: 'Синхронизация',
  randomPick: 'Случайная игра',
  feedback: 'Обратная связь',
  rankCombinedDesc: 'Критики + игроки (равный вес)',
  rankCriticsDesc: 'По оценке прессы (Metascore)',
  rankUsersDesc: 'По оценке игроков (User Score)',
  searchPlaceholder: 'Поиск: игра, жанр, платформа, эмулятор (PCSX2, Dolphin) или рекомпиляция...',
  allGenres: 'Все жанры',
  allPlatforms: 'Все платформы',
  anyDuration: 'Любая длительность',
  anyStatus: 'Любой статус',
  unplayed: 'Не пройдены',
  playing: 'Играю сейчас',
  completed: 'Пройдены',
  hidden: 'Скрыты',
  hideCompleted: 'Скрыть пройденные',
  hideHidden: 'Скрыть пропущенные',
  onlyRecomp: 'Только с рекомпиляцией для ПК',
  showBeyondTop100: 'Показать за пределами Топ-100 (все игры 75+)',
  officialMustPlay: 'Значок Must-Play (90+ и 15+ обзоров)',
  clearFilters: 'Сбросить фильтры',
  btnCompleted: 'Пройдено',
  btnMarkCompleted: 'Пройдена',
  btnPlaying: 'Играю',
  btnHidden: 'Скрыто',
  btnHide: 'Скрыть',
  platforms: 'Платформы',
  synopsis: 'Описание',
  howToPlay: 'Как играть / эмуляторы',
  source: 'Источник',
  consultPage: 'Открыть на Metacritic',
  communityProjects: 'Проекты сообщества (ПК)',
  recompLabel: 'Рекомпиляция / декомпиляция (ПК):',
  emulatorLabel: 'Эмулятор для этого издания:',
  whereToBuy: 'Где купить:',
  otherVersions: (count, kinds) => `Другие версии (${count}): ${kinds}`,
  expandBeyondTop100: (extraCount) =>
    `Раскрыть за пределами Топ-100 (ещё ${extraCount}\u00A0${pluralRu(extraCount, 'игра', 'игры', 'игр')})`,
  loadingMore: 'Загружаем ещё игры...',
  noGamesFound: 'По текущим фильтрам ничего не найдено.',
  scoreAverage: 'Средняя',
  scoreCritics: 'Критики',
  scoreUsers: 'Игроки',
  markedVia: (src) => `Синхронизировано через ${src}`,
  syncShort: 'Синхр.',
  navLabel: 'Основные разделы',
  navRanking: 'Рейтинг',
  navReleases: 'Релизы',
  navTimelines: 'Хронология',
  menuMore: 'Ещё',
  menuStats: 'Статистика',
  menuShareCard: 'Карточка прогресса',
  menuMarkdown: 'Скопировать список для Discord',
  menuLanguage: 'Язык',
  menuLight: 'Светлая тема',
  menuDark: 'Тёмная тема',
  spotLabel: 'Во что поиграть сейчас',
  spotQuestion: 'Сколько у вас времени?',
  spotTagline: 'Лучшие игры Metacritic под ваше свободное время.',
  spotHoursUnit: 'на прохождение (HLTB)',
  spotContinue: 'Продолжить',
  spotStart: 'Начните отсюда',
  spotWeekend: 'На выходные',
  spotTwoWeeks: 'На две недели',
  spotHolidays: 'На весь отпуск',
  spotWhere: 'Где играть',
  spotAnother: 'Другая игра',
  spotNote: (rank, year) => `Место №${rank} в рейтинге${year ? `, год выхода — ${year}` : ''}.`,
  spotNotePlaying: (rank) => `Вы уже начали эту игру · Место №${rank} в рейтинге.`,
  progressBeaten: (count) => pluralRu(count, 'пройдена', 'пройдены', 'пройдено'),
  progressHours: 'сюжета',
  filtersLabel: 'Фильтры',
  filters: 'Фильтры',
  viewModeLabel: 'Режим отображения',
  viewList: 'Список',
  viewCovers: 'Сетка',
  upToHours: (hours) => `До ${hours}\u00A0${pluralRu(hours, 'часа', 'часов', 'часов')}`,
  timeRangeLabel: 'Максимальное время прохождения',
  onlyPtBr: 'Только с официальным PT-BR',
  timeLineHint: 'Полоска под каждой игрой показывает время прохождения.',
  loadingSheet: 'Загружаем карточку...',
  sheetFailed: 'Не удалось загрузить карточку игры.',
  tryAgain: 'Повторить',
  owned: 'В библиотеке',
  ownedOnSteam: (hours) => {
    if (hours === null) return 'В вашей библиотеке Steam (в сборнике)';
    return hours > 0
      ? `В вашей библиотеке Steam, наиграно ${Math.max(1, Math.round(hours))}\u00A0ч`
      : 'В вашей библиотеке Steam, ещё не запущена';
  },
  onlyOwned: 'Только игры из библиотеки',
  langSelectLabel: 'Выбрать язык',
  close: 'Закрыть',
  cancel: 'Отмена',
  copyLink: 'Копировать ссылку',
  linkCopied: 'Ссылка скопирована!',
  linkCopyFailed: 'Не удалось скопировать ссылку.',
  backToTop: 'Наверх',
  topShort: 'Наверх',
  loadingCatalog: 'Загружаем каталог Must-Play...',
  catalogLoadError: 'Не удалось загрузить каталог игр.',
  loadingReleases: 'Загружаем радар крупных релизов...',
  releasesLoadError: 'Не удалось загрузить релизы.',
  loadingTimelines: 'Загружаем хронологии франшиз...',
  timelinesLoadError: 'Не удалось загрузить хронологии.',
  gameGridLabel: 'Сетка игр',
  fullGameSheet: 'Полная карточка игры',
  detailsLabel: 'Подробнее',
  expandLabel: 'Развернуть',
  noCover: 'Нет обложки',
  noCoverAvailable: 'Обложка недоступна',
  noData: 'Нет данных',
  openOnHltb: 'Открыть на HowLongToBeat',
  watchTrailer: 'Смотреть трейлер',
  searchTrailerYt: 'Найти официальный трейлер на YouTube',
  watchTrailerYt: 'Смотреть официальный трейлер (YouTube)',
  playerLoadFailPrefix: 'Если плеер не загрузился, ',
  openSourceLink: 'откройте источник напрямую',
  ptBrDubbed: 'PT-BR (озвучка и текст)',
  ptBrSubtitled: 'PT-BR (субтитры)',
  myRating: 'Моя оценка:',
  personalRatingAria: 'Личная оценка от 1 до 10',
  personalNotePlaceholder: 'Короткая личная заметка (хранится локально)...',
  otherOfficialPorts: 'Другие официальные порты',
  sourceShort: 'Источник',
  recompCountLabel: (count) =>
    `${count}\u00A0${pluralRu(count, 'ПК-порт', 'ПК-порта', 'ПК-портов')}`,
  catalogReleasedYear: (year) => `Новинка ${year}`,
  viewDetailsAria: (title) => `${title} — Подробнее`,
  sourceLabels: {
    manual: 'Вручную',
    ygp: 'YGP',
    exophase: 'Exophase',
    recompachievements: 'RecompLauncher',
    steam: 'Steam',
    retroachievements: 'RetroAchievements',
    psn: 'PlayStation',
    xbox: 'Xbox',
    text: 'Импортированный список',
  },
  editionKinds: {
    remake: 'Ремейк',
    remaster: 'Ремастер',
    port: 'Порт',
    expanded: 'Расширенное издание',
    edition: 'Издание',
  },
  hltbLabels: ['Основной сюжет', 'Сюжет + допы', '100% (всё)', 'Все стили'],
  decadeLabels: {
    aria: 'Десятилетие',
    all: 'Все десятилетия',
    d1990s: '1990-е и ранее',
    d2000s: '2000-е (2000–2009)',
    d2010s: '2010-е (2010–2019)',
    d2020s: '2020-е (2020+)',
  },
  sortLabels: {
    aria: 'Сортировка',
    score: 'Сначала высшая оценка',
    mostReviewed: 'Больше всего оценок',
    shortest: 'Сначала короткие (HLTB)',
    newest: 'Сначала новые',
    oldest: 'Хронологически (старые)',
  },
  statusCompletedOrHidden: 'Только пройденные и скрытые',
  progressRestored: 'Прогресс успешно восстановлен!',
  markdownCopied: (count) => `Топ-${count} скопирован в Markdown для Discord!`,
  markdownTitle: (modeLabel, count) =>
    `### Must-Play Hub (${modeLabel}) — ${count}\u00A0${pluralRu(count, 'игра', 'игры', 'игр')}`,
  markdownNoMeta: 'нет Metascore',
  markdownNoUser: 'нет User Score',
  statusUpdated: (label) => `Статус обновлён: «${label}»!`,
  statusUnplayedLabel: 'Не пройдена',
  backlogSummaryGames: (count) => `${count}\u00A0${pluralRu(count, 'игра в выборке', 'игры в выборке', 'игр в выборке')}`,
  backlogSummaryHours: (h) => `~${h} осталось (HLTB)`,
  backlogTop100Notice: 'Фильтрация только внутри Топ-100.',
  backlogShowAllGames: (total) => `Искать среди всех ${total}\u00A0игр`,
  backlogHidingBeaten: (count) => `Скрыто: ${count}\u00A0${pluralRu(count, 'пройденная', 'пройденные', 'пройденных')}`,
  backlogShowBeaten: 'Показать все',
  notFoundTitle: 'Страница не найдена',
  notFoundDesc: (path) => `Маршрут «${path}» отсутствует в этом каталоге.`,
  notFoundBack: 'Вернуться к рейтингу',
  meta: {
    rankingTitle: 'Must-Play Hub | Рейтинг Metacritic (критики и игроки)',
    rankingDesc:
      'Публичный рейтинг игр Must-Play с Metacritic, временем прохождения HowLongToBeat, ПК-рекомпиляциями и синхронизацией бэклога.',
    releasesTitle: 'Крупные релизы | Must-Play Hub',
    releasesDesc: 'Самые ожидаемые игры (Steam Wishlist и эксклюзивы консолей) и высоко оценённые новинки.',
    timelinesTitle: 'Хронология игровых франшиз | Must-Play Hub',
    timelinesDesc: 'Канонический порядок событий: игры, DLC, фильмы, сериалы, аниме, книги, комиксы и манга.',
    notFoundTitle: '404 — Страница не найдена | Must-Play Hub',
  },
  footer: {
    openSourceBy: 'Проект с открытым кодом, автор:',
    contributor: 'Участники:',
    formula: 'Формула средней оценки:',
    formulaExpr: '(Metascore + User Score × 10) / 2',
    independent:
      'Независимый некоммерческий фан-проект. Не аффилирован и не одобрен Metacritic, HowLongToBeat, Valve Corporation (Steam), Sony, Microsoft (Xbox), Nintendo, RetroAchievements, Your Gamer Profile или RecompAchievements. Интеграция Steam работает через Steam Web API.',
    noRoms:
      'Сайт не хранит и не распространяет ROM, ISO, BIOS или защищённые авторским правом файлы; все ссылки ведут исключительно на официальные магазины, эмуляторы и открытые проекты сообщества. Ваш бэклог и профили хранятся локально в браузере (localStorage). Дополнительное расширение читает только открытый профиль прямо в браузере, не отправляя данные на внешние серверы.',
    rightsPrefix: 'Правообладатели и представители платформ могут запросить немедленное удаление контента или ссылки через',
    rightsBtn: 'Обратную связь',
    rightsOr: 'или напрямую через',
    rightsIssues: 'GitHub Issues',
  },
  sync: {
    title: 'Подключения и синхронизация бэклога',
    tabs: {
      connections: 'Игровые платформы',
      ygp: 'Your Gamer Profile (YGP)',
      recomp: 'RecompLauncher',
      backup: 'Вставить список / бэкап',
    },
    intro: 'Ваши профили и отмеченные игры автоматически сохраняются в этом браузере.',
    syncAll: (count) => `Синхронизировать все (${count})`,
    syncingAll: 'Синхронизация...',
    fillAtLeastOne: 'Заполните хотя бы один профиль ниже.',
    openSite: 'Открыть сайт',
    openMyProfile: 'Мой профиль',
    openXboxProfile: 'Профиль Xbox',
    syncNow: 'Синхронизировать',
    syncing: 'Синхронизация...',
    syncBtn: 'Синхр.',
    reading: 'Чтение...',
    searching: 'Поиск...',
    ygpExtReadyBadge: 'Расширение активно · авто',
    ygpRecommendedBadge: 'Рекомендуется · все платформы',
    ygpSub:
      'Читает вкладку Finished открытого профиля (PlayStation, Xbox, Steam, Switch, GOG, Epic, Battle.net, Ubisoft, EA и RPCS3).',
    ygpExtHintBefore: 'Для автоматического чтения без блокировки Cloudflare включите расширение или букмарклет во вкладке',
    ygpExtHintLink: 'Your Gamer Profile (YGP)',
    ygpExtHintAfter: '.',
    exophaseExtReadyBadge: (ver) => `Расширение v${ver} · авто`,
    exophaseReqExtBadge: (ver) => `Требуется расширение v${ver}`,
    exophaseSub:
      'Читает пройденные игры (35%+ или платина) из открытого профиля Exophase (PSN, Xbox, Steam, RetroAchievements, Nintendo, GOG, Epic, Ubisoft и EA).',
    exophaseNeedExtError: (ver) =>
      `Установите или обновите расширение браузера (v${ver}) во вкладке YGP, чтобы синхронизировать Exophase без блокировки Cloudflare.`,
    exophaseReadError: 'Не удалось прочитать профиль Exophase через расширение.',
    steamReadyBadge: 'API готов',
    steamKeyBadge: 'Нужен STEAM_API_KEY (бесплатно)',
    steamSub: 'Официальный API (открытый профиль). Показывает игры в библиотеке и уточняет, какие из них вы прошли.',
    steamGetKey: 'Получить ключ',
    raReadyBadge: 'API готов',
    raKeyBadge: 'Нужен RA_API_KEY (бесплатно)',
    raSub: 'Официальный API. Укажите имя пользователя или ссылку на профиль для импорта игр Beaten и Mastered.',
    raGetKey: 'Получить ключ',
    recompAutoBadge: 'Автоматически · без ключа',
    recompSub:
      'Укажите ссылку на профиль recompachievements.org или recomplauncher.com (или имя пользователя) для импорта игр Beaten и Mastered.',
    xboxReadyBadge: 'API готов',
    xboxYgpBadge: 'Уже включён через YGP (или ключ OpenXBL)',
    xboxSubReady: 'Укажите открытый тег игрока Xbox для импорта игр с достижениями.',
    xboxSubYgp: 'Укажите тег игрока Xbox. Без ключа OpenXBL игры Xbox автоматически синхронизируются через YGP.',
    otherStoresTitle: 'Другие магазины (автосинхронизация через YGP)',
    ygpTabIntro: 'Укажите имя пользователя или ссылку на открытый профиль Your Gamer Profile и нажмите «Синхронизировать».',
    ygpAutoSyncBtn: 'Синхронизировать автоматически',
    ygpReadingProfile: 'Чтение профиля...',
    ygpExtDetected:
      'Расширение Must-Play Hub Sync обнаружено! Нажмите кнопку выше, чтобы импортировать пройденные игры из YGP прямо здесь.',
    ygpInstallTitle: 'Включить расширение Must-Play Hub Sync (один раз, ~15\u00A0с):',
    ygpDownloadExt: 'Скачать расширение (.zip)',
    ygpStep1: 'Скачайте архив mustplay-hub-extension.zip выше и распакуйте его в папку.',
    ygpStep2:
      'Откройте chrome://extensions (или brave://extensions / edge://extensions), включите режим разработчика, нажмите «Загрузить распакованное расширение» и выберите папку.',
    ygpStep3Before: 'Обновите страницу: уведомление станет зелёным, и кнопка автоматически прочитает ваш профиль',
    ygpStep3After: 'в один клик.',
    bookmarkletSummary: 'Альтернатива без расширения (букмарклет в 1 клик)',
    bookmarkletDragLabel: 'Синхронизировать Must-Play',
    bookmarkletDragHint: 'Перетащите ссылку на панель закладок и нажмите её на вкладке Finished в YGP.',
    bookmarkletCopyCode: 'Копировать код букмарклета',
    bookmarkletCodeCopied: 'Код скопирован! Создайте закладку и вставьте его в поле URL.',
    bookmarkletMobileHint: 'На телефоне удобнее использовать вкладку «Вставить список / бэкап».',
    recompTabIntro: 'Импортирует игры со значками Beaten и Mastered из RecompLauncher / RecompAchievements.',
    recompSyncProfile: 'Синхронизировать профиль',
    backupTabIntro: 'Вставьте список пройденных игр (по одной в строке или через запятую) для сопоставления с каталогом:',
    backupPasteBtn: 'Отметить список как пройденный',
    backupDownload: 'Скачать JSON-бэкап',
    backupRestore: 'Восстановить JSON',
    backupEmptyError: 'Вставьте хотя бы одно название игры (по одной в строке).',
    backupProcessed: (count) =>
      `Обработано строк: ${count}. Список сопоставлен с каталогом.`,
    backupInvalidFile: 'Неверный файл резервной копии.',
    backupRestoredOk: 'Резервная копия успешно восстановлена!',
    resultsHeader: 'Результаты синхронизации',
    resultsOk: (count) => `Успешно: ${count}`,
    resultsError: (count) => `Ошибки: ${count}`,
    resultOwned: (count) => `В библиотеке из рейтинга: ${count}`,
    resultImported: (count) =>
      `Импортировано ${count}\u00A0${pluralRu(count, 'игра', 'игры', 'игр')}`,
    resultEmptyOwned: 'Подключено, но игры из рейтинга не найдены в библиотеке',
    resultEmptyBeaten: 'Подключено, но пройденные игры не найдены',
    networkError: 'Ошибка сети',
    serverConnError: 'Ошибка соединения с сервером синхронизации. Попробуйте снова.',
    extTimeoutYgp: 'Истекло время ожидания ответа от расширения.',
    extTimeoutExophase: 'Истекло время ожидания ответа от расширения для Exophase.',
    ygpReadError: 'Не удалось прочитать профиль YGP через расширение.',
    placeholders: {
      ygp: 'Имя пользователя или https://yourgamerprofile.com/profile',
      exophase: 'https://www.exophase.com/user/profile/',
      steam: 'SteamID64, логин или steamcommunity.com/id/profile',
      ra: 'Логин или retroachievements.org/user/profile',
      recomp: 'Логин или recompachievements.org/account/profile',
      xbox: 'Например: HunterBr#1991',
      paste: 'Например:\nThe Legend of Zelda: Ocarina of Time\nElden Ring\nChrono Trigger',
    },
    ariaLabels: {
      ygp: 'Имя пользователя или ссылка Your Gamer Profile',
      exophase: 'Ссылка на профиль Exophase',
      steam: 'SteamID64, логин или ссылка Steam',
      ra: 'Логин или ссылка RetroAchievements',
      recomp: 'Логин или ссылка RecompAchievements',
      xbox: 'Тег игрока Xbox',
      paste: 'Список пройденных игр',
    },
    review: {
      title: (sources) => `Итоги синхронизации (${sources})`,
      received: (total, matched) =>
        `Получено названий: ${total}. Автоматически отмечено как пройденные: ${matched}.`,
      ownedNote: (count) => ` Из рейтинга в вашей библиотеке Steam: ${count} (метка «В библиотеке»).`,
      demotedNote: (count) =>
        count === 1
          ? 'Одна игра была отмечена пройденной только по времени и возвращена в «В библиотеке». Подтвердите те, что действительно прошли.'
          : `Игры (${count}), отмеченные только по времени, возвращены в «В библиотеке». Подтвердите те, что действительно прошли.`,
      askTitle: (count) => `Вы прошли эти игры? (${count})`,
      confirmAll: 'Подтвердить все',
      playedVsMain: (played, main) => `Вы наиграли ${played}\u00A0ч; сюжет занимает ${main}\u00A0ч`,
      confidence: (pct) => `Уверенность: ${pct}%`,
      confirm: 'Подтвердить',
      ignore: 'Пропустить',
      done: 'Готово',
      toastSteamOwned: (count) =>
        `Steam: в вашей библиотеке ${count}\u00A0${pluralRu(count, 'игра', 'игры', 'игр')} из рейтинга.`,
      toastMatched: (src, count) =>
        `Синхронизация (${src}): распознано ${count}\u00A0${pluralRu(count, 'игра', 'игры', 'игр')}!`,
    },
  },
  roulette: {
    title: 'Рулетка Must-Play',
    modeGroupAria: 'Критерий отбора',
    scopeAria: 'Диапазон рейтинга',
    scopeAll: 'Все из фильтра',
    scope100: 'Только Топ-100',
    scope50: 'Только Топ-50',
    emptyPool: 'В этом диапазоне и фильтре нет непройденных игр.',
    drawingFrom: (count, modeLabel) =>
      `Выбор среди ${count}\u00A0${pluralRu(count, 'непройденной игры', 'непройденных игр', 'непройденных игр')} (${modeLabel}).`,
    spinning: 'Вращается...',
    pickedBadge: (rank, modeLabel) => `Выпало · №${rank} (${modeLabel})`,
    mainStoryLabel: (hours) => `Основной сюжет: ~${hours}\u00A0ч`,
    whereToPlay: 'Где играть / купить / эмуляторы:',
    spinAgain: 'Крутить снова',
    spinningBtn: 'Выбираем...',
    viewSheet: 'Открыть карточку',
    modeCombined: 'Средняя (вместе)',
    modeCritics: 'Только критики',
    modeUsers: 'Только игроки',
  },
  feedbackModal: {
    title: 'Обратная связь',
    introBefore: 'Нашли ошибку, неработающий трейлер или отсутствующую игру, либо есть предложение? Напишите ниже или ',
    introLink: 'создайте issue на GitHub',
    subject: 'Тема',
    message: 'Сообщение',
    messagePlaceholder: 'Опишите проблему или вашу идею...',
    contact: 'Discord или e-mail (необязательно)',
    contactPlaceholder: 'Например: @user в Discord',
    send: 'Отправить',
    sending: 'Отправка...',
    tooShort: 'Введите не менее 5 символов.',
    sendError: 'Не удалось отправить сообщение.',
    connError: 'Ошибка соединения при отправке.',
    sentOk: 'Сообщение отправлено! Спасибо за помощь в улучшении Must-Play Hub.',
    categories: [
      'Предложение функции',
      'Сообщить об ошибке',
      'Недостающая игра или устаревшая оценка',
      'Сломанный трейлер или новая рекомпиляция',
      'Другое',
    ],
  },
  stats: {
    dialogAria: 'Личная статистика',
    title: 'Личная статистика',
    beatenCatalog: 'Пройдено (каталог)',
    ofTotal: (total) => `из ${total}`,
    hoursCompleted: 'Пройдено часов',
    avgRating: 'Ваша средняя оценка',
    ratedGames: (count) => `Оценено: ${count}`,
    byDecade: 'Прогресс по десятилетиям',
    d1990s: '1990-е и ранее',
    topGenres: 'Любимые жанры (пройдено)',
    emptyGenres: 'Отметьте или синхронизируйте пройденные игры, чтобы увидеть любимые жанры.',
    bySource: 'Источники пройденных игр',
    topRated: 'Ваши самые высокие оценки',
    importedList: 'Импортированный список',
  },
  releases: {
    sectionAria: 'Радар крупных релизов',
    title: 'Радар крупных релизов',
    intro:
      'Самые ожидаемые новинки для ПК и консолей чётко отделены от высоко оценённых игр, вышедших за последние 12 месяцев (Metacritic 82+).',
    tabAll: (n) => `Все (${n})`,
    tabUpcoming: (n) => `Скоро (${n})`,
    tabRecent: (n) => `Уже вышли (${n})`,
    tabWatchlist: (n) => `Отслеживаемые (${n})`,
    sectionReleasedTitle: (year) => `Уже вышли · ${year}`,
    sectionReleasedSub: 'Вышли за последние 12 месяцев — уже можно играть',
    sectionUpcomingTitle: 'Скоро выйдут',
    sectionUpcomingSub: 'Ещё не вышли — самые ожидаемые на ПК и консолях',
    badgeReleasedYear: (year) => `Уже вышла · ${year}`,
    badgeReleasedToday: (year) => `Вышла сегодня · ${year}`,
    badgeReleased: 'Уже вышла',
    badgeUpcomingLabel: (label) => `Скоро · ${label}`,
    statusReleasedNote: (year) => (year ? `Вышла в ${year} · Уже доступна` : 'Уже вышла · Доступна'),
    statusUpcomingNote: (label) => `Ожидается: ${label}`,
    hideBeaten: 'Скрыть пройденные',
    searchPlaceholder: 'Поиск релиза, студии, жанра...',
    searchAria: 'Поиск релизов',
    platformAria: 'Фильтр релизов по платформе',
    emptyWatchlist:
      'Список отслеживаемых пуст. Откройте все релизы и нажмите значок закладки, чтобы следить за играми здесь.',
    browseAll: (n) => `Смотреть все релизы (${n})`,
    emptyFilter: 'По текущим фильтрам релизы не найдены.',
    watch: 'Отслеживать',
    watching: 'В списке',
    inWatchlist: 'В отслеживаемых',
    addToWatchlist: 'Отслеживать',
    markBeatenTitle: 'Отметить как пройденную',
    releasePrefix: (f) => `Выход: ${f}`,
    countdownInDays: (d) => `Через ${d}\u00A0${pluralRu(d, 'день', 'дня', 'дней')}`,
    countdownToday: 'Выходит сегодня!',
    countdownAgo: (d) => `Вышла ${d}\u00A0дн. назад`,
    comingSoon: 'Скоро',
    studioLabel: 'Студия',
    genreLabel: 'Жанр',
    trailerLabel: 'Смотреть трейлер',
  },
  timelines: {
    sectionAria: 'Хронология игровых франшиз',
    title: 'Хронологический порядок франшиз',
    intro:
      'Канонический порядок событий (не дата выхода): игры, DLC, фильмы, сериалы, аниме, книги, комиксы, манга и аудиопостановки, со ссылками, эмуляторами, ПК-рекомпиляциями и RetroAchievements.',
    franchisesCount: (n) => `${n}\u00A0${pluralRu(n, 'франшиза', 'франшизы', 'франшиз')}`,
    entriesCount: (n) => `${n}\u00A0${pluralRu(n, 'произведение', 'произведения', 'произведений')}`,
    canonicalEntries: (n) => `${n}\u00A0${pluralRu(n, 'каноническое произведение', 'канонических произведения', 'канонических произведений')}`,
    completedCount: (d, total) => `Завершено: ${d} / ${total}`,
    searchFranchisePlaceholder: 'Поиск франшизы, игры, фильма, книги или манги...',
    searchFranchiseAria: 'Поиск франшизы или произведения',
    sortAria: 'Сортировка франшиз',
    sortAlpha: 'Порядок: А – Я',
    sortEntries: 'По количеству записей',
    sortProgress: 'По прогрессу',
    emptyFranchise: 'По вашему запросу франшизы не найдены.',
    allFranchises: 'Все франшизы',
    switchFranchiseAria: 'Сменить франшизу',
    yourProgress: 'Ваш прогресс',
    progressHint:
      'Пройденные игры из синхронизированного бэклога отмечаются автоматически. Нажмите на любой пункт, чтобы отметить книгу, фильм, мангу или игру.',
    tabAll: (n) => `Всё (${n})`,
    tabGames: (n) => `Игры и DLC (${n})`,
    tabScreen: (n) => `Фильмы / Сериалы / Аниме (${n})`,
    tabReading: (n) => `Книги / Комиксы / Манга (${n})`,
    hideCompleted: 'Скрыть завершённые',
    filterEntriesPlaceholder: 'Фильтр по названию, году, платформе, эмулятору или ветке...',
    filterEntriesAria: 'Фильтр записей франшизы',
    emptyEntries: 'По текущим фильтрам ничего не найдено.',
    markDone: 'Отметить',
    markedDone: 'Завершено',
    syncedRemove: 'Пройдено (Синхр.) · Убрать',
    markDoneTitle: 'Отметить как завершённое',
    unmarkDoneTitle: 'Нажмите, чтобы снять отметку',
    statusLabel: 'Статус',
    officialPlatforms: 'Официальные платформы',
    emulatorsPcPorts: 'Эмуляторы / ПК-порты',
    noteLabel: 'Примечание',
    emulatorsShort: 'Эмуляторы:',
    referenceShort: 'Справка:',
    recompRaShort: 'Рекомпиляция / RA:',
    rankedBadge: (rank) => `В рейтинге №${rank} · Карточка`,
    storeGames: 'Где купить:',
    storeScreen: 'Где смотреть:',
    storeReading: 'Где купить / читать:',
    storeOther: 'Где найти:',
    mediaLabels: {
      game: 'Игра',
      dlc: 'DLC / Дополнение',
      movie: 'Фильм',
      series: 'Сериал',
      anime: 'Аниме',
      book: 'Книга',
      comic: 'Комикс',
      manga: 'Манга',
      other: 'Аудио / Спектакль / Экстра',
    },
  },
  shareCard: {
    title: 'Карточка прогресса (PNG)',
    nameLabel: 'Ваше имя или ник (необязательно):',
    namePlaceholder: 'Например: Hunter',
    previewAlt: 'Предпросмотр карточки прогресса',
    copyImage: 'Копировать изображение',
    imageCopied: 'Скопировано!',
    downloadPng: 'Скачать PNG',
  },
};

export function getTranslations(lang: Language): Translations {
  if (lang === 'en') return EN;
  if (lang === 'ru') return RU;
  return PT_BR;
}
