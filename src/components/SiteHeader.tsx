import { useRef, type MouseEvent } from 'react';
import { BarChart3, ChevronDown, Copy, ImageDown, Menu, MessageSquarePlus, Moon, Sun } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';
import { useSlidingIndicator } from '../lib/motion';

export type SiteSection = 'ranking' | 'releases' | 'timelines' | 'coop' | 'awards' | 'free';

interface SiteHeaderProps {
  section: SiteSection;
  watchlistCount: number;
  theme: 'dark' | 'light';
  lang: Language;
  onChangeSection: (section: SiteSection) => void;
  onPreloadSection?: (section: SiteSection) => void;
  onPreloadSync?: () => void;
  onToggleTheme: (event?: MouseEvent<HTMLButtonElement>) => void;
  onChangeLang: (lang: Language) => void;
  onOpenSync: () => void;
  onOpenStats: () => void;
  onOpenFeedback: () => void;
  onCopyMarkdown: () => void;
  onDownloadShareCard: () => void;
}

export function SiteHeader({
  section,
  watchlistCount,
  theme,
  lang,
  onChangeSection,
  onPreloadSection,
  onPreloadSync,
  onToggleTheme,
  onChangeLang,
  onOpenSync,
  onOpenStats,
  onOpenFeedback,
  onCopyMarkdown,
  onDownloadShareCard,
}: SiteHeaderProps) {
  const t = getTranslations(lang);
  const menuRef = useRef<HTMLDetailsElement | null>(null);
  const langMenuRef = useRef<HTMLDetailsElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navIndicator = useSlidingIndicator(navRef, "[aria-current='page']", [section, lang, watchlistCount]);

  const langOptions: Array<{ code: Language; short: string; label: string }> = [
    { code: 'pt-BR', short: 'PT', label: 'Português' },
    { code: 'en', short: 'EN', label: 'English' },
    { code: 'ru', short: 'RU', label: 'Русский' },
  ];
  const currentLangShort = langOptions.find((o) => o.code === lang)?.short ?? 'PT';

  const sections: Array<{ id: SiteSection; label: string; count?: number }> = [
    { id: 'ranking', label: t.navRanking },
    { id: 'releases', label: t.navReleases, count: watchlistCount },
    { id: 'timelines', label: t.navTimelines },
    { id: 'coop', label: 'Co-op' },
    { id: 'awards', label: lang === 'en' ? 'Awards' : lang === 'ru' ? 'Награды' : 'Premiações' },
    { id: 'free', label: lang === 'en' ? 'Free' : lang === 'ru' ? 'Бесплатно' : 'Grátis' },
  ];

  const menuItems = [
    { icon: BarChart3, label: t.menuStats, run: onOpenStats },
    { icon: ImageDown, label: t.menuShareCard, run: onDownloadShareCard },
    { icon: Copy, label: t.menuMarkdown, run: onCopyMarkdown },
    { icon: MessageSquarePlus, label: t.feedback, run: onOpenFeedback },
  ];

  return (
    <header className="site-header">
      <h1 className="site-name display">
        <button
          type="button"
          className="site-name-btn"
          onClick={() => onChangeSection('ranking')}
        >
          Must-Play Hub
        </button>
      </h1>

      <nav ref={navRef} className={`site-nav ${navIndicator.visible ? 'has-indicator' : ''}`} aria-label={t.navLabel}>
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            className="site-nav-link"
            aria-current={section === item.id ? 'page' : undefined}
            onPointerEnter={() => onPreloadSection?.(item.id)}
            onFocus={() => onPreloadSection?.(item.id)}
            onClick={() => onChangeSection(item.id)}
          >
            {item.label}
            {item.count ? <span className="site-nav-count">{item.count}</span> : null}
          </button>
        ))}
        {navIndicator.visible && (
          <span
            className="site-nav-indicator"
            data-animated={navIndicator.animated}
            style={{
              transform: `translate3d(${navIndicator.x}px, 0, 0)`,
              width: `${navIndicator.width}px`,
            }}
            aria-hidden="true"
          />
        )}
      </nav>

      <div className="site-header-actions">
        <details
          ref={langMenuRef}
          className="site-menu header-lang-menu"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}
        >
          <summary className="btn header-lang-btn" aria-label={t.langSelectLabel}>
            {currentLangShort} <ChevronDown className="menu-chevron" size={14} aria-hidden="true" />
          </summary>
          <div className="site-menu-list header-lang-list">
            {langOptions.map((opt) => (
              <button
                key={opt.code}
                type="button"
                aria-current={lang === opt.code ? 'true' : undefined}
                onClick={() => {
                  if (langMenuRef.current) langMenuRef.current.open = false;
                  onChangeLang(opt.code);
                }}
              >
                <strong>{opt.short}</strong> <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </details>

        <button
          type="button"
          className="btn header-theme-btn"
          onClick={(e) => onToggleTheme(e)}
          aria-label={theme === 'dark' ? t.menuLight : t.menuDark}
          title={theme === 'dark' ? t.menuLight : t.menuDark}
        >
          <span key={theme} className="theme-icon-swap">
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </span>
        </button>

        <details
          ref={menuRef}
          className="site-menu header-more-menu"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}
        >
          <summary className="btn header-more-btn" aria-label={t.menuMore} title={t.menuMore}>
            <span className="only-desktop-header">
              {t.menuMore} <ChevronDown className="menu-chevron" size={15} aria-hidden="true" />
            </span>
            <Menu className="only-mobile-header" size={19} aria-hidden="true" />
          </summary>
          <div className="site-menu-list">
            {menuItems.map(({ icon: Icon, label, run }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (menuRef.current) menuRef.current.open = false;
                  run();
                }}
              >
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
            <div className="mobile-lang-section" role="group" aria-label={t.langSelectLabel}>
              <span className="mobile-lang-title">{t.menuLanguage}</span>
              <div className="mobile-lang-options">
                {langOptions.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    className="mobile-lang-pill"
                    aria-current={lang === opt.code ? 'true' : undefined}
                    onClick={() => {
                      if (menuRef.current) menuRef.current.open = false;
                      onChangeLang(opt.code);
                    }}
                  >
                    {opt.short}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </details>
        <button
          type="button"
          className="btn btn-primary header-sync-btn"
          onPointerEnter={onPreloadSync}
          onFocus={onPreloadSync}
          onClick={onOpenSync}
        >
          <span className="only-wide">{t.syncBacklog}</span>
          <span className="only-narrow">{t.syncShort}</span>
        </button>
      </div>
    </header>
  );
}
