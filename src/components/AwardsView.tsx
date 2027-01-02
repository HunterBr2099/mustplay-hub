import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, LayoutGrid, List, Search, ShieldCheck, Star, Trophy } from 'lucide-react';
import { getAchievementSupport } from '../lib/achievementsInfo';
import { translateAwardCategory, type AwardItem, type AwardsCatalog } from '../lib/awards';
import { formatScore, type Language } from '../lib/i18n';
import { normalizeTitle } from '../lib/matching';
import type { CatalogGame, GameStatus, UserGameEntry } from '../types/catalog';

interface AwardsViewProps {
  data: AwardsCatalog | null;
  loading: boolean;
  lang: Language;
  catalogGames?: CatalogGame[];
  entries: Record<string, UserGameEntry>;
  completedTitles?: Set<string>;
  onSetStatus: (gameId: string, status: GameStatus) => void;
}

const ORG_TABS: Array<{ id: string; label: string; subtitle: string }> = [
  { id: 'all', label: 'Todas as organizações', subtitle: 'Agrupado por premiação' },
  { id: 'tga', label: 'The Game Awards', subtitle: 'Geoff Keighley · Dezembro' },
  { id: 'bafta', label: 'BAFTA Games Awards', subtitle: 'Academia Britânica · Abril' },
  { id: 'dice', label: 'D.I.C.E. Awards', subtitle: 'AIAS · Fevereiro' },
  { id: 'gdc', label: 'GDC Awards', subtitle: 'Desenvolvedores · Março' },
  { id: 'gja', label: 'Golden Joystick Awards', subtitle: 'Voto Popular · Novembro' },
  { id: 'steam', label: 'The Steam Awards', subtitle: 'Comunidade Steam · Inverno' },
];

const ORG_ORDER = ['tga', 'bafta', 'dice', 'gdc', 'gja', 'steam'];
const PAGE_STEP = 45;

export function AwardsView({
  data,
  loading,
  lang,
  catalogGames = [],
  entries,
  completedTitles,
  onSetStatus,
}: AwardsViewProps) {
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('2026');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyGoty, setOnlyGoty] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_STEP);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const isEn = lang === 'en';
  const items = data?.items ?? [];

  const availableOrgs = useMemo(() => {
    const present = new Set(items.map((i) => i.eventId));
    return ORG_TABS.filter((o) => o.id === 'all' || present.has(o.id));
  }, [items]);

  const catalogById = useMemo(() => {
    const map = new Map<string, CatalogGame>();
    for (const g of catalogGames) map.set(g.id, g);
    return map;
  }, [catalogGames]);

  const years = useMemo(() => {
    const s = new Set<number>();
    for (const item of items) s.add(item.year);
    return Array.from(s).sort((a, b) => b - a);
  }, [items]);

  const orgCountsForYear = useMemo(() => {
    const q = search.trim().toLowerCase();
    const counts: Record<string, number> = { all: 0 };
    for (const item of items) {
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) continue;
      if (onlyGoty && !item.isGoty) continue;
      if (categoryFilter !== 'all' && translateAwardCategory(item.category, lang) !== categoryFilter) continue;
      if (q) {
        const nomText = (item.nominees ?? []).map((n) => `${n.gameTitle} ${n.display}`).join(' ');
        const catLocalized = translateAwardCategory(item.category, lang);
        const hay = `${item.gameTitle} ${item.winner?.display ?? ''} ${nomText} ${item.eventName} ${item.category} ${catLocalized} ${item.developer} ${item.publisher} ${item.year}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      counts.all = (counts.all ?? 0) + 1;
      counts[item.eventId] = (counts[item.eventId] ?? 0) + 1;
    }
    return counts;
  }, [items, yearFilter, onlyGoty, categoryFilter, search, lang]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (eventFilter !== 'all' && item.eventId !== eventFilter) continue;
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) continue;
      const label = translateAwardCategory(item.category, lang);
      if (!map.has(label)) map.set(label, label);
    }
    return Array.from(map.keys()).sort((a, b) => a.localeCompare(b, lang));
  }, [items, eventFilter, yearFilter, lang]);

  const isTitleCompleted = (title: string, catalogId?: string | null): boolean => {
    if (catalogId) {
      if (entries[catalogId]) return entries[catalogId].status === 'completed';
    }
    if (completedTitles && completedTitles.has(normalizeTitle(title))) return true;
    return false;
  };

  // Ordena por Organização primeiro (para TGA sempre vir completo junto), depois Ano desc e GOTY primeiro
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (eventFilter !== 'all' && item.eventId !== eventFilter) return false;
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) return false;
      if (categoryFilter !== 'all' && translateAwardCategory(item.category, lang) !== categoryFilter) return false;
      if (onlyGoty && !item.isGoty) return false;
      if (q) {
        const nomText = (item.nominees ?? []).map((n) => `${n.gameTitle} ${n.display}`).join(' ');
        const catLocalized = translateAwardCategory(item.category, lang);
        const hay = `${item.gameTitle} ${item.winner?.display ?? ''} ${nomText} ${item.eventName} ${item.category} ${catLocalized} ${item.developer} ${item.publisher} ${item.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (yearFilter === 'all' && a.year !== b.year) return b.year - a.year;
      const ia = ORG_ORDER.indexOf(a.eventId);
      const ib = ORG_ORDER.indexOf(b.eventId);
      const oa = ia === -1 ? 99 : ia;
      const ob = ib === -1 ? 99 : ib;
      if (oa !== ob) return oa - ob;
      if (a.isGoty !== b.isGoty) return a.isGoty ? -1 : 1;
      return translateAwardCategory(a.category, lang).localeCompare(translateAwardCategory(b.category, lang), lang);
    });
    return list;
  }, [items, eventFilter, yearFilter, categoryFilter, onlyGoty, search, lang]);

  // Infinite scroll automático (sem botão "Mostrar mais")
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || visibleLimit >= filtered.length) return;
    const observer = new IntersectionObserver(
      (entriesObs) => {
        if (entriesObs.some((e) => e.isIntersecting)) {
          setVisibleLimit((n) => Math.min(filtered.length, n + PAGE_STEP));
        }
      },
      { rootMargin: '500px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [filtered.length, visibleLimit]);

  const visibleItems = filtered.slice(0, visibleLimit);

  const groupedByOrg = useMemo(() => {
    const groups = new Map<string, { id: string; name: string; subtitle: string; totalInOrg: number; items: AwardItem[] }>();
    const totalByOrg = new Map<string, number>();
    for (const it of filtered) totalByOrg.set(it.eventId, (totalByOrg.get(it.eventId) ?? 0) + 1);

    for (const item of visibleItems) {
      let g = groups.get(item.eventId);
      if (!g) {
        const meta = ORG_TABS.find((o) => o.id === item.eventId);
        g = {
          id: item.eventId,
          name: meta?.label ?? item.eventName,
          subtitle: meta?.subtitle ?? '',
          totalInOrg: totalByOrg.get(item.eventId) ?? 0,
          items: [],
        };
        groups.set(item.eventId, g);
      }
      g.items.push(item);
    }
    return Array.from(groups.values()).sort((a, b) => {
      const ia = ORG_ORDER.indexOf(a.id);
      const ib = ORG_ORDER.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [visibleItems, filtered]);

  const stats = useMemo(() => {
    const uniqueWinners = new Set<string>();
    const beatenWinners = new Set<string>();
    const counts = new Map<string, number>();
    let totalNominees = 0;
    for (const item of items) {
      const k = normalizeTitle(item.gameTitle);
      uniqueWinners.add(k);
      counts.set(item.gameTitle, (counts.get(item.gameTitle) ?? 0) + 1);
      if (isTitleCompleted(item.gameTitle, item.catalogId)) beatenWinners.add(k);
      totalNominees += (item.nominees ?? []).length;
    }
    const topGames = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    return {
      totalAwards: items.length,
      totalNominees,
      uniqueCount: uniqueWinners.size,
      beatenCount: beatenWinners.size,
      topGames,
    };
  }, [items, entries, completedTitles]);

  if (loading && !data) {
    return (
      <div className="empty-state" style={{ padding: '48px 16px', textAlign: 'center' }}>
        Carregando registro completo de premiações anuais...
      </div>
    );
  }

  const renderAwardCard = (item: AwardItem) => {
    const done = isTitleCompleted(item.gameTitle, item.catalogId);
    const matchedCat = item.catalogId ? catalogById.get(item.catalogId) : undefined;
    const ach = item.officialPlatforms
      ? getAchievementSupport({
          officialPlatforms: item.officialPlatforms,
          year: item.year,
          hasRecomp: item.hasRecomp,
        })
      : null;
    const nominees = item.nominees ?? [];

    return (
      <article
        key={item.id}
        className={`award-card ${item.isGoty ? 'is-goty' : ''} ${done ? 'is-completed' : ''}`}
      >
        <div className="award-card-cover">
          {item.coverUrl ? (
            <img src={item.coverUrl} alt={item.gameTitle} loading="lazy" referrerPolicy="no-referrer" />
          ) : (
            <div className="cover-placeholder" style={{ fontSize: '0.7rem', textAlign: 'center', padding: '6px' }}>
              <Trophy size={20} style={{ opacity: 0.5, marginBottom: '4px' }} />
              <span>{item.eventName}</span>
            </div>
          )}
          <span className="award-year-pill">{item.year}</span>
        </div>

        <div className="award-card-body">
          <div className="award-badges-row">
            <span className={`badge ${item.isGoty ? 'badge-goty' : 'badge-combined'}`}>
              <Trophy size={11} aria-hidden="true" /> {translateAwardCategory(item.category, lang)}
            </span>
            {matchedCat?.scores.combinedScore !== null && matchedCat?.scores.combinedScore !== undefined && (
              <span className="badge badge-combined">
                {isEn ? 'Avg' : 'Média'} {formatScore(matchedCat.scores.combinedScore, lang)}
              </span>
            )}
            {matchedCat?.scores.metascore !== null && matchedCat?.scores.metascore !== undefined && (
              <span className="badge badge-meta">
                {isEn ? 'Critics' : 'Críticos'} {matchedCat.scores.metascore}
              </span>
            )}
            {matchedCat?.scores.userScore !== null && matchedCat?.scores.userScore !== undefined && (
              <span className="badge badge-user">
                {isEn ? 'Users' : 'Usuários'} {formatScore(matchedCat.scores.userScore, lang)}
              </span>
            )}
          </div>

          <div className="award-winner-block">
            <span className="award-winner-tag">{isEn ? 'WINNER' : 'VENCEDOR'}</span>
            <h4 className="award-game-title">{item.winner?.display || item.gameTitle}</h4>
          </div>

          {(item.developer || item.publisher) && (
            <div className="award-meta-credits">
              {item.developer && (
                <span>
                  <strong>Dev:</strong> {item.developer}
                </span>
              )}
              {item.publisher && (
                <span>
                  <strong>Pub:</strong> {item.publisher}
                </span>
              )}
            </div>
          )}

          {ach && (
            <div className="award-ach-line" title={ach.detail}>
              <ShieldCheck size={13} aria-hidden="true" />
              <span className={`ach-pill kind-${ach.kind}`}>{ach.label}</span>
            </div>
          )}

          {nominees.length > 0 && (
            <div className="award-nominees-box">
              <div className="award-nominees-label">
                <Star size={11} aria-hidden="true" /> {isEn ? 'Nominees' : 'Indicados'} ({nominees.length}):
              </div>
              <ul className="award-nominees-list">
                {nominees.map((nom, idx) => {
                  const nomDone = isTitleCompleted(nom.gameTitle, nom.catalogId);
                  return (
                    <li key={`${item.id}-nom-${idx}`} className={nomDone ? 'is-nom-done' : ''}>
                      <span>{nom.display || nom.gameTitle}</span>
                      {nomDone && (
                        <span className="badge badge-meta" style={{ fontSize: '0.66rem', padding: '1px 5px' }}>
                          <Check size={10} aria-hidden="true" /> {isEn ? 'Beaten' : 'Zerado'}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {item.catalogId && (
            <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
              <button
                type="button"
                className={`btn btn-sm ${done ? 'btn-success-active' : ''}`}
                onClick={() => onSetStatus(item.catalogId!, done ? 'unplayed' : 'completed')}
              >
                <Check size={13} aria-hidden="true" />
                {done ? (isEn ? 'Beaten' : 'Zerado') : isEn ? 'Mark winner as beaten' : 'Marcar vencedor como zerado'}
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <section className="releases-view awards-view" aria-label={isEn ? 'Annual Game Awards' : 'Premiações Anuais de Jogos'}>
      <div className="releases-hero" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Trophy size={24} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 style={{ margin: 0 }}>{isEn ? 'Annual Game Awards' : 'Premiações Anuais de Jogos'}</h2>
          <span className="badge badge-combined">
            {stats.totalAwards} {isEn ? 'categories' : 'categorias'}
          </span>
          <span className="badge badge-source">
            {stats.totalNominees} {isEn ? 'nominees' : 'indicados'}
          </span>
          <span className="badge badge-meta">
            {stats.beatenCount} / {stats.uniqueCount} {isEn ? 'winners beaten' : 'vencedores zerados'}
          </span>
        </div>
        <p style={{ margin: '8px 0 0', color: 'var(--muted)', maxWidth: '82ch' }}>
          {isEn
            ? 'Organized by ceremony (The Game Awards, BAFTA Games, D.I.C.E. Awards, GDC Awards, and Golden Joystick), with automatic infinite scroll.'
            : 'Organizado por organização (The Game Awards, BAFTA Games, D.I.C.E. Awards, GDC Awards e Golden Joystick), com carregamento automático ao rolar a página.'}
        </p>

        {stats.topGames.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 }}>
              {isEn ? 'Most awarded:' : 'Mais premiados:'}
            </span>
            {stats.topGames.map(([title, count]) => (
              <button
                key={title}
                type="button"
                className="badge badge-source"
                style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                onClick={() => {
                  setYearFilter('all');
                  setEventFilter('all');
                  setCategoryFilter('all');
                  setSearch(title);
                  setVisibleLimit(PAGE_STEP);
                }}
              >
                <Award size={12} aria-hidden="true" /> {title} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="awards-org-tabs" role="tablist" aria-label={isEn ? 'Award ceremonies' : 'Organizações de premiação'}>
        {availableOrgs.map((org) => {
          const cnt = orgCountsForYear[org.id] ?? 0;
          const active = eventFilter === org.id;
          return (
            <button
              key={org.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`awards-org-pill ${active ? 'active' : ''}`}
              onClick={() => {
                setEventFilter(org.id);
                setCategoryFilter('all');
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <span>{org.id === 'all' && isEn ? 'All ceremonies' : org.label}</span>
              <span className="awards-org-count">{cnt}</span>
            </button>
          );
        })}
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
            placeholder={
              isEn
                ? 'Search winner, nominee, category, studio...'
                : 'Buscar vencedor, indicado, categoria, estúdio...'
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(PAGE_STEP);
            }}
          />
        </div>

        <select
          className="input"
          aria-label={isEn ? 'Filter by year' : 'Filtrar por ano'}
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value);
            setCategoryFilter('all');
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">{isEn ? 'All years' : 'Todos os anos'}</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label={isEn ? 'Filter by category' : 'Filtrar por categoria'}
          style={{ maxWidth: '260px' }}
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">
            {isEn ? `All categories (${categories.length})` : `Todas as categorias (${categories.length})`}
          </option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={onlyGoty}
            onChange={(e) => {
              setOnlyGoty(e.target.checked);
              if (e.target.checked) setYearFilter('all');
              setVisibleLimit(PAGE_STEP);
            }}
          />
          {isEn ? 'GOTY only' : 'Só GOTY'}
        </label>

        <div style={{ display: 'inline-flex', gap: '4px', marginLeft: 'auto' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('grid')}
            aria-label="Visualizar em grade"
          >
            <LayoutGrid size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('list')}
            aria-label="Visualizar em lista"
          >
            <List size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma premiação encontrada com esses filtros.
        </div>
      ) : (
        <>
          <div className="awards-org-sections">
            {groupedByOrg.map((group) => (
              <section key={group.id} className="awards-org-section">
                <header className="awards-org-header">
                  <div>
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Trophy size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                      {group.name}
                      <span className="badge badge-combined">{group.totalInOrg} categorias</span>
                    </h3>
                    {group.subtitle && (
                      <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>{group.subtitle}</p>
                    )}
                  </div>
                </header>
                <div className={viewMode === 'grid' ? 'awards-grid' : 'awards-list'}>
                  {group.items.map(renderAwardCard)}
                </div>
              </section>
            ))}
          </div>

          {visibleItems.length < filtered.length && (
            <div ref={sentinelRef} style={{ height: '32px', marginTop: '12px', textAlign: 'center', color: 'var(--muted)', fontSize: '0.82rem' }}>
              Carregando mais categorias...
            </div>
          )}
        </>
      )}
    </section>
  );
}
