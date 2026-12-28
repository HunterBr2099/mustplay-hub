import { BarChart3, Copy, Dices, Globe, ImageDown, MessageSquarePlus, Moon, RefreshCw, Sun, Trophy } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';

interface HeaderStatsProps {
  totalCatalog: number;
  visibleCount: number;
  completedCount: number;
  playingCount: number;
  completedHours: number;
  remainingHours: number;
  updatedAt: string;
  theme: 'dark' | 'light';
  lang: Language;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onOpenSync: () => void;
  onOpenStats: () => void;
  onOpenFeedback: () => void;
  onPickRandom: () => void;
  onCopyMarkdown: () => void;
  onDownloadShareCard: () => void;
}

export function HeaderStats({
  totalCatalog,
  visibleCount,
  completedCount,
  playingCount,
  completedHours,
  remainingHours,
  updatedAt,
  theme,
  lang,
  onToggleTheme,
  onToggleLang,
  onOpenSync,
  onOpenStats,
  onOpenFeedback,
  onPickRandom,
  onCopyMarkdown,
  onDownloadShareCard,
}: HeaderStatsProps) {
  const t = getTranslations(lang);
  const pct = totalCatalog > 0 ? Math.round((completedCount / totalCatalog) * 100) : 0;
  const locale = lang === 'en' ? 'en-US' : 'pt-BR';
  const formattedDate = updatedAt ? new Date(updatedAt).toLocaleDateString(locale) : 'recent';

  return (
    <header className="hero">
      <div className="hero-top">
        <div>
          <h1 className="hero-title">
            <Trophy size={26} />
            Must-Play Hub
            <span className="beta-pill">{t.betaPill}</span>
          </h1>
          <p className="hero-sub">{t.heroSub(formattedDate)}</p>
        </div>

        <div className="hero-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenSync}>
            <RefreshCw size={16} />
            {t.syncBacklog}
          </button>
          <button type="button" className="btn" onClick={onPickRandom}>
            <Dices size={16} />
            {t.randomPick}
          </button>
          <button type="button" className="btn" onClick={onOpenStats}>
            <BarChart3 size={16} />
            {lang === 'en' ? 'Stats' : 'Estatísticas'}
          </button>
          <button type="button" className="btn" onClick={onDownloadShareCard} title={lang === 'en' ? 'Download shareable PNG progress card' : 'Baixar cartão PNG do seu progresso para compartilhar'}>
            <ImageDown size={16} />
            {lang === 'en' ? 'Share Card' : 'Cartão PNG'}
          </button>
          <button type="button" className="btn" onClick={onCopyMarkdown} title="Copiar lista filtrada em Markdown para Discord">
            <Copy size={16} />
            {t.markdown}
          </button>
          <button type="button" className="btn" onClick={onOpenFeedback}>
            <MessageSquarePlus size={16} />
            {t.feedback}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onToggleLang}
            title={lang === 'pt-BR' ? 'Switch to English' : 'Mudar para Português (BR)'}
          >
            <Globe size={15} />
            {lang === 'pt-BR' ? 'PT-BR' : 'EN'}
          </button>
          <button type="button" className="btn" onClick={onToggleTheme} aria-label="Alternar tema">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">{t.showingNow}</div>
          <div className="stat-value">
            {visibleCount} <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>/ {totalCatalog}</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t.completedGames}</div>
          <div className="stat-value" style={{ color: 'var(--green)' }}>
            {completedCount} ({pct}%)
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t.playingNow}</div>
          <div className="stat-value" style={{ color: 'var(--blue)' }}>
            {playingCount}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t.remainingHours}</div>
          <div className="stat-value">{Math.round(remainingHours).toLocaleString(locale)} h</div>
          <div className="stat-sub">
            {lang === 'en'
              ? `${Math.round(completedHours).toLocaleString(locale)} h already completed`
              : `${Math.round(completedHours).toLocaleString(locale)} h já zeradas`}
          </div>
        </div>
      </div>

      <div className="progress-bar-wrap" aria-label={`${pct}%`}>
        <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
      </div>

      <details className="how-it-works">
        <summary>
          {lang === 'en' ? 'How does it work? (Quick 3-step guide & scoring formula)' : 'Como funciona? (Guia rápido em 3 passos e fórmula da nota)'}
        </summary>
        {lang === 'en' ? (
          <div className="how-it-works-body">
            <ol>
              <li>
                <strong>Choose your ranking:</strong> switch between <em>Combined Average</em> (<code>(Metascore + User Score × 10) / 2</code>), <em>Critics Only</em> (Metascore 90+), or <em>Users Only</em> (User Score 8.5+).
              </li>
              <li>
                <strong>Track your backlog:</strong> click <em>Sync Backlog</em> to import beaten games from Your Gamer Profile (YGP), Steam, Xbox, RetroAchievements, or RecompLauncher, or mark games manually. Everything stays saved in your browser.
              </li>
              <li>
                <strong>Pick what to play next:</strong> filter by genre, platform, duration, or PC Recomps, then spin the <em>Random Pick</em> roulette to decide your next game.
              </li>
            </ol>
          </div>
        ) : (
          <div className="how-it-works-body">
            <ol>
              <li>
                <strong>Escolha o ranking:</strong> alterne entre <em>Os 2 juntos (Média)</em> (<code>(Críticos + Usuários × 10) / 2</code>), <em>Só Críticos</em> (Metascore 90+) ou <em>Só Usuários</em> (User Score 8.5+).
              </li>
              <li>
                <strong>Sincronize o que já zerou:</strong> clique em <em>Sincronizar Backlog</em> para puxar jogos concluídos do Your Gamer Profile (YGP), Steam, Xbox, RetroAchievements ou RecompLauncher, ou marque manualmente. Tudo fica salvo no seu navegador.
              </li>
              <li>
                <strong>Decida o próximo jogo:</strong> filtre por gênero, plataforma, duração ou Recomp/Decomp de PC e gire a roleta em <em>Sortear jogo</em>.
              </li>
            </ol>
          </div>
        )}
      </details>
    </header>
  );
}
