import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Dices, ExternalLink, EyeOff, Gamepad2, ShoppingCart, Sparkles, X } from 'lucide-react';
import { formatGenres } from '../lib/genres';
import { formatHoursCompact, formatScore, getTranslations, type Language } from '../lib/i18n';
import { buildRoulettePool, type RankedGame } from '../lib/ranking';
import { buildWhereToPlayLinks } from '../lib/whereToPlay';
import type { CatalogGame, GameStatus, RankingMode, UserState } from '../types/catalog';
import { Modal } from './Modal';

interface RandomRouletteModalProps {
  open: boolean;
  lang: Language;
  allGames: CatalogGame[];
  gamesPool: CatalogGame[];
  initialMode: RankingMode;
  userState: UserState;
  onClose: () => void;
  onGoToGame: (gameId: string) => void;
  onSetStatus: (gameId: string, status: GameStatus) => void;
}

export function RandomRouletteModal({
  open,
  lang,
  allGames,
  gamesPool,
  initialMode,
  userState,
  onClose,
  onGoToGame,
  onSetStatus,
}: RandomRouletteModalProps) {
  const t = getTranslations(lang);
  const r = t.roulette;
  const [mode, setMode] = useState<RankingMode>(initialMode);
  const [topLimit, setTopLimit] = useState<'all' | 100 | 50>('all');
  const [spinning, setSpinning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [winner, setWinner] = useState<RankedGame | null>(null);
  const timerRef = useRef<number | null>(null);

  const modeLabels: Array<{ mode: RankingMode; label: string }> = [
    { mode: 'combined', label: r.modeCombined },
    { mode: 'critics', label: r.modeCritics },
    { mode: 'users', label: r.modeUsers },
  ];

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  const rankedPool = useMemo(
    () => buildRoulettePool(allGames, gamesPool, mode, topLimit, userState),
    [allGames, gamesPool, mode, topLimit, userState],
  );

  function clearSpinTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function startSpin(poolOverride?: RankedGame[]) {
    const targetPool = poolOverride ?? rankedPool;
    if (targetPool.length === 0) {
      setWinner(null);
      return;
    }
    clearSpinTimer();
    setSpinning(true);
    setWinner(null);

    const targetIdx = Math.floor(Math.random() * targetPool.length);
    const totalSteps = 20;
    let step = 0;

    function tick() {
      step += 1;
      if (step >= totalSteps) {
        setCurrentIndex(targetIdx);
        setWinner(targetPool[targetIdx]);
        setSpinning(false);
        return;
      }
      const nextIdx = Math.floor(Math.random() * targetPool.length);
      setCurrentIndex(nextIdx);
      const progress = step / totalSteps;
      const delay = Math.round(45 + Math.pow(progress, 2.3) * 240);
      timerRef.current = window.setTimeout(tick, delay);
    }

    tick();
  }

  useEffect(() => {
    if (open && rankedPool.length > 0) {
      startSpin(rankedPool);
    }
    return () => clearSpinTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, topLimit]);

  const activeItem = winner ?? rankedPool[currentIndex] ?? null;
  const activeStatus: GameStatus = activeItem ? (userState.entries[activeItem.game.id]?.status ?? 'unplayed') : 'unplayed';
  const quickLinks = winner && !spinning ? buildWhereToPlayLinks(winner.game, lang).slice(0, 6) : [];
  const activeModeLabel = modeLabels.find((m) => m.mode === mode)?.label ?? r.modeCombined;

  function handleMarkAndMaybeNext(status: GameStatus) {
    if (!winner) return;
    onSetStatus(winner.game.id, activeStatus === status ? 'unplayed' : status);
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="roulette-title" cardClassName="modal-card roulette-modal">
      <div className="modal-header">
        <h3 id="roulette-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Dices size={20} className={spinning ? 'dice-spin' : ''} aria-hidden="true" />
          {r.title}
        </h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="roulette-controls">
        <div className="roulette-pill-group" role="group" aria-label={r.modeGroupAria}>
          {modeLabels.map((item) => (
            <button
              key={item.mode}
              type="button"
              className={`btn btn-sm ${mode === item.mode ? 'btn-primary' : ''}`}
              aria-pressed={mode === item.mode}
              disabled={spinning}
              onClick={() => setMode(item.mode)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          className="select"
          style={{ width: 'auto', minWidth: '140px' }}
          value={String(topLimit)}
          disabled={spinning}
          onChange={(e) => setTopLimit(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 50 | 100))}
          aria-label={r.scopeAria}
        >
          <option value="all">{r.scopeAll}</option>
          <option value="100">{r.scope100}</option>
          <option value="50">{r.scope50}</option>
        </select>
      </div>

      {rankedPool.length === 0 ? (
        <div className="alert-box" style={{ marginTop: 0 }}>
          {r.emptyPool}
        </div>
      ) : (
        <>
          <p style={{ margin: '0 0 10px', color: 'var(--muted)' }}>
            {r.drawingFrom(rankedPool.length, activeModeLabel)}
          </p>

          <div className={`roulette-stage ${spinning ? 'is-spinning' : 'is-settled'}`}>
            {activeItem && (
              <div
                key={spinning ? `spin-${currentIndex}` : `win-${activeItem.game.id}`}
                className="roulette-card"
              >
                <div className="roulette-cover-wrap">
                  {activeItem.game.coverUrl ? (
                    <img src={activeItem.game.coverUrl} alt={activeItem.game.title} className="roulette-cover" />
                  ) : (
                    <div className="cover-placeholder" style={{ height: '210px' }}>
                      {t.noCover}
                    </div>
                  )}
                </div>

                <div className="roulette-info">
                  <div className="roulette-rank-pill">
                    {spinning ? r.spinning : r.pickedBadge(activeItem.rank, activeModeLabel)}
                  </div>
                  <h2 className="roulette-game-title">
                    {activeItem.game.title} {activeItem.game.year ? `(${activeItem.game.year})` : ''}
                  </h2>
                  <p style={{ margin: '4px 0 10px', color: 'var(--muted)' }}>
                    {formatGenres(activeItem.game.genre, lang)}
                    {activeItem.game.scores.criticPlatform ? ` · ${activeItem.game.scores.criticPlatform}` : ''}
                  </p>

                  <div className="score-badges">
                    {activeItem.game.scores.combinedScore !== null && (
                      <span className="badge badge-combined">
                        {t.scoreAverage} {formatScore(activeItem.game.scores.combinedScore, lang)}
                      </span>
                    )}
                    {activeItem.game.scores.metascore !== null && (
                      <span className="badge badge-meta">
                        {t.scoreCritics} {activeItem.game.scores.metascore}
                      </span>
                    )}
                    {activeItem.game.scores.userScore !== null && (
                      <span className="badge badge-user">
                        {t.scoreUsers} {formatScore(activeItem.game.scores.userScore, lang)}
                      </span>
                    )}
                    {activeItem.game.mainHours !== null && (
                      <span className="badge badge-source">
                        {formatHoursCompact(activeItem.game.mainHours, lang)}
                      </span>
                    )}
                    {activeItem.game.hasRecomp && (
                      <span className="badge badge-recomp">
                        <Sparkles size={13} aria-hidden="true" />
                        Recomp/Decomp PC
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {quickLinks.length > 0 && (
              <div
                className="quick-links-bar roulette-winner-links"
                style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}
              >
                <span className="quick-links-label">
                  <ShoppingCart size={13} aria-hidden="true" /> {r.whereToPlay}
                </span>
                <div className="quick-links-list">
                  {quickLinks.map((lk) => (
                    <a
                      key={lk.url}
                      href={lk.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`quick-link-pill kind-${lk.kind}`}
                    >
                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="roulette-actions">
            <button type="button" className="btn btn-primary" disabled={spinning} onClick={() => startSpin()}>
              <Dices size={16} className={spinning ? 'dice-spin' : ''} aria-hidden="true" />
              {spinning ? r.spinningBtn : r.spinAgain}
            </button>

            {winner && !spinning && (
              <div className="roulette-winner-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${activeStatus === 'completed' ? 'btn-success-active' : ''}`}
                  aria-pressed={activeStatus === 'completed'}
                  onClick={() => handleMarkAndMaybeNext('completed')}
                >
                  <Check size={15} aria-hidden="true" />
                  {activeStatus === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${activeStatus === 'playing' ? 'btn-blue-active' : ''}`}
                  aria-pressed={activeStatus === 'playing'}
                  onClick={() => handleMarkAndMaybeNext('playing')}
                >
                  <Gamepad2 size={15} aria-hidden="true" />
                  {t.btnPlaying}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${activeStatus === 'hidden' ? 'btn-danger-active' : ''}`}
                  aria-pressed={activeStatus === 'hidden'}
                  onClick={() => handleMarkAndMaybeNext('hidden')}
                >
                  <EyeOff size={15} aria-hidden="true" />
                  {t.btnHide}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onGoToGame(winner.game.id);
                    onClose();
                  }}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  {r.viewSheet}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
