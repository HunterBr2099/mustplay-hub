import { useRef } from 'react';
import { BarChart3, ChevronDown, Copy, Globe, ImageDown, MessageSquarePlus, Moon, Sun } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';

export type SiteSection = 'ranking' | 'releases' | 'timelines';

interface SiteHeaderProps {
  section: SiteSection;
  watchlistCount: number;
  theme: 'dark' | 'light';
  lang: Language;
  onChangeSection: (section: SiteSection) => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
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
  onToggleTheme,
  onToggleLang,
  onOpenSync,
  onOpenStats,
  onOpenFeedback,
  onCopyMarkdown,
  onDownloadShareCard,
}: SiteHeaderProps) {
  const t = getTranslations(lang);
  const menuRef = useRef<HTMLDetailsElement | null>(null);

  const sections: Array<{ id: SiteSection; label: string; count?: number }> = [
    { id: 'ranking', label: t.navRanking },
    { id: 'releases', label: t.navReleases, count: watchlistCount },
    { id: 'timelines', label: t.navTimelines },
  ];

  const menuItems = [
    { icon: BarChart3, label: t.menuStats, run: onOpenStats },
    { icon: ImageDown, label: t.menuShareCard, run: onDownloadShareCard },
    { icon: Copy, label: t.menuMarkdown, run: onCopyMarkdown },
    { icon: MessageSquarePlus, label: t.feedback, run: onOpenFeedback },
    { icon: Globe, label: t.menuLanguage, run: onToggleLang },
    { icon: theme === 'dark' ? Sun : Moon, label: theme === 'dark' ? t.menuLight : t.menuDark, run: onToggleTheme },
  ];

  return (
    <header className="site-header">
      <h1 className="site-name display">Must-Play Hub</h1>

      <nav className="site-nav" aria-label={t.navLabel}>
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            className="site-nav-link"
            aria-current={section === item.id ? 'page' : undefined}
            onClick={() => onChangeSection(item.id)}
          >
            {item.label}
            {item.count ? <span className="site-nav-count">{item.count}</span> : null}
          </button>
        ))}
      </nav>

      <div className="site-header-actions">
        <details
          ref={menuRef}
          className="site-menu"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}
        >
          <summary className="btn">
            {t.menuMore} <ChevronDown size={15} aria-hidden="true" />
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
          </div>
        </details>
        <button type="button" className="btn btn-primary" onClick={onOpenSync}>
          <span className="only-wide">{t.syncBacklog}</span>
          <span className="only-narrow">{t.syncShort}</span>
        </button>
      </div>
    </header>
  );
}
