import { memo, useEffect, useState, type CSSProperties } from 'react';
import { ChevronDown, EyeOff, Gamepad2, Trophy } from 'lucide-react';
import { getAwardsForGame, getAwardShortLabel, translateAwardCategory } from '../lib/awards';
import type { GameArt } from '../lib/gameArt';
import { formatHoursCompact, getTranslations, type Language } from '../lib/i18n';
import { MOTION, useExitPresence } from '../lib/motion';
import { isCurrentYearCatalogGame } from '../lib/releases';
import type { CatalogGame, GameStatus, LibraryEntry, RankingMode, UserGameEntry } from '../types/catalog';
import { GameDetails, GameFacts, StatusActions } from './GameCard';

interface GameRowProps {
  game: CatalogGame;
  rank: number;
  rankingMode: RankingMode;
  lang: Language;
  entry?: UserGameEntry;
  owned?: LibraryEntry;
  art?: GameArt;
  /** Cor própria do jogo; sem ela, vale o destaque do site. */
  tone?: string;
  onSetStatus: (gameId: string, status: GameStatus) => void;
  onSetReview: (gameId: string, rating: number | null, note: string) => void;
}

/**
 * Linha do ranking. A barra embaixo é o tempo para zerar: a largura toda vale 100 horas,
 * a mesma escala do controle de tempo dos filtros.
 */
export const GameRow = memo(function GameRow({
  game,
  rank,
  rankingMode,
  lang,
  entry,
  owned,
  art,
  tone,
  onSetStatus,
  onSetReview,
}: GameRowProps) {
  const t = getTranslations(lang);
  const [open, setOpen] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const { mounted: detailsMounted, state: detailsState } = useExitPresence(open, MOTION.accordion);

  useEffect(() => {
    setCoverFailed(false);
  }, [game.coverUrl]);
  const status: GameStatus = entry?.status ?? 'unplayed';
  const platform = game.scores.criticPlatform ?? game.scores.userPlatform;
  const detailsId = `details-${game.id}`;

  const toggle = (target: GameStatus) => onSetStatus(game.id, status === target ? 'unplayed' : target);

  return (
    <li
      id={`game-${game.id}`}
      data-flip-id={game.id}
      className={`game-row is-${status} ${open ? 'is-open' : ''}`}
      style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}
    >
      <div className="game-row-main">
        <span className="game-row-cover-frame">
          {game.coverUrl && !coverFailed ? (
            <img
              className="game-row-cover"
              src={game.coverUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <span className="game-row-cover" aria-hidden="true" />
          )}
        </span>
        <span className="game-row-rank display">{rank}</span>
        <div className="game-row-title">
          <h3>
            <button type="button" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((v) => !v)}>
              {game.title}
              <ChevronDown className="game-row-chevron" size={18} aria-hidden="true" />
            </button>
          </h3>
          <p>
            {[platform, game.year].filter(Boolean).join(', ')}
            {isCurrentYearCatalogGame(game.year) && game.year && (
              <span className="badge badge-new-release game-row-new">{t.catalogReleasedYear(game.year)}</span>
            )}
            {(() => {
              const awards = getAwardsForGame(game.title, game.id);
              if (awards.length === 0) return null;
              const top = awards.find((a) => a.isGoty) || awards[0];
              return (
                <span
                  className="badge badge-goty game-row-award"
                  title={awards.map((a) => `${a.eventName} ${a.year}: ${translateAwardCategory(a.category, lang)}`).join(' · ')}
                >
                  <Trophy size={10} aria-hidden="true" /> {getAwardShortLabel(top, lang)}
                </span>
              );
            })()}
            {owned && (
              <span className="game-row-owned" title={t.ownedOnSteam(owned.hours)}>
                {t.owned}
              </span>
            )}
            {status === 'playing' && <strong className="game-row-playing"> {t.btnPlaying}</strong>}
          </p>
        </div>
        <div className="game-row-metrics">
          <p className="game-row-score" data-active={rankingMode === 'combined'}>
            <strong>
              {game.scores.combinedScore !== null
                ? game.scores.combinedScore.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                : '–'}
            </strong>
            <span>{t.scoreAverage}</span>
          </p>
          <p className="game-row-score" data-active={rankingMode === 'critics'}>
            <strong>{game.scores.metascore ?? '–'}</strong>
            <span>{t.scoreCritics}</span>
          </p>
          <p className="game-row-score" data-active={rankingMode === 'users'}>
            <strong>{game.scores.userScore?.toLocaleString(lang, { minimumFractionDigits: 1 }) ?? '–'}</strong>
            <span>{t.scoreUsers}</span>
          </p>
          <p className="game-row-hours display">
            {game.mainHours !== null ? formatHoursCompact(game.mainHours, lang) : '–'}
          </p>
        </div>
        <div className="game-row-actions">
          <button
            type="button"
            className="icon-btn"
            aria-pressed={status === 'playing'}
            aria-label={`${t.btnPlaying}: ${game.title}`}
            title={t.btnPlaying}
            onClick={() => toggle('playing')}
          >
            <Gamepad2 size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-pressed={status === 'hidden'}
            aria-label={`${status === 'hidden' ? t.btnHidden : t.btnHide}: ${game.title}`}
            title={status === 'hidden' ? t.btnHidden : t.btnHide}
            onClick={() => toggle('hidden')}
          >
            <EyeOff size={18} />
          </button>
          <button
            type="button"
            className="beat-btn"
            aria-pressed={status === 'completed'}
            onClick={() => toggle('completed')}
          >
            {status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
          </button>
        </div>
      </div>
      <span
        className="time-line"
        style={{ '--hours': Math.min(100, game.mainHours ?? 0) } as CSSProperties}
        aria-hidden="true"
      />
      {detailsMounted && (
        <div id={detailsId} className="accordion-collapse" data-state={detailsState}>
          <div className="accordion-collapse-inner">
            <div className={`game-row-details ${art?.wide ? 'has-wide-band' : ''}`}>
              {art?.wide && (
                <div
                  className="game-row-band"
                  style={{ backgroundImage: `url(${art.wide})`, backgroundPositionX: `${(art.focus ?? 0.5) * 100}%` }}
                  aria-hidden="true"
                />
              )}
              {/* Em telas estreitas a linha só tem "Zerei"; aqui ficam os outros status */}
              <div className="game-row-status">
                <StatusActions game={game} lang={lang} entry={entry} onSetStatus={onSetStatus} />
              </div>
              <GameFacts game={game} lang={lang} entry={entry} owned={owned} rankingMode={rankingMode} />
              <GameDetails game={game} lang={lang} entry={entry} onSetReview={onSetReview} />
            </div>
          </div>
        </div>
      )}
    </li>
  );
});
