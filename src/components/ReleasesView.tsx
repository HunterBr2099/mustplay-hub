import { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Calendar, Check, ExternalLink, Info, Play, Sparkles, X } from 'lucide-react';
import { formatGenres, genreSearchText } from '../lib/genres';
import { formatReleaseLabel, formatScore, getTranslations, pickLocalized, type Language } from '../lib/i18n';
import { normalizeTitle } from '../lib/matching';
import { matchesPlatform } from '../lib/ranking';
import { Modal } from './Modal';
import { ViewModeToggle } from './ViewModeToggle';

export interface ReleaseItem {
  id: string;
  title: string;
  kind: 'upcoming' | 'recent';
  wishlistRank: number | null;
  releaseDate: string | null;
  releaseLabelPt: string;
  releaseLabelEn: string;
  releaseLabelRu?: string;
  platforms: string[];
  genre: string;
  developer: string | null;
  publisher: string | null;
  coverUrl: string | null;
  synopsis: string;
  synopsisEn: string;
  synopsisRu?: string;
  metascore: number | null;
  userScore: number | null;
  ptBr: 'dubbed' | 'subtitled' | null;
  steamAppId: string | null;
  storeUrl: string;
  itadUrl: string | null;
  metacriticUrl: string | null;
  trailerUrl: string;
  source: string;
}

export interface ReleasesData {
  meta: {
    updatedAt: string;
    total: number;
    upcomingCount: number;
    recentCount: number;
  };
  items: ReleaseItem[];
}

interface ReleasesViewProps {
  data: ReleasesData | null;
  loadError?: boolean;
  onRetry?: () => void;
  lang: Language;
  watchlist: string[];
  completedTitleKeys: Set<string>;
  completedReleaseIds: string[];
  onToggleWatchlist: (id: string) => void;
  onToggleReleaseCompleted: (id: string) => void;
}

type ReleaseFilterTab = 'all' | 'upcoming' | 'recent' | 'watchlist';

function getCountdownBadge(
  item: ReleaseItem,
  lang: Language,
): { text: string; tone: 'soon' | 'today' | 'released' | 'tba' } {
  const r = getTranslations(lang).releases;
  const rawLabel = pickLocalized(lang, item.releaseLabelPt, item.releaseLabelEn, item.releaseLabelRu);
  if (!item.releaseDate) {
    return { text: formatReleaseLabel(rawLabel, null, lang) || r.comingSoon, tone: 'tba' };
  }
  const target = new Date(`${item.releaseDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { text: formatReleaseLabel(rawLabel, item.releaseDate, lang), tone: 'tba' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays > 0) return { text: r.countdownInDays(diffDays), tone: 'soon' };
  if (diffDays === 0) return { text: r.countdownToday, tone: 'today' };
  const ago = Math.abs(diffDays);
  if (ago <= 45) return { text: r.countdownAgo(ago), tone: 'released' };
  return {
    text: target.toLocaleDateString(lang === 'en' ? 'en-US' : lang),
    tone: 'released',
  };
}

function ReleaseCover({ item, lang }: { item: ReleaseItem; lang: Language }) {
  const t = getTranslations(lang);
  const [src, setSrc] = useState<string | null>(item.coverUrl);

  useEffect(() => {
    setSrc(item.coverUrl);
  }, [item.coverUrl]);

  const handleError = () => {
    if (src && item.steamAppId && src.includes('library_600x900')) {
      setSrc(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.steamAppId}/header.jpg`);
    } else {
      setSrc(null);
    }
  };

  if (!src) {
    return <div className="cover-placeholder">{t.noCover}</div>;
  }

  return (
    <>
      <img
        className="cover-backdrop"
        aria-hidden="true"
        loading="lazy"
        referrerPolicy="no-referrer"
        src={src}
        alt=""
      />
      <img
        className="edition-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        src={src}
        alt=""
        onError={handleError}
      />
    </>
  );
}

export function ReleasesView({
  data,
  loadError = false,
  onRetry,
  lang,
  watchlist,
  completedTitleKeys,
  completedReleaseIds,
  onToggleWatchlist,
  onToggleReleaseCompleted,
}: ReleasesViewProps) {
  const t = getTranslations(lang);
  const r = t.releases;
  const [tab, setTab] = useState<ReleaseFilterTab>('all');
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('all');
  const [hideCompleted, setHideCompleted] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('mustplay_releases_view_mode') as 'list' | 'grid') || 'grid';
  });
  const [selectedItem, setSelectedItem] = useState<ReleaseItem | null>(null);
  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);
  const completedReleaseSet = useMemo(() => new Set(completedReleaseIds), [completedReleaseIds]);

  const isItemCompleted = (item: ReleaseItem): boolean => {
    if (completedReleaseSet.has(item.id)) return true;
    const norm = normalizeTitle(item.title);
    return Boolean(norm && completedTitleKeys.has(norm));
  };

  useEffect(() => {
    localStorage.setItem('mustplay_releases_view_mode', viewMode);
  }, [viewMode]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.items.filter((item) => {
      if (hideCompleted && isItemCompleted(item)) return false;
      if (tab === 'upcoming' && item.kind !== 'upcoming') return false;
      if (tab === 'recent' && item.kind !== 'recent') return false;
      if (tab === 'watchlist' && !watchSet.has(item.id)) return false;

      if (platform !== 'all' && !matchesPlatform(item.platforms.join(' '), platform)) {
        return false;
      }

      if (q) {
        const hay = `${item.title} ${genreSearchText(item.genre)} ${item.developer ?? ''} ${item.publisher ?? ''} ${item.platforms.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, tab, search, platform, watchSet, hideCompleted, completedTitleKeys, completedReleaseSet]);

  if (loadError) {
    return (
      <div className="empty-note">
        <p style={{ margin: 0 }}>{t.releasesLoadError}</p>
        {onRetry && (
          <div className="empty-note-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={onRetry}>
              {t.tryAgain}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!data) {
    return <div className="empty-note">{t.loadingReleases}</div>;
  }

  const tabs: Array<{ id: ReleaseFilterTab; label: string }> = [
    { id: 'all', label: r.tabAll(data.items.length) },
    { id: 'upcoming', label: r.tabUpcoming(data.meta.upcomingCount) },
    { id: 'recent', label: r.tabRecent(data.meta.recentCount) },
    { id: 'watchlist', label: r.tabWatchlist(watchlist.length) },
  ];

  const getReleaseDateLabel = (item: ReleaseItem) =>
    formatReleaseLabel(
      pickLocalized(lang, item.releaseLabelPt, item.releaseLabelEn, item.releaseLabelRu),
      item.releaseDate,
      lang,
    );

  return (
    <section aria-label={r.sectionAria}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 className="section-title display">{r.title}</h2>
            <p className="section-intro">{r.intro}</p>
          </div>
        </div>

        <div className="toggles-row" style={{ marginTop: 0 }}>
          <div className="sync-tabs" role="tablist" aria-label={r.sectionAria} style={{ marginBottom: 0 }}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`sync-tab ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="filter-right-actions">
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
              />
              {r.hideBeaten}
            </label>

            <ViewModeToggle value={viewMode} lang={lang} onChange={setViewMode} />
          </div>
        </div>

        <div className="filter-row filter-row-split">
          <input
            type="search"
            className="input"
            aria-label={r.searchAria}
            placeholder={r.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label={r.platformAria}
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
          >
            <option value="all">{t.allPlatforms}</option>
            <option value="PC">PC</option>
            <option value="PS5">PS5</option>
            <option value="Xbox Series X|S">Xbox Series X|S</option>
            <option value="Switch 2">Nintendo Switch 2</option>
            <option value="Switch">Nintendo Switch</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-note">
          {tab === 'watchlist' ? (
            <>
              <p style={{ margin: 0 }}>{r.emptyWatchlist}</p>
              <div className="empty-note-actions">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab('all')}>
                  {r.browseAll(data.items.length)}
                </button>
              </div>
            </>
          ) : (
            r.emptyFilter
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="game-grid">
          {filtered.map((item) => {
            const countdown = getCountdownBadge(item, lang);
            const watched = watchSet.has(item.id);
            const completed = isItemCompleted(item);
            return (
              <article key={item.id} className={`grid-card ${watched ? 'is-playing' : ''}`}>
                <button
                  type="button"
                  className="grid-cover-btn"
                  onClick={() => setSelectedItem(item)}
                  aria-label={t.viewDetailsAria(item.title)}
                >
                  <div className="grid-cover-frame">
                    <ReleaseCover item={item} lang={lang} />
                  </div>
                  <span className={`release-countdown tone-${countdown.tone}`}>
                    <Calendar size={11} aria-hidden="true" /> {countdown.text}
                  </span>
                  {item.wishlistRank && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} aria-hidden="true" /> #{item.wishlistRank}
                    </span>
                  )}
                </button>

                <div className="grid-card-body">
                  <h3 className="grid-title">
                    <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                      {item.title}
                    </button>
                  </h3>

                  <div className="grid-meta">
                    <span>{item.developer || formatGenres(item.genre, lang)}</span>
                  </div>

                  <div className="grid-scores">
                    {item.metascore !== null && <span className="badge badge-meta">{item.metascore}</span>}
                    {Boolean(item.userScore) && item.userScore !== null && (
                      <span className="badge badge-user">{formatScore(item.userScore, lang)}</span>
                    )}
                    {item.ptBr && <span className="badge badge-ptbr">PT-BR</span>}
                    <span className="badge badge-source">{item.platforms[0]}</span>
                  </div>

                  <div className="grid-actions">
                    <button
                      type="button"
                      className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                      onClick={() => onToggleWatchlist(item.id)}
                      aria-pressed={watched}
                      aria-label={`${watched ? r.watching : r.watch}: ${item.title}`}
                      title={watched ? r.watching : r.watch}
                    >
                      {watched ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                    </button>
                    {item.kind === 'recent' && (
                      <button
                        type="button"
                        className={`btn btn-sm ${completed ? 'btn-success-active' : ''}`}
                        onClick={() => onToggleReleaseCompleted(item.id)}
                        aria-pressed={completed}
                        aria-label={`${completed ? t.btnCompleted : r.markBeatenTitle}: ${item.title}`}
                        title={completed ? t.btnCompleted : r.markBeatenTitle}
                      >
                        <Check size={14} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm grid-details-btn"
                      onClick={() => setSelectedItem(item)}
                    >
                      <Info size={13} aria-hidden="true" />
                      {t.detailsLabel}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="releases-grid">
          {filtered.map((item) => {
            const countdown = getCountdownBadge(item, lang);
            const watched = watchSet.has(item.id);
            const completed = isItemCompleted(item);
            const synopsis = pickLocalized(lang, item.synopsis, item.synopsisEn, item.synopsisRu);
            return (
              <article key={item.id} className={`release-card ${watched ? 'is-watched' : ''}`}>
                <button
                  type="button"
                  className="release-cover-wrap release-cover-clickable"
                  onClick={() => setSelectedItem(item)}
                  aria-label={t.viewDetailsAria(item.title)}
                >
                  <ReleaseCover item={item} lang={lang} />
                  <span className={`release-countdown tone-${countdown.tone}`}>
                    <Calendar size={11} aria-hidden="true" /> {countdown.text}
                  </span>
                  {item.wishlistRank && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} aria-hidden="true" /> #{item.wishlistRank}
                    </span>
                  )}
                </button>

                <div className="release-body">
                  <div className="release-top-row">
                    <div>
                      <h3 className="release-title">
                        <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                          {item.title}
                        </button>
                      </h3>
                      <div className="game-meta-line">
                        <span>{formatGenres(item.genre, lang)}</span>
                        {(item.developer || item.publisher) && <span>· {item.developer || item.publisher}</span>}
                        <span>· {item.platforms.join(', ')}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
                      {item.kind === 'recent' && (
                        <button
                          type="button"
                          className={`btn btn-sm ${completed ? 'btn-success-active' : ''}`}
                          aria-pressed={completed}
                          onClick={() => onToggleReleaseCompleted(item.id)}
                        >
                          <Check size={14} aria-hidden="true" />
                          {completed ? t.btnCompleted : t.btnMarkCompleted}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                        aria-pressed={watched}
                        onClick={() => onToggleWatchlist(item.id)}
                      >
                        {watched ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                        {watched ? r.watching : r.watch}
                      </button>
                    </div>
                  </div>

                  <div className="score-badges" style={{ marginTop: '6px' }}>
                    <span className="badge badge-source">{r.releasePrefix(getReleaseDateLabel(item))}</span>
                    {item.metascore !== null && (
                      <span className="badge badge-meta">
                        {t.scoreCritics} {item.metascore}
                      </span>
                    )}
                    {Boolean(item.userScore) && item.userScore !== null && (
                      <span className="badge badge-user">
                        {t.scoreUsers} {formatScore(item.userScore, lang)}
                      </span>
                    )}
                    {item.ptBr && (
                      <span className="badge badge-ptbr">
                        {item.ptBr === 'dubbed' ? t.ptBrDubbed : t.ptBrSubtitled}
                      </span>
                    )}
                  </div>

                  {synopsis && <p className="release-synopsis">{synopsis}</p>}

                  <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
                    <a href={item.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      {item.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} aria-hidden="true" />
                    </a>
                    {item.itadUrl && (
                      <a href={item.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                        IsThereAnyDeal <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    )}
                    <a href={item.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                      <Play size={11} aria-hidden="true" /> Trailer
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => setSelectedItem(item)}
                    >
                      <Info size={13} aria-hidden="true" />
                      {t.expandLabel}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        labelledBy="release-modal-title"
        cardStyle={{ width: 'min(780px, 100%)' }}
      >
        {selectedItem && (
          <>
            <div className="modal-header">
              <h3 id="release-modal-title" style={{ margin: 0 }}>
                {selectedItem.title}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedItem(null)} aria-label={t.close}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="edition-box" style={{ marginTop: 0 }}>
              <div className="edition-cover-frame">
                <ReleaseCover item={selectedItem} lang={lang} />
              </div>

              <div className="edition-body">
                <div className="score-badges" style={{ marginBottom: '10px' }}>
                  <span className="badge badge-combined">
                    <Calendar size={12} aria-hidden="true" /> {getReleaseDateLabel(selectedItem)}
                  </span>
                  {selectedItem.wishlistRank && (
                    <span className="badge badge-recomp">
                      <Sparkles size={12} aria-hidden="true" /> #{selectedItem.wishlistRank} Steam Wishlist
                    </span>
                  )}
                  {selectedItem.metascore !== null && (
                    <span className="badge badge-meta">
                      {t.scoreCritics} {selectedItem.metascore}
                    </span>
                  )}
                  {Boolean(selectedItem.userScore) && selectedItem.userScore !== null && (
                    <span className="badge badge-user">
                      {t.scoreUsers} {formatScore(selectedItem.userScore, lang)}
                    </span>
                  )}
                  {selectedItem.ptBr && (
                    <span className="badge badge-ptbr">
                      {selectedItem.ptBr === 'dubbed' ? t.ptBrDubbed : t.ptBrSubtitled}
                    </span>
                  )}
                </div>

                <dl className="game-origin-dl">
                  <dt>{t.platforms}</dt>
                  <dd>{selectedItem.platforms.join(', ')}</dd>
                  <dt>{r.genreLabel}</dt>
                  <dd>{formatGenres(selectedItem.genre, lang)}</dd>
                  {(selectedItem.developer || selectedItem.publisher) && (
                    <>
                      <dt>{r.studioLabel}</dt>
                      <dd>
                        {selectedItem.developer && selectedItem.publisher && selectedItem.developer !== selectedItem.publisher
                          ? `${selectedItem.developer} / ${selectedItem.publisher}`
                          : selectedItem.developer || selectedItem.publisher}
                      </dd>
                    </>
                  )}
                  {(selectedItem.synopsis || selectedItem.synopsisEn || selectedItem.synopsisRu) && (
                    <>
                      <dt>{t.synopsis}</dt>
                      <dd>{pickLocalized(lang, selectedItem.synopsis, selectedItem.synopsisEn, selectedItem.synopsisRu)}</dd>
                    </>
                  )}
                </dl>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${watchSet.has(selectedItem.id) ? 'btn-primary' : ''}`}
                    aria-pressed={watchSet.has(selectedItem.id)}
                    onClick={() => onToggleWatchlist(selectedItem.id)}
                  >
                    {watchSet.has(selectedItem.id) ? (
                      <BookmarkCheck size={14} aria-hidden="true" />
                    ) : (
                      <Bookmark size={14} aria-hidden="true" />
                    )}
                    {watchSet.has(selectedItem.id) ? r.inWatchlist : r.addToWatchlist}
                  </button>
                  <a href={selectedItem.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                    {selectedItem.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} aria-hidden="true" />
                  </a>
                  {selectedItem.itadUrl && (
                    <a href={selectedItem.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      IsThereAnyDeal <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  {selectedItem.metacriticUrl && selectedItem.steamAppId && (
                    <a href={selectedItem.metacriticUrl} target="_blank" rel="noreferrer" className="quick-link-pill">
                      Metacritic <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  <a href={selectedItem.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                    <Play size={11} aria-hidden="true" /> {r.trailerLabel}
                  </a>
                </div>
              </div>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
