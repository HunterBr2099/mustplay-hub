import type { Language } from '../lib/i18n';

export function HowItWorks({ lang }: { lang: Language }) {
  if (lang === 'en') {
    return (
      <details className="how-it-works" data-scroll-reveal>
        <summary>How does it work? (Quick 3-step guide &amp; scoring formula)</summary>
        <div className="how-it-works-body">
          <ol>
            <li>
              <strong>Choose your ranking:</strong> switch between <em>Combined Average</em> (<code>(Metascore + User Score × 10) / 2</code>), <em>Critics Only</em> (Metascore 75+), or <em>Users Only</em> (User Score 7.5+). The list starts with the Top 100 and can expand to the full catalog, with an optional filter for the official Must-Play badge (90+ &amp; 15+ critic reviews).
            </li>
            <li>
              <strong>Track your backlog:</strong> click <em>Sync backlog</em> to import beaten games from Your Gamer Profile (YGP), Exophase, Xbox, RetroAchievements, or RecompLauncher, or mark games manually. Steam shows which games you already own. Everything stays saved in your browser.
            </li>
            <li>
              <strong>Pick what to play next:</strong> filter by genre, platform, duration, or PC Recomps, then spin the <em>Random pick</em> roulette to decide your next game.
            </li>
          </ol>
        </div>
      </details>
    );
  }

  if (lang === 'ru') {
    return (
      <details className="how-it-works" data-scroll-reveal>
        <summary>Как это работает? (Краткий гид в 3 шага и формула оценки)</summary>
        <div className="how-it-works-body">
          <ol>
            <li>
              <strong>Выберите рейтинг:</strong> переключайтесь между <em>Средней оценкой</em> (<code>(Metascore + User Score × 10) / 2</code>), <em>Только критики</em> (Metascore 75+) или <em>Только игроки</em> (User Score 7,5+). По умолчанию показан Топ-100 с возможностью раскрыть весь каталог и фильтром по значку Must-Play (90+ и 15+ рецензий).
            </li>
            <li>
              <strong>Отслеживайте бэклог:</strong> нажмите <em>Синхронизация</em>, чтобы импортировать пройденные игры из Your Gamer Profile (YGP), Exophase, Xbox, RetroAchievements или RecompLauncher, либо отмечайте вручную. Steam показывает игры из вашей библиотеки. Всё хранится локально в браузере.
            </li>
            <li>
              <strong>Выберите следующую игру:</strong> фильтруйте по жанру, платформе, длительности или ПК-рекомпиляциям и запустите рулетку <em>Случайная игра</em>.
            </li>
          </ol>
        </div>
      </details>
    );
  }

  return (
    <details className="how-it-works" data-scroll-reveal>
      <summary>Como funciona? (Guia rápido em 3 passos e fórmula da nota)</summary>
      <div className="how-it-works-body">
        <ol>
          <li>
            <strong>Escolha o ranking:</strong> alterne entre <em>Os 2 juntos (Média)</em> (<code>(Críticos + Usuários × 10) / 2</code>), <em>Só Críticos</em> (Metascore 75+) ou <em>Só Usuários</em> (Nota 7,5+). A lista começa no Top 100 com opção de expandir todo o catálogo e oferece filtro opcional para o selo oficial Must-Play (90+ e 15+ críticas).
          </li>
          <li>
            <strong>Sincronize o que já zerou:</strong> clique em <em>Sincronizar backlog</em> para puxar jogos concluídos do Your Gamer Profile (YGP), Exophase, Xbox, RetroAchievements ou RecompLauncher, ou marque manualmente. A Steam mostra quais jogos você já tem. Tudo fica salvo no seu navegador.
          </li>
          <li>
            <strong>Decida o próximo jogo:</strong> filtre por gênero, plataforma, duração ou Recomp/Decomp de PC e gire a roleta em <em>Sortear jogo</em>.
          </li>
        </ol>
      </div>
    </details>
  );
}
