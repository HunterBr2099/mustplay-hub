import type { Language } from '../lib/i18n';

export function HowItWorks({ lang }: { lang: Language }) {
  return (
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
              <strong>Track your backlog:</strong> click <em>Sync Backlog</em> to import beaten games from Your Gamer Profile (YGP), Xbox, RetroAchievements, or RecompLauncher, or mark games manually. Steam shows which games you already own. Everything stays saved in your browser.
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
              <strong>Sincronize o que já zerou:</strong> clique em <em>Sincronizar Backlog</em> para puxar jogos concluídos do Your Gamer Profile (YGP), Xbox, RetroAchievements ou RecompLauncher, ou marque manualmente. A Steam mostra quais jogos você já tem. Tudo fica salvo no seu navegador.
            </li>
            <li>
              <strong>Decida o próximo jogo:</strong> filtre por gênero, plataforma, duração ou Recomp/Decomp de PC e gire a roleta em <em>Sortear jogo</em>.
            </li>
          </ol>
        </div>
      )}
    </details>
  );
}
