import { memo, useEffect, useState, type CSSProperties } from 'react';
import { Check, Clock, EyeOff, Gamepad2, Info, Sparkles } from 'lucide-react';
import { formatGenres } from '../lib/genres';
import { formatHoursCompact, formatScore, getTranslations, type Language } from '../lib/i18n';
import { isCurrentYearCatalogGame } from '../lib/releases';
import type { CatalogGame, GameStatus, LibraryEntry, RankingMode, UserGameEntry } from '../types/catalog';

interface GameGridCardProps {
  game: CatalogGame;
  rank: number;
  rankingMode: RankingMode;
  lang: Language;
  entry?: UserGameEntry;
  owned?: LibraryEntry;
  /** Cor própria do jogo; sem ela, vale o destaque do site. */
  tone?: string;
  onSetStatus: (gameId: string, status: GameStatus) => void;
  onOpenDetails: (game: CatalogGame, rank: number) => void;
}

export const GameGridCard = memo(function GameGridCard({
  game,
  rank,
  rankingMode,
  lang,
  entry,
  owned,
  tone,
  onSetStatus,
  onOpenDetails,
}: GameGridCardProps) {
  const t = getTranslations(lang);
  const status: GameStatus = entry?.status ?? 'unplayed';
  const primaryEdition = game.editions[0];
  const resolvedCover = primaryEdition?.coverUrl || game.coverUrl || null;
  const [imgSrc, setImgSrc] = useState<string | null>(resolvedCover);

  useEffect(() => {
    setImgSrc(resolvedCover);
  }, [resolvedCover]);

  const toggleStatus = (target: GameStatus) => {
    onSetStatus(game.id, status === target ? 'unplayed' : target);
  };

  const mainTime = game.mainHours ? formatHoursCompact(game.mainHours, lang) : null;

  return (
    <article
      id={`game-${game.id}`}
      data-flip-id={game.id}
      data-glow-card
      className={`grid-card is-${status}`}
      style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}
    >
      <button
        type="button"
        className="grid-cover-btn"
        onClick={() => onOpenDetails(game, rank)}
        aria-label={t.viewDetailsAria(game.title)}
      >
        <div className="grid-cover-frame">
          {imgSrc ? (
            <>
              <img
                className="cover-backdrop"
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                src={imgSrc}
                alt=""
              />
              <img
                className="edition-cover"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                src={imgSrc}
                alt=""
                onError={() => {
                  if (imgSrc && game.coverUrl && imgSrc !== game.coverUrl) {
                    setImgSrc(game.coverUrl);
                  } else {
                    setImgSrc(null);
                  }
                }}
              />
            </>
          ) : (
            <div className="cover-placeholder">{t.noCover}</div>
          )}
        </div>
        <span className="grid-rank-badge display">{rank}</span>
        {game.hasRecomp && (
          <span className="grid-recomp-badge" title="Recomp/Decomp PC">
            <Sparkles size={11} aria-hidden="true" /> PC
          </span>
        )}
      </button>

      <div className="grid-card-body">
        <h3 className="grid-title">
          <button
            type="button"
            className="grid-title-btn"
            onClick={() => onOpenDetails(game, rank)}
          >
            {game.title} {game.year ? <span className="grid-year">({game.year})</span> : null}
          </button>
        </h3>

        <div className="grid-meta">
          <span>{game.developer || formatGenres(game.genre, lang)}</span>
          {mainTime && (
            <span className="grid-time">
              <Clock size={11} aria-hidden="true" /> {mainTime}
            </span>
          )}
        </div>

        <div className="grid-scores">
          {game.scores.combinedScore !== null && (
            <span className="badge badge-combined" data-active={rankingMode === 'combined'}>
              {formatScore(game.scores.combinedScore, lang)}
            </span>
          )}
          {game.scores.metascore !== null && (
            <span className="badge badge-meta" data-active={rankingMode === 'critics'}>
              {game.scores.metascore}
            </span>
          )}
          {game.scores.userScore !== null && (
            <span className="badge badge-user" data-active={rankingMode === 'users'}>
              {formatScore(game.scores.userScore, lang)}
            </span>
          )}
          {isCurrentYearCatalogGame(game.year) && game.year && (
            <span className="badge badge-new-release">{t.catalogReleasedYear(game.year)}</span>
          )}
          {owned && (
            <span className="badge" title={t.ownedOnSteam(owned.hours)}>
              {t.owned}
            </span>
          )}
          {game.ptBr && <span className="badge badge-ptbr">PT-BR</span>}
          {entry?.personalRating ? (
            <span className="badge badge-combined" title={entry.personalNote || t.myRating}>
              ★ {entry.personalRating}/10
            </span>
          ) : null}
        </div>

        <div className="grid-actions">
          <button
            type="button"
            className={`btn btn-sm ${status === 'completed' ? 'btn-success-active' : ''}`}
            onClick={() => toggleStatus('completed')}
            aria-pressed={status === 'completed'}
            aria-label={`${status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}: ${game.title}`}
            title={status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
          >
            <Check size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${status === 'playing' ? 'btn-blue-active' : ''}`}
            onClick={() => toggleStatus('playing')}
            aria-pressed={status === 'playing'}
            aria-label={`${t.btnPlaying}: ${game.title}`}
            title={t.btnPlaying}
          >
            <Gamepad2 size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${status === 'hidden' ? 'btn-danger-active' : ''}`}
            onClick={() => toggleStatus('hidden')}
            aria-pressed={status === 'hidden'}
            aria-label={`${status === 'hidden' ? t.btnHidden : t.btnHide}: ${game.title}`}
            title={status === 'hidden' ? t.btnHidden : t.btnHide}
          >
            <EyeOff size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-sm grid-details-btn"
            onClick={() => onOpenDetails(game, rank)}
          >
            <Info size={13} aria-hidden="true" />
            {t.detailsLabel}
          </button>
        </div>
      </div>
      <span
        className="time-line"
        style={{ '--hours': Math.min(100, game.mainHours ?? 0) } as CSSProperties}
        aria-hidden="true"
      />
    </article>
  );
});
