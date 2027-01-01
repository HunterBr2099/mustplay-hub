import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Gamepad2, Globe, Monitor, Search, Sparkles } from 'lucide-react';
import type { Language } from '../lib/i18n';

interface FreeToGameItem {
  id: number;
  title: string;
  thumbnail: string;
  short_description: string;
  game_url: string;
  genre: string;
  platform: string;
  publisher: string;
  developer: string;
  release_date: string;
  freetogame_profile_url: string;
}

const PAGE_STEP = 36;

export function FreeGamesView({ lang }: { lang: Language }) {
  const isEn = lang === 'en';
  const [items, setItems] = useState<FreeToGameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<'all' | 'pc' | 'browser'>('all');
  const [sortBy, setSortBy] = useState<'popularity' | 'release-date' | 'alphabetical'>('popularity');
  const [genre, setGenre] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/freetogame?platform=${platform}&sort-by=${sortBy}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: { items?: FreeToGameItem[] }) => {
        if (active) setItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => {
        if (active) setError(isEn ? 'Failed to load FreeToGame catalog.' : 'Não foi possível carregar o catálogo FreeToGame.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platform, sortBy, isEn]);

  const genres = useMemo(() => {
    const s = new Set<string>();
    for (const item of items) {
      if (item.genre) s.add(item.genre.trim());
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (genre !== 'all' && item.genre.trim() !== genre) return false;
      if (q) {
        const hay = `${item.title} ${item.genre} ${item.developer} ${item.publisher} ${item.short_description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, genre, search]);

  const visible = filtered.slice(0, visibleLimit);

  return (
    <section className="releases-view" aria-label={isEn ? 'Free-to-Play Games' : 'Jogos Grátis (FreeToGame)'}>
      <div className="releases-hero" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Sparkles size={22} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 style={{ margin: 0 }}>{isEn ? 'Free-to-Play Games' : 'Jogos Grátis (Free-to-Play)'}</h2>
          <span className="badge badge-combined">{items.length} jogos</span>
          <a
            href="https://www.freetogame.com/"
            target="_blank"
            rel="noreferrer"
            className="badge badge-source"
            style={{ textDecoration: 'none' }}
          >
            Dados via FreeToGame.com <ExternalLink size={11} aria-hidden="true" />
          </a>
        </div>
        <p style={{ margin: '8px 0 0', color: 'var(--muted)', maxWidth: '78ch' }}>
          {isEn
            ? 'Live directory of free-to-play PC and browser games powered by the FreeToGame API.'
            : 'Catálogo ao vivo de jogos 100% gratuitos para PC e navegador, alimentado pela FreeToGame API com desenvolvedora, publicadora e link direto.'}
        </p>
      </div>

      <div className="releases-toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: '32px', width: '100%' }}
            placeholder={isEn ? 'Search free game, genre, studio...' : 'Buscar jogo grátis, gênero, estúdio...'}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(PAGE_STEP);
            }}
          />
        </div>

        <select
          className="input"
          aria-label="Plataforma"
          value={platform}
          onChange={(e) => {
            setPlatform(e.target.value as 'all' | 'pc' | 'browser');
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">Todas plataformas</option>
          <option value="pc">PC (Windows)</option>
          <option value="browser">Navegador (Web)</option>
        </select>

        <select
          className="input"
          aria-label="Gênero"
          value={genre}
          onChange={(e) => {
            setGenre(e.target.value);
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">Todos os gêneros ({genres.length})</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Ordenação"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'popularity' | 'release-date' | 'alphabetical')}
        >
          <option value="popularity">Mais populares</option>
          <option value="release-date">Lançamentos recentes</option>
          <option value="alphabetical">Ordem alfabética</option>
        </select>
      </div>

      {loading ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Carregando jogos gratuitos da FreeToGame API...
        </div>
      ) : error ? (
        <div className="alert-box alert-error">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Nenhum jogo grátis encontrado com esses filtros.
        </div>
      ) : (
        <>
          <div className="freetogame-grid">
            {visible.map((item) => (
              <article key={item.id} className="freetogame-card">
                <div className="freetogame-thumb">
                  <img src={item.thumbnail} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
                  <span className="badge badge-meta freetogame-free-pill">GRÁTIS</span>
                </div>
                <div className="freetogame-body">
                  <div className="award-badges-row">
                    <span className="badge badge-combined">{item.genre}</span>
                    <span className="badge badge-source">
                      {item.platform.toLowerCase().includes('browser') ? (
                        <Globe size={11} aria-hidden="true" />
                      ) : (
                        <Monitor size={11} aria-hidden="true" />
                      )}{' '}
                      {item.platform}
                    </span>
                  </div>
                  <h3 className="award-game-title">{item.title}</h3>
                  <div className="award-meta-credits">
                    <span>
                      <strong>Dev:</strong> {item.developer}
                    </span>
                    <span>
                      <strong>Pub:</strong> {item.publisher}
                    </span>
                  </div>
                  <p className="freetogame-desc">{item.short_description}</p>
                  <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
                    <a href={item.game_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary">
                      <Gamepad2 size={13} aria-hidden="true" /> Jogar grátis <ExternalLink size={11} aria-hidden="true" />
                    </a>
                    <a href={item.freetogame_profile_url} target="_blank" rel="noreferrer" className="btn btn-sm">
                      Ficha <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {visible.length < filtered.length && (
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button type="button" className="btn btn-primary" onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}>
                Mostrar mais ({filtered.length - visible.length} restantes)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
