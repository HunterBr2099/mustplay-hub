import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { FeedbackModal } from './components/FeedbackModal';
import { FilterBar } from './components/FilterBar';
import { GameCard } from './components/GameCard';
import { GameGridCard } from './components/GameGridCard';
import { GameRow } from './components/GameRow';
import { HowItWorks } from './components/HowItWorks';
import { MatchReviewDrawer } from './components/MatchReviewDrawer';
import { PersonalStatsModal } from './components/PersonalStatsModal';
import { Podium } from './components/Podium';
import { RandomRouletteModal } from './components/RandomRouletteModal';
import { RankingHeading } from './components/RankingHeading';
import { ReleasesView, type ReleasesData } from './components/ReleasesView';
import { ShareCardModal } from './components/ShareCardModal';
import { SiteHeader, type SiteSection } from './components/SiteHeader';
import { Spotlight } from './components/Spotlight';
import { SyncModal } from './components/SyncModal';
import { TimelinesView, type TimelinesData } from './components/TimelinesView';
import { readSyncPayloadFromHash } from './lib/bookmarklet';
import { buildSiteTheme, gameTone, onTone, type GameArtMap } from './lib/gameArt';
import { getGenreIds, isGenreId, listGenres } from './lib/genres';
import { getTranslations, type Language } from './lib/i18n';
import {
  expandCanonicalAliases,
  isAmbiguousRebootTitle,
  isMultiGameCollectionTitle,
  matchExternalTitles,
  mergeSyncReports,
  normalizeTitle,
} from './lib/matching';
import { filterRankedGames, mergeGameVersions, sortGamesByMode, type RankedGame } from './lib/ranking';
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

const FILTERS_STORAGE_KEY = 'mustplay_hub_filters_v2';

function loadSavedFilters(): FilterState {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const saved = { ...DEFAULT_FILTERS, ...(JSON.parse(raw) as Partial<FilterState>) };
    // Filtros salvos antes da lista única guardavam o texto original (ex.: "FPS")
    if (saved.genre !== 'all' && !isGenreId(saved.genre)) saved.genre = getGenreIds(saved.genre)[0];
    return saved;
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function App() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userState, setUserState] = useState<UserState>(() => loadUserState());
  // "Sincronizar todas" termina uma plataforma por vez: a ref evita decidir com um estado antigo
  const userStateRef = useRef(userState);
  userStateRef.current = userState;
  const [filters, setFilters] = useState<FilterState>(() => loadSavedFilters());
  const [art, setArt] = useState<GameArtMap | null>(null);
  const [spotlightId, setSpotlightId] = useState<SpotlightSlotId>('now');
  const [spotlightPicks, setSpotlightPicks] = useState<Partial<Record<SpotlightSlotId, string>>>({});
  // Jogos zerados agora há pouco continuam na lista até o filtro mudar, em vez de sumir no clique
  const [justBeaten, setJustBeaten] = useState<string[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [syncReport, setSyncReport] = useState<SyncMatchReport | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('mustplay_theme') as 'dark' | 'light') || 'dark';
  });
  const [lang, setLang] = useState<Language>(() => {
    return (localStorage.getItem('mustplay_lang') as Language) || 'pt-BR';
  });
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('mustplay_view_mode') as 'list' | 'grid') || 'list';
  });
  const [activeSection, setActiveSection] = useState<SiteSection>('ranking');
  const [releasesData, setReleasesData] = useState<ReleasesData | null>(null);
  const [timelinesData, setTimelinesData] = useState<TimelinesData | null>(null);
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
  const [showScrollTop, setShowScrollTop] = useState(false);
  const t = getTranslations(lang);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 450);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
    // Sincronização unificada: títulos zerados vindos de YGP/Steam/Xbox/RA/Recomp valem também para
    // Grandes Lançamentos e Ordem Cronológica mesmo quando o jogo não está no Top 437 do Ranking Must-Play.
    const syncedTitles = [...(userState.syncedTitles ?? []), ...Object.values(userState.syncedBySource ?? {}).flat()];
    for (const rawTitle of syncedTitles) {
      if (isMultiGameCollectionTitle(rawTitle) || isAmbiguousRebootTitle(rawTitle)) continue;
      addKey(rawTitle);
    }
    return keys;
  }, [catalog, userState.entries, userState.syncedTitles, userState.syncedBySource]);

  const catalogByNormTitle = useMemo(() => {
    const map = new Map<string, CatalogGame>();
    if (!catalog) return map;
    for (const g of catalog.games) {
      const k = normalizeTitle(g.title);
      if (k && !map.has(k)) map.set(k, g);
    }
    return map;
  }, [catalog]);

  useEffect(() => {
    let active = true;
    fetch('/data/game-art.json')
      .then((r) => (r.ok ? (r.json() as Promise<GameArtMap>) : {}))
      .catch(() => ({}))
      .then((data) => {
        if (active) setArt(data); // sem as cores, o site usa o tema padrão
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/data/releases.json?v=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<ReleasesData>) : null))
      .then((data) => {
        if (active && data) setReleasesData(data);
      })
      .catch(() => {
        // Optional radar data
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/data/timelines.json?v=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<TimelinesData>) : null))
      .then((data) => {
        if (active && data) setTimelinesData(data);
      })
      .catch(() => {
        // Optional timelines data
      });
    return () => {
      active = false;
    };
  }, []);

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
    fetch(`/data/catalog.json?v=${Date.now()}`, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<CatalogData>;
      })
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setLoadError('Não foi possível carregar o catálogo de jogos.');
      });
    return () => {
      active = false;
    };
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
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
        // Preserva marcações manuais existentes; atualiza não jogados
        const existing = next.entries[m.gameId];
        if (!existing || existing.source !== 'manual') {
          next = setGameStatusInState(next, m.gameId, 'completed', source, m.externalTitle);
        }
      }
      const mergedSynced = Array.from(
        new Set([...(next.syncedBySource?.[source] ?? []), ...titles.map((t) => t.trim()).filter((t) => t.length >= 2)]),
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
    // Soma às confirmações pendentes de outra plataforma em vez de substituí-las
    const hasReview = filteredReport.needsReview.length > 0;
    setSyncReport((prev) => (prev || hasReview ? mergeSyncReports(prev, filteredReport) : null));

    if (hasReview) {
      setSyncOpen(false);
    } else if (filteredReport.ownedCount !== undefined) {
      showToast(
        lang === 'en'
          ? `Steam: you own ${filteredReport.ownedCount} games from the ranking.`
          : `Steam: você já tem ${filteredReport.ownedCount} jogos do ranking.`,
      );
    } else {
      showToast(
        lang === 'en'
          ? `Sync complete (${source.toUpperCase()}): ${filteredReport.autoMatched.length} games matched!`
          : `Sincronização (${source.toUpperCase()}): ${filteredReport.autoMatched.length} jogos reconhecidos!`,
      );
    }
  }

  // Lê payload enviado pelo Bookmarklet (#sync=...)
  useEffect(() => {
    if (!catalog) return;
    const payload = readSyncPayloadFromHash(window.location.hash);
    if (!payload) return;
    handleImportTitles(payload.titles, payload.source);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [catalog]);

  const genres = useMemo(() => (catalog ? listGenres(catalog.games, lang) : []), [catalog, lang]);

  const rankedAll = useMemo(() => {
    if (!catalog) return [];
    const baseGames = mergeGameVersions(catalog.games, filters.rankingMode);
    return sortGamesByMode(baseGames, filters.rankingMode);
  }, [catalog, filters.rankingMode]);

  const filteredGames = useMemo(() => {
    if (justBeaten.length === 0 || filters.statusFilter !== 'all') {
      return filterRankedGames(rankedAll, filters, userState);
    }
    const entries = { ...userState.entries };
    for (const id of justBeaten) delete entries[id];
    return filterRankedGames(rankedAll, filters, { ...userState, entries });
  }, [rankedAll, filters, userState, justBeaten]);

  const spotlight = useMemo(
    () => buildSpotlight(rankedAll, userState, art ?? {}, spotlightPicks),
    [rankedAll, userState, art, spotlightPicks],
  );
  const activeSpotlight = spotlight.find((slot) => slot.id === spotlightId) ?? spotlight[0];
  const spotlightGameId = activeSpotlight?.item.game.id;

  // O jogo em destaque dá as cores do site inteiro
  useEffect(() => {
    if (!art) return;
    const colors = buildSiteTheme(spotlightGameId ? art[spotlightGameId] : undefined, theme);
    const root = document.documentElement;
    root.style.setProperty('--bg', colors.bg);
    root.style.setProperty('--surface', colors.surface);
    root.style.setProperty('--surface-2', colors.surface2);
    root.style.setProperty('--surface-3', colors.surface3);
    root.style.setProperty('--border', colors.border);
    root.style.setProperty('--text', colors.text);
    root.style.setProperty('--muted', colors.muted);
    root.style.setProperty('--accent', colors.accent);
    root.style.setProperty('--on-accent', colors.onAccent);
    root.style.setProperty('--on-tone', onTone(theme));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  }, [art, spotlightGameId, theme]);

  const tones = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const [id, gameArt] of Object.entries(art ?? {})) map.set(id, gameTone(gameArt, theme));
    return map;
  }, [art, theme]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    setJustBeaten([]);
  }, [filters]);

  // Rolagem infinita automática (sem botão "Carregar mais")
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleLimit >= filteredGames.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((v) => Math.min(filteredGames.length, v + PAGE_SIZE));
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleLimit, filteredGames.length]);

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

  function handleSetStatus(gameId: string, status: GameStatus) {
    setUserState((prev) => setGameStatusInState(prev, gameId, status, 'manual'));
    setJustBeaten((prev) =>
      status === 'completed' ? [...prev.filter((id) => id !== gameId), gameId] : prev.filter((id) => id !== gameId),
    );
  }

  function handleSetReview(gameId: string, rating: number | null, note: string) {
    setUserState((prev) => setGameReviewInState(prev, gameId, rating, note));
  }

  function handleApproveReview(cand: SyncMatchCandidate) {
    if (!syncReport) return;
    // Marca como 'manual' pois foi confirmado explicitamente pelo usuário na revisão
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

  const rouletteGamesPool = useMemo(() => {
    return filteredGames.map((item) => item.game);
  }, [filteredGames]);

  function handlePickRandom() {
    setRouletteOpen(true);
  }

  function handleGoToGame(gameId: string) {
    const ranked = rankedAll.find((r) => r.game.id === gameId);
    if (ranked) setDetailGame({ game: ranked.game, rank: ranked.rank });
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
    showToast('Progresso restaurado com sucesso!');
  }

  function handleDownloadShareCard() {
    setShareCardOpen(true);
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
        ? 'Só Críticos (Metascore)'
        : filters.rankingMode === 'users'
          ? 'Só Usuários (User Score)'
          : 'Média Críticos + Usuários';
    const topLines = filteredGames.slice(0, 100).map(({ game, rank }) => {
      const meta = game.scores.metascore !== null ? `Metascore ${game.scores.metascore}` : 's/ Metascore';
      const usr = game.scores.userScore !== null ? `Usuários ${game.scores.userScore.toFixed(1)}` : 's/ User Score';
      return `${rank}. **${game.title}**${game.year ? ` (${game.year})` : ''} - ${meta} | ${usr}`;
    });
    const text = `### Must-Play Hub (${modeLabel}) - ${filteredGames.length} jogos\n\n${topLines.join('\n')}`;
    navigator.clipboard.writeText(text).then(
      () => showToast(`Top ${Math.min(100, filteredGames.length)} copiado em Markdown para o Discord!`),
      () => showToast('Não foi possível copiar para a área de transferência.'),
    );
  }

  if (loadError) {
    return (
      <main className="app-shell">
        <div className="alert-box alert-error">{loadError}</div>
      </main>
    );
  }

  if (!catalog || !art) {
    return (
      <main className="app-shell">
        <p style={{ color: 'var(--muted)' }}>Carregando catálogo Must-Play...</p>
      </main>
    );
  }

  const podium = isBrowsing(filters) ? rankedAll.slice(0, PODIUM_SIZE) : [];
  const podiumIds = new Set(podium.map((r) => r.game.id));
  const listedGames = filteredGames.filter((r) => !podiumIds.has(r.game.id));
  const visibleSlice = listedGames.slice(0, visibleLimit);
  const openDetails = (game: CatalogGame, rank: number) => setDetailGame({ game, rank });

  return (
    <div className={`site ${activeSection === 'ranking' && activeSpotlight ? 'has-spotlight' : ''}`}>
      <SiteHeader
        section={activeSection}
        watchlistCount={watchlist.length}
        onChangeSection={(next) => {
          setActiveSection(next);
          window.scrollTo({ top: 0 });
        }}
        theme={theme}
        lang={lang}
        onToggleTheme={() => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark'))}
        onToggleLang={() => setLang((cur) => (cur === 'pt-BR' ? 'en' : 'pt-BR'))}
        onOpenSync={() => setSyncOpen(true)}
        onOpenStats={() => setStatsOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onCopyMarkdown={handleCopyMarkdown}
        onDownloadShareCard={handleDownloadShareCard}
      />

      {activeSection === 'ranking' && activeSpotlight && (
        <Spotlight
          slots={spotlight}
          active={activeSpotlight}
          art={art}
          lang={lang}
          onSelect={setSpotlightId}
          onAnother={(slot) =>
            setSpotlightPicks((prev) => ({ ...prev, [slot.id]: pickAnother(slot, rankedAll, userState) }))
          }
          onOpenDetails={openDetails}
        />
      )}

      <main className="app-shell">
      {activeSection === 'timelines' ? (
        <TimelinesView
          data={timelinesData}
          lang={lang}
          completedTitleKeys={completedTitleKeys}
          catalogByNormTitle={catalogByNormTitle}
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
      ) : activeSection === 'releases' ? (
        <ReleasesView
          data={releasesData}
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
      ) : (
        <>
          <RankingHeading
            mode={filters.rankingMode}
            completedCount={stats.completed}
            completedHours={stats.completedHours}
            lang={lang}
            onChangeMode={(rankingMode) => setFilters((prev) => ({ ...prev, rankingMode }))}
          />

          {podium.length > 0 && <Podium games={podium} userState={userState} lang={lang} onOpenDetails={openDetails} />}

          <FilterBar
            filters={filters}
            genres={genres}
            lang={lang}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onChange={setFilters}
            onReset={() => setFilters(DEFAULT_FILTERS)}
            onPickRandom={handlePickRandom}
          />

          {visibleSlice.length === 0 ? (
            <p className="empty-note">{t.noGamesFound}</p>
          ) : viewMode === 'grid' ? (
            <section className="game-grid" aria-label="Grade de jogos">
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
                  onOpenDetails={openDetails}
                />
              ))}
            </section>
          ) : (
            <ol className="game-list" aria-label={t.navRanking}>
              {visibleSlice.map(({ game, rank }) => (
                <GameRow
                  key={game.id}
                  game={game}
                  rank={rank}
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
            <div ref={loadMoreRef} className="load-more-wrap" style={{ color: 'var(--muted)' }}>
              {t.loadingMore}
            </div>
          )}

          {visibleLimit >= listedGames.length && filters.topLimit === 100 && rankedAll.length > 100 && (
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
      </main>

      <SyncModal
        open={syncOpen}
        userState={userState}
        backupExtras={backupExtras}
        onClose={() => setSyncOpen(false)}
        onImportTitles={handleImportTitles}
        onImportSteam={handleImportSteam}
        onSaveProfile={handleSaveProfile}
        onRestoreBackup={handleRestoreBackup}
      />

      <RandomRouletteModal
        open={rouletteOpen}
        allGames={catalog.games}
        gamesPool={rouletteGamesPool}
        initialMode={filters.rankingMode}
        userState={userState}
        onClose={() => setRouletteOpen(false)}
        onGoToGame={handleGoToGame}
        onSetStatus={(gameId, status) => {
          handleSetStatus(gameId, status);
          const label =
            status === 'completed'
              ? 'Zerado'
              : status === 'playing'
                ? 'Jogando agora'
                : status === 'hidden'
                  ? 'Oculto'
                  : 'Não jogado';
          showToast(`Status atualizado para "${label}"!`);
        }}
      />

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <PersonalStatsModal
        open={statsOpen}
        games={catalog.games}
        top100Ids={new Set(rankedAll.slice(0, 100).map((r) => r.game.id))}
        userState={userState}
        lang={lang}
        onClose={() => setStatsOpen(false)}
      />

      <ShareCardModal
        open={shareCardOpen}
        stats={shareCardStats}
        defaultName={defaultPlayerName}
        onClose={() => setShareCardOpen(false)}
      />

      {detailGame && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={detailGame.game.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailGame(null);
          }}
        >
          <div className="game-detail-modal">
            <div className="game-detail-modal-bar">
              <span>{lang === 'en' ? 'Full Game Sheet' : 'Ficha completa do jogo'}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setDetailGame(null)}
                aria-label={lang === 'en' ? 'Close' : 'Fechar'}
              >
                <X size={16} />
              </button>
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
          </div>
        </div>
      )}

      <MatchReviewDrawer
        report={syncReport}
        onApprove={handleApproveReview}
        onApproveAll={handleApproveAllReviews}
        onDismiss={handleDismissReview}
        onClose={() => setSyncReport(null)}
      />

      {toast && <div className="toast" role="status">{toast}</div>}

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={lang === 'en' ? 'Back to top' : 'Voltar ao topo'}
          title={lang === 'en' ? 'Back to top' : 'Voltar ao topo'}
        >
          <ArrowUp size={18} />
          <span>{lang === 'en' ? 'Top' : 'Topo'}</span>
        </button>
      )}

      <footer className="site-footer">
        <p>
          {t.heroSub(new Date(catalog.meta.updatedAt).toLocaleDateString(lang))}
        </p>
        {lang === 'en' ? (
          <>
            <p>
              <strong>Must-Play Hub</strong> · Open-source project by{' '}
              <a href="https://github.com/HunterBr2099/mustplay-hub" target="_blank" rel="noreferrer">
                HunterBr2099 (GitHub)
              </a>{' '}
              · Contributor:{' '}
              <a href="https://github.com/gabrielrizzoo" target="_blank" rel="noreferrer">
                gabrielrizzoo
              </a>{' '}
              · Combined score formula: <code>(Metascore + User Score × 10) / 2</code>.
            </p>
            <p>
              Independent, non-commercial fan project. Not affiliated with or endorsed by Metacritic, HowLongToBeat, Valve Corporation (Steam), Sony, Microsoft (Xbox), Nintendo, RetroAchievements, Your Gamer Profile, or RecompAchievements. Powered by Steam Web API.
            </p>
            <p>
              This site does not host or distribute ROMs, ISOs, BIOS files, or copyrighted game assets; all links point strictly to official stores, emulators, and open-source community projects. Your backlog and connected profile links are stored locally in your browser (<code>localStorage</code>). The optional YGP browser extension only reads your public <code>yourgamerprofile.com</code> profile directly in your browser and never sends your data to external servers.
            </p>
            <p>
              Copyright holders or platform owners may request immediate content or link removal via{' '}
              <button type="button" className="footer-link-btn" onClick={() => setFeedbackOpen(true)}>
                Feedback / Contact
              </button>
              .
            </p>
          </>
        ) : (
          <>
            <p>
              <strong>Must-Play Hub</strong> · Projeto open-source criado por{' '}
              <a href="https://github.com/HunterBr2099/mustplay-hub" target="_blank" rel="noreferrer">
                HunterBr2099 (GitHub)
              </a>{' '}
              · Contribuidor:{' '}
              <a href="https://github.com/gabrielrizzoo" target="_blank" rel="noreferrer">
                gabrielrizzoo
              </a>{' '}
              · Fórmula da média combinada: <code>(Críticos + Usuários × 10) / 2</code>.
            </p>
            <p>
              Projeto independente e sem fins lucrativos. Não possui afiliação nem endosso de Metacritic, HowLongToBeat, Valve Corporation (Steam), Sony, Microsoft (Xbox), Nintendo, RetroAchievements, Your Gamer Profile ou RecompAchievements. Integração Steam via Steam Web API.
            </p>
            <p>
              Este site não hospeda nem distribui ROMs, ISOs, BIOS ou arquivos protegidos por direitos autorais; os links são apenas informativos para lojas oficiais, emuladores e projetos open-source. Seu backlog e perfis salvos ficam armazenados apenas localmente no seu navegador (<code>localStorage</code>). A extensão opcional do YGP lê apenas seu perfil público em <code>yourgamerprofile.com</code> direto no navegador, sem enviar seus dados para servidores externos.
            </p>
            <p>
              Titulares de direitos autorais ou responsáveis por plataformas podem solicitar remoção imediata de qualquer conteúdo ou link pelo canal de{' '}
              <button type="button" className="footer-link-btn" onClick={() => setFeedbackOpen(true)}>
                Feedback / Contato
              </button>
              .
            </p>
          </>
        )}
      </footer>
    </div>
  );
}
