import { useState } from 'react';
import { ChevronDown, ChevronUp, LayoutGrid, LayoutList, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';
import type { DecadeOption, FilterState, RankingMode, SortByOption } from '../types/catalog';

interface FilterBarProps {
  filters: FilterState;
  genres: string[];
  lang: Language;
  viewMode: 'list' | 'grid';
  onChangeViewMode: (mode: 'list' | 'grid') => void;
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

const PLATFORM_OPTIONS = [
  'PC',
  'Switch',
  'Switch 2',
  'PS5',
  'PS4',
  'PS3',
  'PS2',
  'PS1',
  'Xbox',
  'Nintendo 64',
  'GameCube',
  'Wii',
  'SNES',
  'Dreamcast',
  'DS',
  '3DS',
];

export function FilterBar({ filters, genres, lang, viewMode, onChangeViewMode, onChange, onReset }: FilterBarProps) {
  const t = getTranslations(lang);
  const [mobileOpen, setMobileOpen] = useState(false);
  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const activeFilterCount = [
    filters.genre !== 'all',
    filters.platform !== 'all',
    filters.maxHours !== null,
    Boolean(filters.decade && filters.decade !== 'all'),
    Boolean(filters.sortBy && filters.sortBy !== 'score'),
    filters.statusFilter !== 'all',
    filters.onlyRecomp,
    Boolean(filters.onlyPtBr),
    filters.onlyOfficialMustPlay,
    filters.topLimit === 'all',
  ].filter(Boolean).length;

  const rankingOptions: Array<{ mode: RankingMode; label: string; desc: string }> = [
    { mode: 'combined', label: t.rankCombined, desc: t.rankCombinedDesc },
    { mode: 'critics', label: t.rankCritics, desc: t.rankCriticsDesc },
    { mode: 'users', label: t.rankUsers, desc: t.rankUsersDesc },
  ];

  return (
    <section className="filter-panel" aria-label="Filtros e modo de ranking">
      <div className="ranking-tabs" role="tablist">
        {rankingOptions.map((opt) => (
          <button
            key={opt.mode}
            type="button"
            role="tab"
            aria-selected={filters.rankingMode === opt.mode}
            className={`rank-tab ${filters.rankingMode === opt.mode ? 'active' : ''}`}
            onClick={() => update('rankingMode', opt.mode)}
          >
            <span>{opt.label}</span>
            <small>{opt.desc}</small>
          </button>
        ))}
      </div>

      <div className="mobile-filter-bar">
        <input
          type="search"
          className="input"
          placeholder={t.searchPlaceholder}
          value={filters.search}
          onChange={(e) => update('search', e.target.value)}
        />
        <button
          type="button"
          className={`btn btn-sm mobile-filter-toggle ${mobileOpen ? 'btn-primary' : ''}`}
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
        >
          <SlidersHorizontal size={14} />
          {lang === 'en' ? 'Filters' : 'Filtros'}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          {mobileOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      <div className={`filter-collapsible ${mobileOpen ? 'is-open' : ''}`}>
        <div className="filter-row">
          <input
            type="search"
            className="input desktop-search-input"
            placeholder={t.searchPlaceholder}
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
          />

        <select
          className="select"
          value={filters.genre}
          onChange={(e) => update('genre', e.target.value)}
          aria-label={t.allGenres}
        >
          <option value="all">{t.allGenres}</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={filters.platform}
          onChange={(e) => update('platform', e.target.value)}
          aria-label={t.allPlatforms}
        >
          <option value="all">{t.allPlatforms}</option>
          {PLATFORM_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={filters.maxHours === null ? 'all' : String(filters.maxHours)}
          onChange={(e) => update('maxHours', e.target.value === 'all' ? null : Number(e.target.value))}
          aria-label={t.anyDuration}
        >
          <option value="all">{t.anyDuration}</option>
          <option value="10">{t.upTo10h}</option>
          <option value="20">{t.upTo20h}</option>
          <option value="40">{t.upTo40h}</option>
          <option value="70">{t.upTo70h}</option>
        </select>

        <select
          className="select"
          value={filters.decade ?? 'all'}
          onChange={(e) => update('decade', e.target.value as DecadeOption)}
          aria-label={lang === 'en' ? 'Decade' : 'Década'}
        >
          <option value="all">{lang === 'en' ? 'All decades' : 'Todas as décadas'}</option>
          <option value="1990s">{lang === 'en' ? '1990s & earlier' : 'Anos 90 e antes'}</option>
          <option value="2000s">{lang === 'en' ? '2000s (2000–2009)' : 'Anos 2000 (2000–2009)'}</option>
          <option value="2010s">{lang === 'en' ? '2010s (2010–2019)' : 'Anos 2010 (2010–2019)'}</option>
          <option value="2020s">{lang === 'en' ? '2020s (2020+)' : 'Anos 2020 (2020+)'}</option>
        </select>

        <select
          className="select"
          value={filters.sortBy ?? 'score'}
          onChange={(e) => update('sortBy', e.target.value as SortByOption)}
          aria-label={lang === 'en' ? 'Sort order' : 'Ordenação'}
        >
          <option value="score">{lang === 'en' ? 'Sort: Highest score' : 'Ordem: Maior nota'}</option>
          <option value="most_reviewed">{lang === 'en' ? 'Sort: Most reviewed' : 'Ordem: Mais avaliados'}</option>
          <option value="shortest">{lang === 'en' ? 'Sort: Shortest first (HLTB)' : 'Ordem: Mais curto (HLTB)'}</option>
          <option value="newest">{lang === 'en' ? 'Sort: Newest first' : 'Ordem: Mais novo'}</option>
          <option value="oldest">{lang === 'en' ? 'Sort: Chronological (oldest)' : 'Ordem: Cronológica (antigos)'}</option>
        </select>

        <select
          className="select"
          value={filters.statusFilter}
          onChange={(e) => update('statusFilter', e.target.value as FilterState['statusFilter'])}
          aria-label={t.anyStatus}
        >
          <option value="all">{t.anyStatus}</option>
          <option value="unplayed">{t.unplayed}</option>
          <option value="playing">{t.playing}</option>
          <option value="completed">{t.completed}</option>
          <option value="hidden">{t.hidden}</option>
          <option value="completed_or_hidden">
            {lang === 'en' ? 'Completed & hidden only' : 'Só zerados e ignorados'}
          </option>
        </select>
      </div>

      <div className="toggles-row">
        <div className="toggle-group">
          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={filters.hideCompleted}
              onChange={(e) => update('hideCompleted', e.target.checked)}
            />
            {t.hideCompleted}
          </label>

          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={filters.hideHidden}
              onChange={(e) => update('hideHidden', e.target.checked)}
            />
            {t.hideHidden}
          </label>

          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={filters.onlyRecomp}
              onChange={(e) => update('onlyRecomp', e.target.checked)}
            />
            {t.onlyRecomp}
          </label>

          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyPtBr)}
              onChange={(e) => update('onlyPtBr', e.target.checked)}
            />
            {lang === 'en' ? 'PT-BR official only' : 'Só com PT-BR oficial'}
          </label>

          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={filters.topLimit === 'all'}
              onChange={(e) => update('topLimit', e.target.checked ? 'all' : 100)}
            />
            {t.showBeyondTop100}
          </label>

          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={filters.onlyOfficialMustPlay}
              onChange={(e) => update('onlyOfficialMustPlay', e.target.checked)}
            />
            {t.officialMustPlay}
          </label>
        </div>

        <div className="filter-right-actions">
          <div className="view-mode-toggle" role="group" aria-label={lang === 'en' ? 'View mode' : 'Modo de visualização'}>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
              onClick={() => onChangeViewMode('list')}
              aria-pressed={viewMode === 'list'}
            >
              <LayoutList size={14} />
              {lang === 'en' ? 'List' : 'Lista'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
              onClick={() => onChangeViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid size={14} />
              {lang === 'en' ? 'Grid' : 'Grade'}
            </button>
          </div>

          <button type="button" className="btn btn-sm" onClick={onReset}>
            <RotateCcw size={14} />
            {t.clearFilters}
          </button>
        </div>
      </div>
      </div>
    </section>
  );
}
