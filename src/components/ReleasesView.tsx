import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Calendar, ExternalLink, Flame, Play, Sparkles } from 'lucide-react';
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
  onToggleWatchlist: (id: string) => void;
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

export function ReleasesView({ data, lang, watchlist, onToggleWatchlist }: ReleasesViewProps) {
  const [tab, setTab] = useState<ReleaseFilterTab>('all');
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('all');
  const isEn = lang === 'en';
  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.items.filter((item) => {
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
  }, [data, tab, search, platform, watchSet]);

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
                ? 'Most-wishlisted upcoming games worldwide (Steam) + top critically acclaimed releases of the year (Metacritic 82+).'
                : 'Jogos mais aguardados do mundo (Steam Top Wishlisted) + maiores destaques recém-lançados do ano (Metacritic 82+).'}
            </p>
          </div>
        </div>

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
              : 'Sua lista "Na mira" está vazia. Clique em "Na mira" em qualquer lançamento abaixo para acompanhar aqui.'
            : isEn
              ? 'No releases match the current filters.'
              : 'Nenhum lançamento encontrado com os filtros atuais.'}
        </div>
      ) : (
        <div className="releases-grid">
          {filtered.map((item) => {
            const countdown = getCountdownBadge(item, lang);
            const watched = watchSet.has(item.id);
            const synopsis = isEn && item.synopsisEn ? item.synopsisEn : item.synopsis;
            return (
              <article key={item.id} className={`release-card ${watched ? 'is-watched' : ''}`}>
                <div className="release-cover-wrap">
                  {item.coverUrl ? (
                    <img
                      className="edition-cover"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      src={item.coverUrl}
                      alt={item.title}
                    />
                  ) : (
                    <div className="cover-placeholder">{isEn ? 'No cover' : 'Sem capa'}</div>
                  )}
                  <span className={`release-countdown tone-${countdown.tone}`}>
                    <Calendar size={11} /> {countdown.text}
                  </span>
                  {item.wishlistRank && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} /> #{item.wishlistRank}
                    </span>
                  )}
                </div>

                <div className="release-body">
                  <div className="release-top-row">
                    <div>
                      <h3 className="release-title">{item.title}</h3>
                      <div className="game-meta-line">
                        <span>{item.genre}</span>
                        {(item.developer || item.publisher) && (
                          <span>· {item.developer || item.publisher}</span>
                        )}
                        <span>· {item.platforms.join(', ')}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                      onClick={() => onToggleWatchlist(item.id)}
                    >
                      {watched ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                      {watched ? (isEn ? 'Watching' : 'Na mira') : isEn ? 'Watch' : 'Quero jogar'}
                    </button>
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
                    {item.metacriticUrl && item.steamAppId && (
                      <a href={item.metacriticUrl} target="_blank" rel="noreferrer" className="quick-link-pill">
                        Metacritic <ExternalLink size={11} />
                      </a>
                    )}
                    <a href={item.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                      <Play size={11} /> Trailer
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
