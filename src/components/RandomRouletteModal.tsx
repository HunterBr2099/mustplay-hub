import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Dices, ExternalLink, EyeOff, Gamepad2, ShoppingCart, Sparkles, X } from 'lucide-react';
import { sortGamesByMode, type RankedGame } from '../lib/ranking';
import { buildWhereToPlayLinks } from '../lib/whereToPlay';
import type { CatalogGame, GameStatus, RankingMode, UserState } from '../types/catalog';

interface RandomRouletteModalProps {
  open: boolean;
  gamesPool: CatalogGame[];
  initialMode: RankingMode;
  userState: UserState;
  onClose: () => void;
  onGoToGame: (gameId: string) => void;
  onSetStatus: (gameId: string, status: GameStatus) => void;
}

const MODE_LABELS: Array<{ mode: RankingMode; label: string }> = [
  { mode: 'combined', label: 'Média (2 juntos)' },
  { mode: 'critics', label: 'Só Críticos' },
  { mode: 'users', label: 'Só Usuários' },
];

export function RandomRouletteModal({
  open,
  gamesPool,
  initialMode,
  userState,
  onClose,
  onGoToGame,
  onSetStatus,
}: RandomRouletteModalProps) {
  const [mode, setMode] = useState<RankingMode>(initialMode);
  const [topLimit, setTopLimit] = useState<'all' | 100 | 50>('all');
  const [spinning, setSpinning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [winner, setWinner] = useState<RankedGame | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  const rankedPool = useMemo(() => {
    const ranked = sortGamesByMode(gamesPool, mode);
    const sliced = topLimit === 'all' ? ranked : ranked.slice(0, topLimit);
    return sliced.filter(({ game }) => {
      const st = userState.entries[game.id]?.status;
      return st !== 'completed' && st !== 'hidden';
    });
  }, [gamesPool, mode, topLimit, userState]);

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

  if (!open) return null;

  const activeItem = winner ?? rankedPool[currentIndex] ?? null;
  const activeStatus: GameStatus = activeItem ? (userState.entries[activeItem.game.id]?.status ?? 'unplayed') : 'unplayed';
  const quickLinks = winner && !spinning ? buildWhereToPlayLinks(winner.game).slice(0, 6) : [];

  function handleMarkAndMaybeNext(status: GameStatus) {
    if (!winner) return;
    onSetStatus(winner.game.id, activeStatus === status ? 'unplayed' : status);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="roulette-title">
      <div className="modal-card roulette-modal">
        <div className="modal-header">
          <h3 id="roulette-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Dices size={20} className={spinning ? 'dice-spin' : ''} />
            Roleta Must-Play
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        {/* Seletor de critério dentro da roleta */}
        <div className="roulette-controls">
          <div className="roulette-pill-group" role="group" aria-label="Critério do sorteio">
            {MODE_LABELS.map((item) => (
              <button
                key={item.mode}
                type="button"
                className={`btn btn-sm ${mode === item.mode ? 'btn-primary' : ''}`}
                disabled={spinning}
                onClick={() => setMode(item.mode)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            className="select"
            style={{ width: 'auto', minWidth: '130px' }}
            value={String(topLimit)}
            disabled={spinning}
            onChange={(e) => setTopLimit(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 50 | 100))}
            aria-label="Faixa do ranking"
          >
            <option value="all">Todos filtrados</option>
            <option value="100">Apenas Top 100</option>
            <option value="50">Apenas Top 50</option>
          </select>
        </div>

        {rankedPool.length === 0 ? (
          <div className="alert-box alert-info" style={{ marginTop: 0 }}>
            Nenhum jogo não zerado disponível nessa faixa/filtro.
          </div>
        ) : (
          <>
            <p style={{ margin: '0 0 10px', color: 'var(--muted)', fontSize: '0.85rem' }}>
              Sorteando entre <strong>{rankedPool.length}</strong> jogos não zerados ({MODE_LABELS.find((m) => m.mode === mode)?.label}).
            </p>

            <div className={`roulette-stage ${spinning ? 'is-spinning' : 'is-settled'}`}>
              {activeItem && (
                <div className="roulette-card">
                  <div className="roulette-cover-wrap">
                    {activeItem.game.coverUrl ? (
                      <img
                        src={activeItem.game.coverUrl}
                        alt={activeItem.game.title}
                        className="roulette-cover"
                      />
                    ) : (
                      <div className="cover-placeholder" style={{ height: '210px' }}>
                        Sem capa
                      </div>
                    )}
                  </div>

                  <div className="roulette-info">
                    <div className="roulette-rank-pill">
                      {spinning ? 'Girando...' : `Sorteado · #${activeItem.rank} (${MODE_LABELS.find((m) => m.mode === mode)?.label})`}
                    </div>
                    <h2 className="roulette-game-title">
                      {activeItem.game.title} {activeItem.game.year ? `(${activeItem.game.year})` : ''}
                    </h2>
                    <p style={{ margin: '4px 0 10px', color: 'var(--muted)', fontSize: '0.88rem' }}>
                      {activeItem.game.genre}
                      {activeItem.game.scores.criticPlatform ? ` · ${activeItem.game.scores.criticPlatform}` : ''}
                    </p>

                    <div className="score-badges">
                      {activeItem.game.scores.combinedScore !== null && (
                        <span className="badge badge-combined">
                          Média {activeItem.game.scores.combinedScore.toFixed(1)}
                        </span>
                      )}
                      {activeItem.game.scores.metascore !== null && (
                        <span className="badge badge-meta">Críticos {activeItem.game.scores.metascore}</span>
                      )}
                      {activeItem.game.scores.userScore !== null && (
                        <span className="badge badge-user">
                          Usuários {activeItem.game.scores.userScore.toFixed(1)}
                        </span>
                      )}
                      {activeItem.game.mainHours !== null && (
                        <span className="badge badge-source">
                          Main Story: ~{Math.round(activeItem.game.mainHours)} h
                        </span>
                      )}
                      {activeItem.game.hasRecomp && (
                        <span className="badge badge-recomp">
                          <Sparkles size={13} />
                          Recomp/Decomp PC
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {quickLinks.length > 0 && (
                <div className="quick-links-bar" style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                  <span className="quick-links-label">
                    <ShoppingCart size={13} /> Onde jogar / Comprar / Emuladores:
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
                        {lk.label} <ExternalLink size={11} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="roulette-actions">
              <button type="button" className="btn btn-primary" disabled={spinning} onClick={() => startSpin()}>
                <Dices size={16} className={spinning ? 'dice-spin' : ''} />
                {spinning ? 'Sorteando...' : 'Girar novamente'}
              </button>

              {winner && !spinning && (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm ${activeStatus === 'completed' ? 'btn-success-active' : ''}`}
                    onClick={() => handleMarkAndMaybeNext('completed')}
                  >
                    <Check size={15} />
                    {activeStatus === 'completed' ? 'Zerado' : 'Zerei'}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${activeStatus === 'playing' ? 'btn-blue-active' : ''}`}
                    onClick={() => handleMarkAndMaybeNext('playing')}
                  >
                    <Gamepad2 size={15} />
                    Jogando
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${activeStatus === 'hidden' ? 'btn-danger-active' : ''}`}
                    onClick={() => handleMarkAndMaybeNext('hidden')}
                  >
                    <EyeOff size={15} />
                    Ocultar
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onGoToGame(winner.game.id);
                      onClose();
                    }}
                  >
                    <ExternalLink size={15} />
                    Ver ficha
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
