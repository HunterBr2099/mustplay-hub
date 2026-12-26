import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  ExternalLink,
  Flame,
  Info,
  LayoutGrid,
  LayoutList,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { normalizeTitle } from '../lib/matching';
import type { Language } from '../lib/i18n';

export interface ReleaseItem {
  id: string;
  title: string;
  kind: 'upcoming' | 'recent';
  wishlistRank: number | null;
  releaseDate: string | null;
  releaseLabelPt: string;
  releaseLabelEn: string;
  platforms: string[];
  genre: string;
  developer: string | null;
  publisher: string | null;
  coverUrl: string | null;
  synopsis: string;
  synopsisEn: string;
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
  lang: Language;
  watchlist: string[];
  completedTitleKeys: Set<string>;
  completedReleaseIds: string[];
  onToggleWatchlist: (id: string) => void;
  onToggleReleaseCompleted: (id: string) => void;
}

type ReleaseFilterTab = 'all' | 'upcoming' | 'recent' | 'watchlist';

function getCountdownBadge(item: ReleaseItem, lang: Language): { text: string; tone: 'soon' | 'today' | 'released' | 'tba' } {
  const isEn = lang === 'en';
  if (!item.releaseDate) {
    const lbl = isEn ? item.releaseLabelEn : item.releaseLabelPt;
    return { text: lbl || (isEn ? 'Coming soon' : 'Em breve'), tone: 'tba' };
  }
  const target = new Date(`${item.releaseDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { text: isEn ? item.releaseLabelEn : item.releaseLabelPt, tone: 'tba' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays > 0) {
    return {
      text: isEn ? `In ${diffDays} day${diffDays === 1 ? '' : 's'}` : `Faltam ${diffDays} dia${diffDays === 1 ? '' : 's'}`,
      tone: 'soon',
    };
  }
  if (diffDays === 0) {
    return { text: isEn ? 'Releases today!' : 'Lança hoje!', tone: 'today' };
  }
  const ago = Math.abs(diffDays);
  if (ago <= 45) {
    return {
      text: isEn ? `Out ${ago}d ago` : `Lançado há ${ago}d`,
      tone: 'released',
    };
  }
  return {
    text: target.toLocaleDateString(isEn ? 'en-US' : 'pt-BR'),
    tone: 'released',
  };
}

function ReleaseCover({ item, lang }: { item: ReleaseItem; lang: Language }) {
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
    return <div className="cover-placeholder">{lang === 'en' ? 'No cover' : 'Sem capa'}</div>;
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
        alt={item.title}
        onError={handleError}
      />
    </>
  );
}

export function ReleasesView({
  data,
  lang,
  watchlist,
  completedTitleKeys,
  completedReleaseIds,
  onToggleWatchlist,
  onToggleReleaseCompleted,
}: ReleasesViewProps) {
  const [tab, setTab] = useState<ReleaseFilterTab>('all');
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('all');
  const [hideCompleted, setHideCompleted] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('mustplay_releases_view_mode') as 'list' | 'grid') || 'grid';
  });
  const [selectedItem, setSelectedItem] = useState<ReleaseItem | null>(null);
  const isEn = lang === 'en';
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

      if (platform !== 'all') {
        const joined = item.platforms.join(' ').toLowerCase();
        if (!joined.includes(platform.toLowerCase())) return false;
      }

      if (q) {
        const hay = `${item.title} ${item.genre} ${item.developer ?? ''} ${item.publisher ?? ''} ${item.platforms.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, tab, search, platform, watchSet, hideCompleted, completedTitleKeys, completedReleaseSet]);

  if (!data) {
    return (
      <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
        {isEn ? 'Loading big releases radar...' : 'Carregando radar de grandes lançamentos...'}
      </div>
    );
  }

  return (
    <section aria-label={isEn ? 'Big Releases Radar' : 'Radar de Grandes Lançamentos'}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Flame size={20} style={{ color: 'var(--gold)' }} />
              {isEn ? 'Big Releases Radar' : 'Radar de Grandes Lançamentos'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--muted)' }}>
              {isEn
                ? 'Top wishlisted PC games (Steam), major console exclusives (PS5, Switch 2, Xbox) & critically acclaimed recent hits (Metacritic 82+).'
                : 'Jogos mais aguardados (Steam Wishlist), grandes exclusivos de consoles (PS5, Switch 2, Xbox) e destaques recém-lançados (Metacritic 82+).'}
            </p>
          </div>
        </div>

        <div className="toggles-row" style={{ marginTop: 0 }}>
          <div className="sync-tabs" role="tablist" style={{ marginBottom: 0 }}>
            <button type="button" className={`sync-tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
              {isEn ? `All (${data.items.length})` : `Todos (${data.items.length})`}
            </button>
            <button type="button" className={`sync-tab ${tab === 'upcoming' ? 'active' : ''}`} onClick={() => setTab('upcoming')}>
              {isEn ? `Upcoming (${data.meta.upcomingCount})` : `Em breve (${data.meta.upcomingCount})`}
            </button>
            <button type="button" className={`sync-tab ${tab === 'recent' ? 'active' : ''}`} onClick={() => setTab('recent')}>
              {isEn ? `Recent Hits (${data.meta.recentCount})` : `Recém-lançados (${data.meta.recentCount})`}
            </button>
            <button type="button" className={`sync-tab ${tab === 'watchlist' ? 'active' : ''}`} onClick={() => setTab('watchlist')}>
              {isEn ? `Watchlist (${watchlist.length})` : `Na minha mira (${watchlist.length})`}
            </button>
          </div>

          <div className="filter-right-actions">
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
              />
              {isEn ? 'Hide beaten' : 'Ocultar já zerados'}
            </label>

            <div className="view-mode-toggle" role="group" aria-label={isEn ? 'View mode' : 'Modo de visualização'}>
              <button
                type="button"
                className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
              >
                <LayoutList size={14} />
                {isEn ? 'List' : 'Lista'}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
              >
                <LayoutGrid size={14} />
                {isEn ? 'Grid' : 'Grade'}
              </button>
            </div>
          </div>
        </div>

        <div className="filter-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <input
            type="search"
            className="input"
            style={{ gridColumn: 'span 1' }}
            placeholder={isEn ? 'Search upcoming or recent game, studio, genre...' : 'Buscar lançamento, estúdio, gênero...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="all">{isEn ? 'All platforms' : 'Todas as plataformas'}</option>
            <option value="PC">PC</option>
            <option value="PlayStation 5">PS5</option>
            <option value="Xbox Series">Xbox Series X|S</option>
            <option value="Switch 2">Nintendo Switch 2</option>
            <option value="Switch">Nintendo Switch</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
          {tab === 'watchlist'
            ? isEn
              ? 'Your watchlist is empty. Click "Watch" on any release below to track it here.'
              : 'Sua lista "Na mira" está vazia. Clique em "Quero jogar" em qualquer lançamento abaixo para acompanhar aqui.'
            : isEn
              ? 'No releases match the current filters.'
              : 'Nenhum lançamento encontrado com os filtros atuais.'}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="game-grid">
          {filtered.map((item) => {
            const countdown = getCountdownBadge(item, lang);
            const watched = watchSet.has(item.id);
            return (
              <article key={item.id} className={`grid-card ${watched ? 'is-playing' : ''}`}>
                <button
                  type="button"
                  className="grid-cover-btn"
                  onClick={() => setSelectedItem(item)}
                  aria-label={`${item.title} - ${isEn ? 'Expand details' : 'Expandir detalhes'}`}
                >
                  <div className="grid-cover-frame">
                    <ReleaseCover item={item} lang={lang} />
                  </div>
                  <span className={`release-countdown tone-${countdown.tone}`}>
                    <Calendar size={11} /> {countdown.text}
                  </span>
                  {item.wishlistRank && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} /> #{item.wishlistRank}
                    </span>
                  )}
                </button>

                <div className="grid-card-body">
                  <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                    <h3 className="grid-title">{item.title}</h3>
                  </button>

                  <div className="grid-meta">
                    <span>{item.developer || item.genre}</span>
                  </div>

                  <div className="grid-scores">
                    {item.metascore !== null && <span className="badge badge-meta">{item.metascore}</span>}
                    {item.userScore !== null && <span className="badge badge-user">{item.userScore.toFixed(1)}</span>}
                    {item.ptBr && <span className="badge badge-ptbr">PT-BR</span>}
                    <span className="badge badge-source">{item.platforms[0]}</span>
                  </div>

                  <div className="grid-actions">
                    <button
                      type="button"
                      className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                      onClick={() => onToggleWatchlist(item.id)}
                      title={watched ? (isEn ? 'Watching' : 'Na mira') : isEn ? 'Watch' : 'Quero jogar'}
                    >
                      {watched ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
                    </button>
                    {item.kind === 'recent' && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isItemCompleted(item) ? 'btn-success-active' : ''}`}
                        onClick={() => onToggleReleaseCompleted(item.id)}
                        title={isItemCompleted(item) ? (isEn ? 'Beaten' : 'Zerado') : isEn ? 'Mark as beaten' : 'Marcar como zerado'}
                      >
                        <Check size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm grid-details-btn"
                      onClick={() => setSelectedItem(item)}
                    >
                      <Info size={13} />
                      {isEn ? 'Details' : 'Detalhes'}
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
            const synopsis = isEn && item.synopsisEn ? item.synopsisEn : item.synopsis;
            return (
              <article key={item.id} className={`release-card ${watched ? 'is-watched' : ''}`}>
                <button
                  type="button"
                  className="release-cover-wrap release-cover-clickable"
                  onClick={() => setSelectedItem(item)}
                  aria-label={`${item.title} - ${isEn ? 'Expand details' : 'Expandir detalhes'}`}
                >
                  <ReleaseCover item={item} lang={lang} />
                  <span className={`release-countdown tone-${countdown.tone}`}>
                    <Calendar size={11} /> {countdown.text}
                  </span>
                  {item.wishlistRank && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} /> #{item.wishlistRank}
                    </span>
                  )}
                </button>

                <div className="release-body">
                  <div className="release-top-row">
                    <div>
                      <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                        <h3 className="release-title">{item.title}</h3>
                      </button>
                      <div className="game-meta-line">
                        <span>{item.genre}</span>
                        {(item.developer || item.publisher) && (
                          <span>· {item.developer || item.publisher}</span>
                        )}
                        <span>· {item.platforms.join(', ')}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      {item.kind === 'recent' && (
                        <button
                          type="button"
                          className={`btn btn-sm ${isItemCompleted(item) ? 'btn-success-active' : ''}`}
                          onClick={() => onToggleReleaseCompleted(item.id)}
                        >
                          <Check size={14} />
                          {isItemCompleted(item) ? (isEn ? 'Beaten' : 'Zerado') : isEn ? 'Beat it' : 'Zerei'}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                        onClick={() => onToggleWatchlist(item.id)}
                      >
                        {watched ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                        {watched ? (isEn ? 'Watching' : 'Na mira') : isEn ? 'Watch' : 'Quero jogar'}
                      </button>
                    </div>
                  </div>

                  <div className="score-badges" style={{ marginTop: '6px' }}>
                    <span className="badge badge-source">
                      {isEn ? `Release: ${item.releaseLabelEn}` : `Lançamento: ${item.releaseLabelPt}`}
                    </span>
                    {item.metascore !== null && (
                      <span className="badge badge-meta">
                        {isEn ? 'Critics' : 'Críticos'} {item.metascore}
                      </span>
                    )}
                    {item.userScore !== null && (
                      <span className="badge badge-user">
                        {isEn ? 'Users' : 'Usuários'} {item.userScore.toFixed(1)}
                      </span>
                    )}
                    {item.ptBr && (
                      <span className="badge badge-ptbr">
                        {item.ptBr === 'dubbed'
                          ? isEn
                            ? 'PT-BR Audio & Sub'
                            : 'PT-BR Dublado'
                          : isEn
                            ? 'PT-BR Subtitles'
                            : 'PT-BR Legendas'}
                      </span>
                    )}
                  </div>

                  {synopsis && <p className="release-synopsis">{synopsis}</p>}

                  <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
                    <a href={item.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      {item.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} />
                    </a>
                    {item.itadUrl && (
                      <a href={item.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                        IsThereAnyDeal <ExternalLink size={11} />
                      </a>
                    )}
                    <a href={item.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                      <Play size={11} /> Trailer
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => setSelectedItem(item)}
                    >
                      <Info size={13} />
                      {isEn ? 'Expand' : 'Expandir'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedItem.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedItem(null);
          }}
        >
          <div className="modal-card" style={{ width: 'min(780px, 100%)' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>{selectedItem.title}</h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedItem(null)}
                aria-label={isEn ? 'Close' : 'Fechar'}
              >
                <X size={16} />
              </button>
            </div>

            <div className="edition-box" style={{ marginTop: 0 }}>
              <div className="edition-cover-frame">
                <ReleaseCover item={selectedItem} lang={lang} />
              </div>

              <div className="edition-body">
                <div className="score-badges" style={{ marginBottom: '10px' }}>
                  <span className="badge badge-combined">
                    <Calendar size={12} />{' '}
                    {isEn ? selectedItem.releaseLabelEn : selectedItem.releaseLabelPt}
                  </span>
                  {selectedItem.wishlistRank && (
                    <span className="badge badge-recomp">
                      <Sparkles size={12} /> #{selectedItem.wishlistRank} Steam Wishlist
                    </span>
                  )}
                  {selectedItem.metascore !== null && (
                    <span className="badge badge-meta">
                      {isEn ? 'Critics' : 'Críticos'} {selectedItem.metascore}
                    </span>
                  )}
                  {selectedItem.userScore !== null && (
                    <span className="badge badge-user">
                      {isEn ? 'Users' : 'Usuários'} {selectedItem.userScore.toFixed(1)}
                    </span>
                  )}
                  {selectedItem.ptBr && (
                    <span className="badge badge-ptbr">
                      {selectedItem.ptBr === 'dubbed'
                        ? isEn
                          ? 'PT-BR Audio & Sub'
                          : 'PT-BR Dublado'
                        : isEn
                          ? 'PT-BR Subtitles'
                          : 'PT-BR Legendas'}
                    </span>
                  )}
                </div>

                <dl className="game-origin-dl">
                  <dt>{isEn ? 'Platforms' : 'Plataformas'}</dt>
                  <dd>{selectedItem.platforms.join(', ')}</dd>
                  <dt>{isEn ? 'Genre' : 'Gênero'}</dt>
                  <dd>{selectedItem.genre}</dd>
                  {(selectedItem.developer || selectedItem.publisher) && (
                    <>
                      <dt>{isEn ? 'Studio' : 'Estúdio'}</dt>
                      <dd>
                        {selectedItem.developer && selectedItem.publisher && selectedItem.developer !== selectedItem.publisher
                          ? `${selectedItem.developer} / ${selectedItem.publisher}`
                          : selectedItem.developer || selectedItem.publisher}
                      </dd>
                    </>
                  )}
                  {(selectedItem.synopsis || selectedItem.synopsisEn) && (
                    <>
                      <dt>{isEn ? 'Synopsis' : 'Sinopse'}</dt>
                      <dd>{isEn && selectedItem.synopsisEn ? selectedItem.synopsisEn : selectedItem.synopsis}</dd>
                    </>
                  )}
                </dl>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${watchSet.has(selectedItem.id) ? 'btn-primary' : ''}`}
                    onClick={() => onToggleWatchlist(selectedItem.id)}
                  >
                    {watchSet.has(selectedItem.id) ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                    {watchSet.has(selectedItem.id)
                      ? isEn
                        ? 'In Watchlist'
                        : 'Na minha mira'
                      : isEn
                        ? 'Add to Watchlist'
                        : 'Quero jogar'}
                  </button>
                  <a href={selectedItem.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                    {selectedItem.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} />
                  </a>
                  {selectedItem.itadUrl && (
                    <a href={selectedItem.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      IsThereAnyDeal <ExternalLink size={11} />
                    </a>
                  )}
                  {selectedItem.metacriticUrl && selectedItem.steamAppId && (
                    <a href={selectedItem.metacriticUrl} target="_blank" rel="noreferrer" className="quick-link-pill">
                      Metacritic <ExternalLink size={11} />
                    </a>
                  )}
                  <a href={selectedItem.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                    <Play size={11} /> {isEn ? 'Watch Trailer' : 'Ver Trailer'}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
