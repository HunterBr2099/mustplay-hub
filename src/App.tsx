import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowUp, Link as LinkIcon, X } from 'lucide-react';
import { FilterBar } from './components/FilterBar';
import { GameCard } from './components/GameCard';
import { GameGridCard } from './components/GameGridCard';
import { GameRow } from './components/GameRow';
import { HowItWorks } from './components/HowItWorks';
import { Modal } from './components/Modal';
import { NotFoundView } from './components/NotFoundView';
import { Podium } from './components/Podium';
import { RankingHeading } from './components/RankingHeading';
import type { CoopCatalogData } from './components/CoopView';
import { setGlobalAwardsIndex, type AwardsCatalog } from './lib/awards';
import type { ReleasesData } from './components/ReleasesView';
import { SiteHeader, type SiteSection } from './components/SiteHeader';
import { Spotlight } from './components/Spotlight';
import type { TimelinesData } from './components/TimelinesView';
import { readSyncPayloadFromHash } from './lib/bookmarklet';
import { getFeatureFlags } from './lib/flags';
import { buildSiteTheme, gameTone, onTone, type GameArtMap } from './lib/gameArt';
import { getGenreIds, isGenreId, listGenres } from './lib/genres';
import { detectInitialLanguage, formatHoursCompact, formatScore, getTranslations, type Language } from './lib/i18n';
import {
  expandCanonicalAliases,
  isAmbiguousRebootTitle,
  isMultiGameCollectionTitle,
  matchExternalTitles,
  mergeSyncReports,
  normalizeTitle,
} from './lib/matching';
import {
  MOTION,
  runThemeTransition,
  useExitPresence,
  useFlipList,
  usePointerGlow,
  useRetainedValue,
  useScrollProgress,
  useScrollReveal,
} from './lib/motion';

const loadReleasesView = () =>
  import('./components/ReleasesView').then((m) => ({ default: m.ReleasesView }));
const loadTimelinesView = () =>
  import('./components/TimelinesView').then((m) => ({ default: m.TimelinesView }));
const loadCoopView = () =>
  import('./components/CoopView').then((m) => ({ default: m.CoopView }));
const loadAwardsView = () =>
  import('./components/AwardsView').then((m) => ({ default: m.AwardsView }));
const loadFreeGamesView = () =>
  import('./components/FreeGamesView').then((m) => ({ default: m.FreeGamesView }));
const loadSyncModal = () => import('./components/SyncModal').then((m) => ({ default: m.SyncModal }));
const loadRandomRouletteModal = () =>
  import('./components/RandomRouletteModal').then((m) => ({ default: m.RandomRouletteModal }));
const loadFeedbackModal = () =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }));
const loadPersonalStatsModal = () =>
  import('./components/PersonalStatsModal').then((m) => ({ default: m.PersonalStatsModal }));
const loadShareCardModal = () =>
  import('./components/ShareCardModal').then((m) => ({ default: m.ShareCardModal }));
const loadMatchReviewDrawer = () =>
  import('./components/MatchReviewDrawer').then((m) => ({ default: m.MatchReviewDrawer }));

const ReleasesView = lazy(loadReleasesView);
const TimelinesView = lazy(loadTimelinesView);
const CoopView = lazy(loadCoopView);
const AwardsView = lazy(loadAwardsView);
const FreeGamesView = lazy(loadFreeGamesView);
const SyncModal = lazy(loadSyncModal);
const RandomRouletteModal = lazy(loadRandomRouletteModal);
const FeedbackModal = lazy(loadFeedbackModal);
const PersonalStatsModal = lazy(loadPersonalStatsModal);
const ShareCardModal = lazy(loadShareCardModal);
const MatchReviewDrawer = lazy(loadMatchReviewDrawer);

const SECTION_ORDER: Record<SiteSection, number> = {
  ranking: 0,
  releases: 1,
  timelines: 2,
  coop: 3,
  awards: 4,
  free: 5,
};
import { filterRankedGames, isLimitedToTop100, mergeGameVersions, sortGamesByMode, type RankedGame } from './lib/ranking';
import { buildRouteUrl, parseRoute, type AppRoute } from './lib/router';
import { applySteamLibrary, type SteamLibraryPayload } from './lib/steamLibrary';
import { buildSpotlight, pickAnother, type SpotlightSlotId } from './lib/spotlight';
import { loadUserState, saveUserState, setGameReviewInState, setGameStatusInState } from './lib/storage';
import type {
  BackupExtras,
  CatalogData,
  CatalogGame,
  FilterState,
  GameStatus,
  ImportedBackup,
  SyncMatchCandidate,
  SyncMatchReport,
  SyncSource,
  UserState,
} from './types/catalog';

const DEFAULT_FILTERS: FilterState = {
  rankingMode: 'combined',
  sortBy: 'score',
  decade: 'all',
  topLimit: 100,
  search: '',
  genre: 'all',
  platform: 'all',
  maxHours: null,
  onlyRecomp: false,
  onlyPtBr: false,
  onlyOfficialMustPlay: false,
  hideCompleted: true,
  hideHidden: true,
  statusFilter: 'all',
};

const PAGE_SIZE = 30;
const PODIUM_SIZE = 3;
const FILTERS_STORAGE_KEY = 'mustplay_hub_filters_v2';
const CYRILLIC_FONT_LINK_ID = 'mustplay-cyrillic-fonts';
const CYRILLIC_FONT_URL =
  'https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;600;700&family=Unbounded:wght@800&display=swap&subset=cyrillic';

/** Sem busca nem filtros: é quando o pódio do top 3 aparece. */
function isBrowsing(f: FilterState): boolean {
  return (
    !f.search.trim() &&
    f.genre === 'all' &&
    f.platform === 'all' &&
    f.maxHours === null &&
    (f.decade ?? 'all') === 'all' &&
    (f.sortBy ?? 'score') === 'score' &&
    f.statusFilter === 'all' &&
    !f.onlyRecomp &&
    !f.onlyPtBr &&
    !f.onlyOwned &&
    !f.onlyOfficialMustPlay
  );
}

function hasSecondaryFilter(f: FilterState): boolean {
  return (
    f.genre !== 'all' ||
    f.platform !== 'all' ||
    f.maxHours !== null ||
    (f.decade ?? 'all') !== 'all' ||
    f.statusFilter !== 'all' ||
    f.onlyRecomp ||
    Boolean(f.onlyPtBr) ||
    f.onlyOfficialMustPlay
  );
}

function loadSavedFilters(): FilterState {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const saved = { ...DEFAULT_FILTERS, ...(JSON.parse(raw) as Partial<FilterState>) };
    if (saved.genre !== 'all' && !isGenreId(saved.genre)) saved.genre = getGenreIds(saved.genre)[0];
    return saved;
  } catch {
    return DEFAULT_FILTERS;
  }
}

function applySiteThemeVars(
  artMap: GameArtMap | null,
  gameId: string | undefined,
  scheme: 'dark' | 'light',
) {
  if (!artMap) return;
  const colors = buildSiteTheme(gameId ? artMap[gameId] : undefined, scheme);
  const root = document.documentElement;
  root.style.setProperty('--bg', colors.bg);
  root.style.setProperty('--surface', colors.surface);
  root.style.setProperty('--surface-2', colors.surface2);
  root.style.setProperty('--surface-3', colors.surface3);
  root.style.setProperty('--border', colors.border);
  root.style.setProperty('--border-strong', colors.borderStrong);
  root.style.setProperty('--text', colors.text);
  root.style.setProperty('--muted', colors.muted);
  root.style.setProperty('--accent', colors.accent);
  root.style.setProperty('--on-accent', colors.onAccent);
  root.style.setProperty('--hero-bg', colors.heroBg);
  root.style.setProperty('--hero-accent', colors.heroAccent);
  root.style.setProperty('--on-tone', onTone(scheme));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
}

export function App() {
  const flags = useMemo(() => getFeatureFlags(), []);
  const initialRoute = useMemo<AppRoute>(() => {
    if (!flags.urlRouting || typeof window === 'undefined') return { kind: 'ranking' };
    return parseRoute(window.location.pathname);
  }, [flags.urlRouting]);

  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [userState, setUserState] = useState<UserState>(() => loadUserState());
  const userStateRef = useRef(userState);
  userStateRef.current = userState;
  const [filters, setFilters] = useState<FilterState>(() => loadSavedFilters());
  const [art, setArt] = useState<GameArtMap | null>(null);
  const [spotlightId, setSpotlightId] = useState<SpotlightSlotId>('now');
  const [spotlightPicks, setSpotlightPicks] = useState<Partial<Record<SpotlightSlotId, string>>>({});
  const [justBeaten, setJustBeaten] = useState<string[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [loadMoreEl, setLoadMoreEl] = useState<HTMLDivElement | null>(null);
  const [rankingContainerEl, setRankingContainerEl] = useState<HTMLElement | null>(null);
  const [navDirection, setNavDirection] = useState<'right' | 'left' | 'neutral'>('neutral');
  const [loadedModals, setLoadedModals] = useState({
    sync: false,
    stats: false,
    roulette: false,
    feedback: false,
    shareCard: false,
    reviewDrawer: false,
  });
  const mainRef = useRef<HTMLElement | null>(null);
  const toastRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const rankingGlow = usePointerGlow();
  const [syncOpen, setSyncOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [syncReport, setSyncReport] = useState<SyncMatchReport | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('mustplay_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  });
  const [lang, setLang] = useState<Language>(() => detectInitialLanguage());
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('mustplay_view_mode') as 'list' | 'grid') || 'list';
  });
  const [activeSection, setActiveSection] = useState<SiteSection>(() => {
    if (initialRoute.kind === 'releases') return 'releases';
    if (initialRoute.kind === 'timelines') return 'timelines';
    if (initialRoute.kind === 'coop') return 'coop';
    if (initialRoute.kind === 'awards') return 'awards';
    if (initialRoute.kind === 'free') return 'free';
    return 'ranking';
  });
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string | null>(() =>
    initialRoute.kind === 'timelines' ? (initialRoute.franchiseId ?? null) : null,
  );
  const [notFoundPath, setNotFoundPath] = useState<string | null>(() =>
    initialRoute.kind === 'not-found' ? initialRoute.path : null,
  );
  const [pendingGameId, setPendingGameId] = useState<string | null>(() =>
    initialRoute.kind === 'game' ? initialRoute.gameId : null,
  );
  const [releasesData, setReleasesData] = useState<ReleasesData | null>(null);
  const [releasesError, setReleasesError] = useState(false);
  const [releasesAttempt, setReleasesAttempt] = useState(0);
  const [timelinesData, setTimelinesData] = useState<TimelinesData | null>(null);
  const [timelinesError, setTimelinesError] = useState(false);
  const [timelinesAttempt, setTimelinesAttempt] = useState(0);
  const [coopData, setCoopData] = useState<CoopCatalogData | null>(null);
  const [awardsData, setAwardsData] = useState<AwardsCatalog | null>(null);
  const [awardsLoading, setAwardsLoading] = useState(true);
  const [timelineDoneIds, setTimelineDoneIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mustplay_timeline_done_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [timelineDismissedIds, setTimelineDismissedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mustplay_timeline_dismissed_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mustplay_watchlist_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [completedReleaseIds, setCompletedReleaseIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mustplay_completed_releases_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [detailGame, setDetailGame] = useState<{ game: CatalogGame; rank: number } | null>(null);
  const { showTop: showScrollTop, progress: scrollProgress } = useScrollProgress(450);
  const scrollTopPresence = useExitPresence(showScrollTop, MOTION.exitFast);
  const toastPresence = useExitPresence(Boolean(toast), MOTION.exitFast);
  const displayedToast = useRetainedValue(toast, toastPresence.mounted);
  const t = getTranslations(lang);

  const navigate = useCallback(
    (route: AppRoute, replace = false) => {
      if (!flags.urlRouting) return;
      const targetUrl = buildRouteUrl(route, lang, window.location.hash);
      const currentUrl = `${window.location.pathname}${window.location.search}${
        window.location.hash.startsWith('#sync=') ? window.location.hash : ''
      }`;
      if (targetUrl === currentUrl) return;
      if (replace) {
        window.history.replaceState(null, '', targetUrl);
      } else {
        window.history.pushState(null, '', targetUrl);
      }
    },
    [flags.urlRouting, lang],
  );

  // Carrega fontes cirílicas sob demanda apenas quando RU está ativo (0 KB extras para PT/EN)
  useEffect(() => {
    if (lang !== 'ru') return;
    if (document.getElementById(CYRILLIC_FONT_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = CYRILLIC_FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = CYRILLIC_FONT_URL;
    document.head.appendChild(link);
  }, [lang]);

  useEffect(() => {
    let active = true;
    fetch(`/data/awards.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<AwardsCatalog>) : null))
      .then((data) => {
        if (active && data) {
          setGlobalAwardsIndex(data.items);
          setAwardsData(data);
        }
      })
      .catch(() => {
        // Optional awards data
      })
      .finally(() => {
        if (active) setAwardsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeSection !== 'coop' || coopData) return;
    let active = true;
    fetch(`/data/coop.json?v=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<CoopCatalogData>) : null))
      .then((data) => {
        if (active && data) setCoopData(data);
      })
      .catch(() => {
        // Optional co-op data
      });
    return () => {
      active = false;
    };
  }, [activeSection, coopData]);

  // Exibe toast na top-layer quando suportado (acima de <dialog>)
  useEffect(() => {
    const el = toastRef.current;
    if (!el || !toastPresence.mounted) return;
    if (typeof (el as HTMLElement & { showPopover?: () => void }).showPopover === 'function') {
      try {
        (el as HTMLElement & { showPopover: () => void }).showPopover();
      } catch {
        // Ignora se já aberto
      }
    }
  }, [toastPresence.mounted, displayedToast]);

  useEffect(() => {
    localStorage.setItem('mustplay_view_mode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem('mustplay_watchlist_v1', JSON.stringify(watchlist));
    } catch {
      // Ignore storage errors
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem('mustplay_completed_releases_v1', JSON.stringify(completedReleaseIds));
    } catch {
      // Ignore storage errors
    }
  }, [completedReleaseIds]);

  useEffect(() => {
    try {
      localStorage.setItem('mustplay_timeline_done_v1', JSON.stringify(timelineDoneIds));
    } catch {
      // Ignore storage errors
    }
  }, [timelineDoneIds]);

  useEffect(() => {
    try {
      localStorage.setItem('mustplay_timeline_dismissed_v1', JSON.stringify(timelineDismissedIds));
    } catch {
      // Ignore storage errors
    }
  }, [timelineDismissedIds]);

  const completedTitleKeys = useMemo(() => {
    const keys = new Set<string>();
    const addKey = (raw: string) => {
      const n = normalizeTitle(raw);
      if (!n) return;
      for (const alias of expandCanonicalAliases(n)) {
        keys.add(alias);
      }
    };

    if (catalog) {
      for (const g of catalog.games) {
        const entry = userState.entries[g.id];
        if (entry?.status === 'completed') {
          addKey(g.title);
          if (entry.matchedTitle && !isMultiGameCollectionTitle(entry.matchedTitle)) {
            addKey(entry.matchedTitle);
          }
        }
      }
    }
    const syncedTitles = [...(userState.syncedTitles ?? []), ...Object.values(userState.syncedBySource ?? {}).flat()];
    for (const rawTitle of syncedTitles) {
      if (isMultiGameCollectionTitle(rawTitle) || isAmbiguousRebootTitle(rawTitle)) continue;
      addKey(rawTitle);
    }
    return keys;
  }, [catalog, userState.entries, userState.syncedTitles, userState.syncedBySource]);

  useEffect(() => {
    let active = true;
    fetch(`/data/game-art.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<GameArtMap>) : {}))
      .catch(() => ({}))
      .then((data) => {
        if (active) setArt(data);
      });
    return () => {
      active = false;
    };
  }, []);

  // Lazy-load de releases.json apenas quando a seção Lançamentos é aberta
  useEffect(() => {
    if (activeSection !== 'releases' || releasesData) return;
    let active = true;
    setReleasesError(false);
    fetch(`/data/releases.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<ReleasesData>;
      })
      .then((data) => {
        if (active) setReleasesData(data);
      })
      .catch(() => {
        if (active) setReleasesError(true);
      });
    return () => {
      active = false;
    };
  }, [activeSection, releasesData, releasesAttempt]);

  // Lazy-load de timelines.json apenas quando a seção Cronologia é aberta
  useEffect(() => {
    if (activeSection !== 'timelines' || timelinesData) return;
    let active = true;
    setTimelinesError(false);
    fetch(`/data/timelines.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<TimelinesData>;
      })
      .then((data) => {
        if (active) setTimelinesData(data);
      })
      .catch(() => {
        if (active) setTimelinesError(true);
      });
    return () => {
      active = false;
    };
  }, [activeSection, timelinesData, timelinesAttempt]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('mustplay_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('mustplay_lang', lang);
  }, [lang]);

  useEffect(() => {
    saveUserState(userState);
  }, [userState]);

  useEffect(() => {
    try {
      localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // Ignore storage errors
    }
  }, [filters]);

  useEffect(() => {
    let active = true;
    fetch(`/data/catalog-list.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<CatalogData>;
      })
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 4000);
  }

  function handleImportTitles(titles: string[], source: SyncSource) {
    if (!catalog) return;
    const report = matchExternalTitles(titles, catalog.games, source);
    const dismissedSet = new Set(userStateRef.current.dismissedMatches ?? []);
    const existingIds = new Set(Object.keys(userStateRef.current.entries));
    const filteredReport = mergeSyncReports(null, {
      ...report,
      needsReview: report.needsReview.filter(
        (cand) => !dismissedSet.has(cand.gameId) && !existingIds.has(cand.gameId),
      ),
    });

    setUserState((prev) => {
      let next = prev;
      for (const m of report.autoMatched) {
        const existing = next.entries[m.gameId];
        if (!existing || existing.source !== 'manual') {
          next = setGameStatusInState(next, m.gameId, 'completed', source, m.externalTitle);
        }
      }
      const mergedSynced = Array.from(
        new Set([...(next.syncedBySource?.[source] ?? []), ...titles.map((title) => title.trim()).filter((title) => title.length >= 2)]),
      );
      return {
        ...next,
        syncedBySource: { ...next.syncedBySource, [source]: mergedSynced },
        lastSyncAt: { ...(next.lastSyncAt ?? {}), [source]: new Date().toISOString() },
      };
    });

    openReport(filteredReport);
  }

  function handleImportSteam(payload: SteamLibraryPayload): number {
    if (!catalog) return 0;
    const { report } = applySteamLibrary(payload, catalog.games, userStateRef.current);
    setUserState((prev) => ({
      ...applySteamLibrary(payload, catalog.games, prev).state,
      lastSyncAt: { ...(prev.lastSyncAt ?? {}), steam: new Date().toISOString() },
    }));
    openReport(report);
    return report.ownedCount ?? 0;
  }

  function openReport(filteredReport: SyncMatchReport) {
    const { source } = filteredReport;
    const hasReview = filteredReport.needsReview.length > 0;
    setSyncReport((prev) => (prev || hasReview ? mergeSyncReports(prev, filteredReport) : null));

    if (hasReview) {
      setSyncOpen(false);
    } else if (source === 'steam' && filteredReport.ownedCount !== undefined) {
      showToast(t.sync.review.toastSteamOwned(filteredReport.ownedCount));
    } else {
      showToast(t.sync.review.toastMatched(source.toUpperCase(), filteredReport.autoMatched.length));
    }
  }

  // Lê payload enviado pelo Bookmarklet (#sync=...)
  useEffect(() => {
    if (!catalog) return;
    const payload = readSyncPayloadFromHash(window.location.hash);
    if (!payload) return;
    handleImportTitles(payload.titles, payload.source);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  const genres = useMemo(() => (catalog ? listGenres(catalog.games, lang) : []), [catalog, lang]);

  const rankedAll = useMemo(() => {
    if (!catalog) return [];
    const baseGames = mergeGameVersions(catalog.games, filters.rankingMode);
    return sortGamesByMode(baseGames, filters.rankingMode);
  }, [catalog, filters.rankingMode]);

  const rankedByNormTitle = useMemo(() => {
    const map = new Map<string, RankedGame>();
    for (const r of rankedAll) {
      const k = normalizeTitle(r.game.title);
      if (k && !map.has(k)) map.set(k, r);
    }
    return map;
  }, [rankedAll]);

  // Abre deep-link /game/:id assim que o catálogo carregar
  useEffect(() => {
    if (!pendingGameId || rankedAll.length === 0) return;
    const match = rankedAll.find(
      (r) => r.game.id === pendingGameId || (r.game.mergedIds ?? []).includes(pendingGameId),
    );
    if (match) {
      setDetailGame({ game: match.game, rank: match.rank });
      setNotFoundPath(null);
    } else {
      setNotFoundPath(`/game/${pendingGameId}`);
    }
    setPendingGameId(null);
  }, [pendingGameId, rankedAll]);

  // Sincroniza botão Voltar / Avançar do navegador
  useEffect(() => {
    if (!flags.urlRouting) return;
    const onPopState = () => {
      const route = parseRoute(window.location.pathname);
      if (route.kind === 'not-found') {
        setNotFoundPath(route.path);
        setDetailGame(null);
        return;
      }
      setNotFoundPath(null);
      if (route.kind === 'ranking') {
        setActiveSection('ranking');
        setSelectedFranchiseId(null);
        setDetailGame(null);
      } else if (route.kind === 'releases') {
        setActiveSection('releases');
        setDetailGame(null);
      } else if (route.kind === 'timelines') {
        setActiveSection('timelines');
        setSelectedFranchiseId(route.franchiseId ?? null);
        setDetailGame(null);
      } else if (route.kind === 'game') {
        setActiveSection('ranking');
        const match = rankedAll.find(
          (r) => r.game.id === route.gameId || (r.game.mergedIds ?? []).includes(route.gameId),
        );
        if (match) setDetailGame({ game: match.game, rank: match.rank });
        else setNotFoundPath(`/game/${route.gameId}`);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [flags.urlRouting, rankedAll]);

  // Atualiza <title> e <meta description> por rota e idioma
  useEffect(() => {
    let title = t.meta.rankingTitle;
    let desc = t.meta.rankingDesc;
    if (notFoundPath) {
      title = t.meta.notFoundTitle;
    } else if (detailGame) {
      title = `${detailGame.game.title} | Must-Play Hub`;
      desc = t.meta.rankingDesc;
    } else if (activeSection === 'releases') {
      title = t.meta.releasesTitle;
      desc = t.meta.releasesDesc;
    } else if (activeSection === 'timelines') {
      const franchise = timelinesData?.franchises.find((f) => f.id === selectedFranchiseId);
      title = franchise ? `${franchise.name} — ${t.navTimelines} | Must-Play Hub` : t.meta.timelinesTitle;
      desc = t.meta.timelinesDesc;
    }
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
  }, [t, notFoundPath, detailGame, activeSection, timelinesData, selectedFranchiseId]);

  const deferredFilters = useDeferredValue(filters);

  const filteredGames = useMemo(() => {
    if (justBeaten.length === 0 || deferredFilters.statusFilter !== 'all') {
      return filterRankedGames(rankedAll, deferredFilters, userState);
    }
    const entries = { ...userState.entries };
    for (const id of justBeaten) delete entries[id];
    return filterRankedGames(rankedAll, deferredFilters, { ...userState, entries });
  }, [rankedAll, deferredFilters, userState, justBeaten]);

  const spotlight = useMemo(
    () => buildSpotlight(rankedAll, userState, art ?? {}, spotlightPicks),
    [rankedAll, userState, art, spotlightPicks],
  );
  const activeSpotlight = spotlight.find((slot) => slot.id === spotlightId) ?? spotlight[0];
  const spotlightGameId = activeSpotlight?.item.game.id;

  // O jogo em destaque dá as cores do site inteiro
  useEffect(() => {
    applySiteThemeVars(art, spotlightGameId, theme);
  }, [art, spotlightGameId, theme]);

  useScrollReveal(mainRef, [notFoundPath, activeSection, selectedFranchiseId, Boolean(catalog)]);

  const tones = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const [id, gameArt] of Object.entries(art ?? {})) map.set(id, gameTone(gameArt, theme));
    return map;
  }, [art, theme]);

  const showFilteredPodium =
    !notFoundPath &&
    !deferredFilters.search.trim() &&
    deferredFilters.statusFilter === 'all' &&
    filteredGames.length >= PODIUM_SIZE;
  const podium = useMemo(
    () =>
      notFoundPath
        ? []
        : isBrowsing(deferredFilters)
          ? rankedAll.slice(0, PODIUM_SIZE)
          : showFilteredPodium
            ? filteredGames.slice(0, PODIUM_SIZE)
            : [],
    [notFoundPath, deferredFilters, rankedAll, showFilteredPodium, filteredGames],
  );
  const listedGames = useMemo(() => {
    const podiumIds = new Set(podium.map((r) => r.game.id));
    return filteredGames.filter((r) => !podiumIds.has(r.game.id));
  }, [filteredGames, podium]);

  const topFlipKey = useMemo(
    () =>
      listedGames
        .slice(0, 16)
        .map((r) => r.game.id)
        .join('|'),
    [listedGames],
  );
  useFlipList(rankingContainerEl, [topFlipKey, viewMode], 16);

  const top100Ids = useMemo(() => new Set(rankedAll.slice(0, 100).map((r) => r.game.id)), [rankedAll]);

  useEffect(() => {
    if (syncReport) {
      setLoadedModals((prev) => (prev.reviewDrawer ? prev : { ...prev, reviewDrawer: true }));
    }
  }, [syncReport]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    setJustBeaten([]);
  }, [filters]);

  useEffect(() => {
    if (!loadMoreEl || visibleLimit >= listedGames.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((v) => Math.min(listedGames.length, v + PAGE_SIZE));
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(loadMoreEl);
    return () => observer.disconnect();
  }, [loadMoreEl, visibleLimit, listedGames.length]);

  const stats = useMemo(() => {
    if (!catalog) return { completed: 0, completedHours: 0 };
    let completed = 0;
    let completedHours = 0;
    for (const g of catalog.games) {
      const st = userState.entries[g.id]?.status;
      if (st === 'completed') {
        completed++;
        completedHours += g.mainHours ?? 0;
      }
    }
    return { completed, completedHours };
  }, [catalog, userState]);

  const filteredRemainingHours = useMemo(() => {
    let total = 0;
    let hasAny = false;
    for (const { game } of filteredGames) {
      if (userState.entries[game.id]?.status === 'completed') continue;
      if (game.mainHours !== null) {
        total += game.mainHours;
        hasAny = true;
      }
    }
    return hasAny ? total : null;
  }, [filteredGames, userState.entries]);

  const handleSetStatus = useCallback((gameId: string, status: GameStatus) => {
    setUserState((prev) => setGameStatusInState(prev, gameId, status, 'manual'));
    setJustBeaten((prev) =>
      status === 'completed' ? [...prev.filter((id) => id !== gameId), gameId] : prev.filter((id) => id !== gameId),
    );
  }, []);

  const handleSetReview = useCallback((gameId: string, rating: number | null, note: string) => {
    setUserState((prev) => setGameReviewInState(prev, gameId, rating, note));
  }, []);

  function handleApproveReview(cand: SyncMatchCandidate) {
    if (!syncReport) return;
    setUserState((prev) => setGameStatusInState(prev, cand.gameId, 'completed', 'manual', cand.externalTitle));
    setSyncReport((prev) =>
      prev ? { ...prev, needsReview: prev.needsReview.filter((item) => item.gameId !== cand.gameId) } : null,
    );
  }

  function handleApproveAllReviews() {
    if (!syncReport) return;
    const { needsReview } = syncReport;
    setUserState((prev) =>
      needsReview.reduce(
        (state, cand) => setGameStatusInState(state, cand.gameId, 'completed', 'manual', cand.externalTitle),
        prev,
      ),
    );
    setSyncReport((prev) => (prev ? { ...prev, needsReview: [] } : null));
  }

  function handleDismissReview(gameId: string) {
    setUserState((prev) => {
      const cur = prev.dismissedMatches ?? [];
      if (cur.includes(gameId)) return prev;
      return { ...prev, dismissedMatches: [...cur, gameId] };
    });
    setSyncReport((prev) =>
      prev ? { ...prev, needsReview: prev.needsReview.filter((item) => item.gameId !== gameId) } : null,
    );
  }

  const rouletteGamesPool = useMemo(() => filteredGames.map((item) => item.game), [filteredGames]);

  const openGameDetails = useCallback(
    (game: CatalogGame, rank: number) => {
      setDetailGame({ game, rank });
      if (flags.urlRouting && activeSection === 'ranking') {
        navigate({ kind: 'game', gameId: game.id });
      }
    },
    [flags.urlRouting, activeSection, navigate],
  );

  function closeGameDetails() {
    setDetailGame(null);
    if (flags.urlRouting && window.location.pathname.startsWith('/game/')) {
      navigate({ kind: 'ranking' }, true);
    }
  }

  function handleCopyRouteUrl(route: AppRoute) {
    const fullUrl = `${window.location.origin}${buildRouteUrl(route, lang)}`;
    navigator.clipboard.writeText(fullUrl).then(
      () => showToast(t.linkCopied),
      () => showToast(t.linkCopyFailed),
    );
  }

  function handleSaveProfile(platform: keyof UserState['profiles'], value: string) {
    setUserState((prev) => ({
      ...prev,
      profiles: { ...prev.profiles, [platform]: value },
    }));
  }

  const backupExtras: BackupExtras = {
    watchlist,
    completedReleaseIds,
    timelineDoneIds,
    timelineDismissedIds,
  };

  function handleRestoreBackup({ state, extras }: ImportedBackup) {
    setUserState(state);
    if (extras.watchlist) setWatchlist(extras.watchlist);
    if (extras.completedReleaseIds) setCompletedReleaseIds(extras.completedReleaseIds);
    if (extras.timelineDoneIds) setTimelineDoneIds(extras.timelineDoneIds);
    if (extras.timelineDismissedIds) setTimelineDismissedIds(extras.timelineDismissedIds);
    showToast(t.progressRestored);
  }

  const shareCardStats = useMemo(() => {
    const top100 = rankedAll.slice(0, 100);
    const completedTop100Items = top100.filter((r) => userState.entries[r.game.id]?.status === 'completed');
    const toCardGame = ({ game, rank }: RankedGame) => ({
      title: game.title,
      rank,
      coverUrl: game.coverUrl,
      art: art?.[game.id],
    });
    return {
      completedTotal: stats.completed,
      completedTop100: completedTop100Items.length,
      completedHours: stats.completedHours,
      highlights: completedTop100Items.slice(0, 5).map(toCardGame),
      fallbackGame: activeSpotlight && toCardGame(activeSpotlight.item),
      lang,
    };
  }, [rankedAll, userState.entries, stats, art, activeSpotlight, lang]);

  const defaultPlayerName = useMemo(() => {
    const ygp = userState.profiles.ygp || '';
    const m = ygp.match(/yourgamerprofile\.com\/([^/?#]+)/i);
    if (m) return m[1];
    return userState.profiles.xbox || '';
  }, [userState.profiles]);

  function handleCopyMarkdown() {
    const modeLabel =
      filters.rankingMode === 'critics'
        ? t.roulette.modeCritics
        : filters.rankingMode === 'users'
          ? t.roulette.modeUsers
          : t.roulette.modeCombined;
    const slice = filteredGames.slice(0, 100);
    const topLines = slice.map(({ game, rank }) => {
      const meta = game.scores.metascore !== null ? `Metascore ${game.scores.metascore}` : t.markdownNoMeta;
      const usr =
        game.scores.userScore !== null
          ? `${t.scoreUsers} ${formatScore(game.scores.userScore, lang)}`
          : t.markdownNoUser;
      return `${rank}. **${game.title}**${game.year ? ` (${game.year})` : ''} — ${meta} | ${usr}`;
    });
    const text = `${t.markdownTitle(modeLabel, filteredGames.length)}\n\n${topLines.join('\n')}`;
    navigator.clipboard.writeText(text).then(
      () => showToast(t.markdownCopied(slice.length)),
      () => showToast(t.linkCopyFailed),
    );
  }

  const handlePreloadSection = useCallback(
    (target: SiteSection) => {
      if (target === 'releases') {
        void loadReleasesView();
        if (!releasesData) {
          fetch(`/data/releases.json?v=${__BUILD_ID__}`).catch(() => {});
        }
      } else if (target === 'timelines') {
        void loadTimelinesView();
        if (!timelinesData) {
          fetch(`/data/timelines.json?v=${__BUILD_ID__}`).catch(() => {});
        }
      } else if (target === 'coop') {
        void loadCoopView();
      } else if (target === 'awards') {
        void loadAwardsView();
      } else if (target === 'free') {
        void loadFreeGamesView();
      }
    },
    [releasesData, timelinesData],
  );

  function handleChangeSection(next: SiteSection) {
    if (next !== activeSection) {
      setNavDirection(SECTION_ORDER[next] > SECTION_ORDER[activeSection] ? 'right' : 'left');
    } else if (next === 'timelines' && selectedFranchiseId) {
      setNavDirection('left');
    } else {
      setNavDirection('neutral');
    }
    setNotFoundPath(null);
    setDetailGame(null);
    setActiveSection(next);
    if (next !== 'timelines') setSelectedFranchiseId(null);
    navigate(
      next === 'ranking'
        ? { kind: 'ranking' }
        : next === 'releases'
          ? { kind: 'releases' }
          : next === 'coop'
            ? { kind: 'coop' }
            : next === 'awards'
              ? { kind: 'awards' }
              : next === 'free'
                ? { kind: 'free' }
                : { kind: 'timelines' },
    );
    window.scrollTo({ top: 0 });
  }

  function handleChangeLang(nextLang: Language) {
    setLang(nextLang);
    if (flags.urlRouting) {
      const currentRoute: AppRoute = notFoundPath
        ? { kind: 'ranking' }
        : detailGame
          ? { kind: 'game', gameId: detailGame.game.id }
          : activeSection === 'releases'
            ? { kind: 'releases' }
            : activeSection === 'coop'
              ? { kind: 'coop' }
              : activeSection === 'awards'
                ? { kind: 'awards' }
                : activeSection === 'free'
                  ? { kind: 'free' }
                  : activeSection === 'timelines'
              ? { kind: 'timelines', franchiseId: selectedFranchiseId ?? undefined }
              : { kind: 'ranking' };
      const targetUrl = buildRouteUrl(currentRoute, nextLang, window.location.hash);
      window.history.replaceState(null, '', targetUrl);
    }
  }

  if (loadError) {
    return (
      <main className="app-shell">
        <div className="alert-box alert-error">{t.catalogLoadError}</div>
      </main>
    );
  }

  if (!catalog || !art) {
    return (
      <main className="app-shell">
        <p style={{ color: 'var(--muted)' }}>{t.loadingCatalog}</p>
      </main>
    );
  }

  const visibleSlice = listedGames.slice(0, visibleLimit);
  const showTop100Notice = isLimitedToTop100(filters) && hasSecondaryFilter(filters) && rankedAll.length > 100;
  const showHidingBeatenChip = filters.hideCompleted && filters.statusFilter === 'all' && stats.completed > 0;
  const viewKey = notFoundPath
    ? '404'
    : activeSection === 'timelines'
      ? `timelines-${selectedFranchiseId ?? 'index'}`
      : activeSection;

  return (
    <div className={`site ${!notFoundPath && activeSection === 'ranking' && activeSpotlight ? 'has-spotlight' : ''}`}>
      <SiteHeader
        section={activeSection}
        watchlistCount={watchlist.length}
        onChangeSection={handleChangeSection}
        onPreloadSection={handlePreloadSection}
        onPreloadSync={() => void loadSyncModal()}
        theme={theme}
        lang={lang}
        onToggleTheme={(e) => {
          const next = theme === 'dark' ? 'light' : 'dark';
          runThemeTransition(() => {
            document.documentElement.dataset.theme = next;
            applySiteThemeVars(art, spotlightGameId, next);
            flushSync(() => {
              setTheme(next);
            });
          }, e);
        }}
        onChangeLang={handleChangeLang}
        onOpenSync={() => {
          setLoadedModals((prev) => (prev.sync ? prev : { ...prev, sync: true }));
          setSyncOpen(true);
        }}
        onOpenStats={() => {
          setLoadedModals((prev) => (prev.stats ? prev : { ...prev, stats: true }));
          setStatsOpen(true);
        }}
        onOpenFeedback={() => {
          setLoadedModals((prev) => (prev.feedback ? prev : { ...prev, feedback: true }));
          setFeedbackOpen(true);
        }}
        onCopyMarkdown={handleCopyMarkdown}
        onDownloadShareCard={() => {
          setLoadedModals((prev) => (prev.shareCard ? prev : { ...prev, shareCard: true }));
          setShareCardOpen(true);
        }}
      />

      {!notFoundPath && activeSection === 'ranking' && activeSpotlight && (
        <Spotlight
          slots={spotlight}
          active={activeSpotlight}
          art={art}
          lang={lang}
          onSelect={setSpotlightId}
          onAnother={(slot) =>
            setSpotlightPicks((prev) => ({ ...prev, [slot.id]: pickAnother(slot, rankedAll, userState) }))
          }
          onOpenDetails={openGameDetails}
        />
      )}

      <main ref={mainRef} className="app-shell">
        <div key={viewKey} className="view-enter" data-dir={navDirection}>
        {notFoundPath ? (
          <NotFoundView
            path={notFoundPath}
            lang={lang}
            onGoHome={() => handleChangeSection('ranking')}
          />
        ) : activeSection === 'timelines' ? (
          <Suspense fallback={<div className="empty-note">{t.loadingCatalog}</div>}>
            <TimelinesView
              data={timelinesData}
              loadError={timelinesError}
              onRetry={() => setTimelinesAttempt((n) => n + 1)}
              lang={lang}
              selectedFranchiseId={selectedFranchiseId}
              onSelectFranchise={(id) => {
                setNavDirection(id ? 'right' : 'left');
                setSelectedFranchiseId(id);
                navigate({ kind: 'timelines', franchiseId: id ?? undefined });
                window.scrollTo({ top: 0 });
              }}
              onCopyFranchiseLink={(id) => handleCopyRouteUrl({ kind: 'timelines', franchiseId: id })}
              completedTitleKeys={completedTitleKeys}
              rankedByNormTitle={rankedByNormTitle}
              showCatalogLink={flags.timelineCatalogLink}
              onOpenGameDetails={openGameDetails}
              doneEntryIds={timelineDoneIds}
              dismissedEntryIds={timelineDismissedIds}
              onToggleEntryDone={(compositeKey, currentlyDone) => {
                if (currentlyDone) {
                  setTimelineDoneIds((prev) => prev.filter((x) => x !== compositeKey));
                  setTimelineDismissedIds((prev) => (prev.includes(compositeKey) ? prev : [...prev, compositeKey]));
                } else {
                  setTimelineDismissedIds((prev) => prev.filter((x) => x !== compositeKey));
                  setTimelineDoneIds((prev) => (prev.includes(compositeKey) ? prev : [...prev, compositeKey]));
                }
              }}
            />
          </Suspense>
        ) : activeSection === 'coop' ? (
          <Suspense fallback={<div className="empty-note">Carregando guia Co-op...</div>}>
            <CoopView
              data={coopData}
              lang={lang}
              catalogGames={catalog?.games}
              entries={userState.entries}
              onSetStatus={handleSetStatus}
              completedTitleKeys={completedTitleKeys}
            />
          </Suspense>
        ) : activeSection === 'awards' ? (
          <Suspense fallback={<div className="empty-note">Carregando premiações anuais...</div>}>
            <AwardsView
              data={awardsData}
              loading={awardsLoading}
              lang={lang}
              catalogGames={catalog?.games}
              entries={userState.entries}
              completedTitles={completedTitleKeys}
              onSetStatus={handleSetStatus}
            />
          </Suspense>
        ) : activeSection === 'free' ? (
          <Suspense fallback={<div className="empty-note">Carregando jogos gratuitos...</div>}>
            <FreeGamesView lang={lang} />
          </Suspense>
        ) : activeSection === 'releases' ? (
          <Suspense fallback={<div className="empty-note">{t.loadingReleases}</div>}>
            <ReleasesView
              data={releasesData}
              loadError={releasesError}
              onRetry={() => setReleasesAttempt((n) => n + 1)}
              lang={lang}
              watchlist={watchlist}
              completedTitleKeys={completedTitleKeys}
              completedReleaseIds={completedReleaseIds}
              onToggleWatchlist={(id) =>
                setWatchlist((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              onToggleReleaseCompleted={(id) =>
                setCompletedReleaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
            />
          </Suspense>
        ) : (
          <>
            <RankingHeading
              mode={filters.rankingMode}
              completedCount={stats.completed}
              completedHours={stats.completedHours}
              lang={lang}
              onChangeMode={(rankingMode) => setFilters((prev) => ({ ...prev, rankingMode }))}
            />

            {podium.length > 0 && (
              <Podium games={podium} userState={userState} lang={lang} onOpenDetails={openGameDetails} />
            )}

            <FilterBar
              filters={filters}
              genres={genres}
              lang={lang}
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              onChange={setFilters}
              onReset={() => setFilters({ ...DEFAULT_FILTERS, hideCompleted: false, hideHidden: false })}
              onPickRandom={() => {
                setLoadedModals((prev) => (prev.roulette ? prev : { ...prev, roulette: true }));
                setRouletteOpen(true);
              }}
            />

            {flags.backlogCalc && (filteredGames.length > 0 || showTop100Notice || showHidingBeatenChip) && (
              <div className="backlog-summary" role="status">
                <span>
                  {filteredGames.length > 0 && (
                    <>
                      <strong>{t.backlogSummaryGames(filteredGames.length)}</strong>
                      {filteredRemainingHours !== null && (
                        <> · {t.backlogSummaryHours(formatHoursCompact(filteredRemainingHours, lang))}</>
                      )}
                    </>
                  )}
                  {showTop100Notice && <> · {t.backlogTop100Notice}</>}
                </span>
                <div className="backlog-summary-actions">
                  {showTop100Notice && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setFilters((prev) => ({ ...prev, topLimit: 'all' }))}
                    >
                      {t.backlogShowAllGames(rankedAll.length)}
                    </button>
                  )}
                  {showHidingBeatenChip && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setFilters((prev) => ({ ...prev, hideCompleted: false }))}
                    >
                      {t.backlogHidingBeaten(stats.completed)} · {t.backlogShowBeaten}
                    </button>
                  )}
                </div>
              </div>
            )}

            {filteredGames.length === 0 ? (
              <div className="empty-note">
                <p style={{ margin: 0 }}>{t.noGamesFound}</p>
                <div className="empty-note-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setFilters({ ...DEFAULT_FILTERS, hideCompleted: false, hideHidden: false })}
                  >
                    {t.clearFilters}
                  </button>
                  {isLimitedToTop100(filters) && rankedAll.length > 100 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => setFilters((prev) => ({ ...prev, topLimit: 'all' }))}
                    >
                      {t.backlogShowAllGames(rankedAll.length)}
                    </button>
                  )}
                </div>
              </div>
            ) : visibleSlice.length === 0 ? null : viewMode === 'grid' ? (
              <section
                ref={setRankingContainerEl}
                className="game-grid"
                aria-label={t.gameGridLabel}
                onPointerMove={rankingGlow.onPointerMove}
                onPointerLeave={rankingGlow.onPointerLeave}
              >
                {visibleSlice.map(({ game, rank }) => (
                  <GameGridCard
                    key={game.id}
                    game={game}
                    rank={rank}
                    rankingMode={filters.rankingMode}
                    lang={lang}
                    entry={userState.entries[game.id]}
                    owned={userState.library?.[game.id]}
                    onSetStatus={handleSetStatus}
                    tone={tones.get(game.id)}
                    onOpenDetails={openGameDetails}
                  />
                ))}
              </section>
            ) : (
              <ol ref={setRankingContainerEl} className="game-list" aria-label={t.navRanking}>
                {visibleSlice.map(({ game, rank }) => (
                  <GameRow
                    key={game.id}
                    game={game}
                    rank={rank}
                    rankingMode={filters.rankingMode}
                    lang={lang}
                    art={art[game.id]}
                    tone={tones.get(game.id)}
                    entry={userState.entries[game.id]}
                    owned={userState.library?.[game.id]}
                    onSetStatus={handleSetStatus}
                    onSetReview={handleSetReview}
                  />
                ))}
              </ol>
            )}

            {visibleLimit < listedGames.length && (
              <div ref={setLoadMoreEl} className="load-more-wrap">
                <button
                  type="button"
                  className="load-more-btn"
                  onClick={() => setVisibleLimit((v) => Math.min(listedGames.length, v + PAGE_SIZE))}
                >
                  <span className="load-more-dots" aria-hidden="true">
                    <span className="load-more-dot" />
                    <span className="load-more-dot" />
                    <span className="load-more-dot" />
                  </span>
                  {t.loadingMore}
                </button>
              </div>
            )}

            {visibleLimit >= listedGames.length && isLimitedToTop100(filters) && rankedAll.length > 100 && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setFilters((prev) => ({ ...prev, topLimit: 'all' }))}
                >
                  {t.expandBeyondTop100(rankedAll.length - 100)}
                </button>
              </div>
            )}

            <HowItWorks lang={lang} />
          </>
        )}
        </div>
      </main>

      <Suspense fallback={null}>
        {loadedModals.sync && (
          <SyncModal
            open={syncOpen}
            lang={lang}
            showBookmarklet={flags.bookmarkletSync}
            userState={userState}
            backupExtras={backupExtras}
            onClose={() => setSyncOpen(false)}
            onImportTitles={handleImportTitles}
            onImportSteam={handleImportSteam}
            onSaveProfile={handleSaveProfile}
            onRestoreBackup={handleRestoreBackup}
          />
        )}

        {loadedModals.roulette && (
          <RandomRouletteModal
            open={rouletteOpen}
            lang={lang}
            allGames={catalog.games}
            gamesPool={rouletteGamesPool}
            initialMode={filters.rankingMode}
            userState={userState}
            onClose={() => setRouletteOpen(false)}
            onGoToGame={(gameId) => {
              const ranked = rankedAll.find((r) => r.game.id === gameId);
              if (ranked) openGameDetails(ranked.game, ranked.rank);
            }}
            onSetStatus={(gameId, status) => {
              handleSetStatus(gameId, status);
              const label =
                status === 'completed'
                  ? t.btnCompleted
                  : status === 'playing'
                    ? t.playing
                    : status === 'hidden'
                      ? t.btnHidden
                      : t.statusUnplayedLabel;
              showToast(t.statusUpdated(label));
            }}
          />
        )}

        {loadedModals.feedback && (
          <FeedbackModal open={feedbackOpen} lang={lang} onClose={() => setFeedbackOpen(false)} />
        )}

        {loadedModals.stats && (
          <PersonalStatsModal
            open={statsOpen}
            games={catalog.games}
            top100Ids={top100Ids}
            userState={userState}
            lang={lang}
            onClose={() => setStatsOpen(false)}
          />
        )}

        {loadedModals.shareCard && (
          <ShareCardModal
            open={shareCardOpen}
            stats={shareCardStats}
            defaultName={defaultPlayerName}
            onClose={() => setShareCardOpen(false)}
          />
        )}

        {loadedModals.reviewDrawer && (
          <MatchReviewDrawer
            report={syncReport}
            lang={lang}
            onApprove={handleApproveReview}
            onApproveAll={handleApproveAllReviews}
            onDismiss={handleDismissReview}
            onClose={() => setSyncReport(null)}
          />
        )}
      </Suspense>

      <Modal
        open={Boolean(detailGame)}
        onClose={closeGameDetails}
        ariaLabel={detailGame?.game.title}
        cardClassName="game-detail-modal"
      >
        {detailGame && (
          <>
            <div className="game-detail-modal-bar">
              <span>{t.fullGameSheet}</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {flags.urlRouting && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleCopyRouteUrl({ kind: 'game', gameId: detailGame.game.id })}
                  >
                    <LinkIcon size={14} aria-hidden="true" />
                    {t.copyLink}
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={closeGameDetails} aria-label={t.close}>
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <GameCard
              game={detailGame.game}
              rank={detailGame.rank}
              rankingMode={filters.rankingMode}
              lang={lang}
              entry={userState.entries[detailGame.game.id]}
              owned={userState.library?.[detailGame.game.id]}
              onSetStatus={handleSetStatus}
              onSetReview={handleSetReview}
            />
          </>
        )}
      </Modal>

      {toastPresence.mounted && displayedToast && (
        <div
          ref={toastRef}
          className="toast"
          data-state={toastPresence.state}
          role="status"
          popover="manual"
        >
          {displayedToast}
        </div>
      )}

      {scrollTopPresence.mounted && (() => {
        const ringRadius = 15.5;
        const ringCircumference = 2 * Math.PI * ringRadius;
        return (
          <button
            type="button"
            className="scroll-top-btn"
            data-state={scrollTopPresence.state}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t.backToTop}
            title={t.backToTop}
          >
            <span className="scroll-top-icon-wrap" aria-hidden="true">
              <svg className="scroll-top-ring" viewBox="0 0 36 36">
                <circle className="scroll-top-ring-track" cx="18" cy="18" r={ringRadius} />
                <circle
                  className="scroll-top-ring-fill"
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - scrollProgress)}
                />
              </svg>
              <ArrowUp size={15} />
            </span>
            <span>{t.topShort}</span>
          </button>
        );
      })()}

      <footer className="site-footer">
        <p>{t.heroSub(new Date(catalog.meta.updatedAt).toLocaleDateString(lang))}</p>
        <p>
          <strong>Must-Play Hub</strong> · {t.footer.openSourceBy}{' '}
          <a href="https://github.com/HunterBr2099/mustplay-hub" target="_blank" rel="noreferrer">
            HunterBr2099 (GitHub)
          </a>{' '}
          · {t.footer.contributor}{' '}
          <a href="https://github.com/gabrielrizzoo" target="_blank" rel="noreferrer">
            gabrielrizzoo
          </a>
          ,{' '}
          <a href="https://github.com/Sccar-ps" target="_blank" rel="noreferrer">
            Sccar-ps
          </a>{' '}
          · {t.footer.formula} <code>{t.footer.formulaExpr}</code>.
        </p>
        <p>{t.footer.independent}</p>
        <p>{t.footer.noRoms}</p>
        <p>
          {t.footer.rightsPrefix}{' '}
          <button type="button" className="footer-link-btn" onClick={() => setFeedbackOpen(true)}>
            {t.footer.rightsBtn}
          </button>{' '}
          {t.footer.rightsOr}{' '}
          <a href="https://github.com/HunterBr2099/mustplay-hub/issues" target="_blank" rel="noreferrer">
            {t.footer.rightsIssues}
          </a>
          .
        </p>
      </footer>
    </div>
  );
}
