import { useState } from 'react';
import { Check, ExternalLink, EyeOff, Gamepad2, Play, ShoppingCart, Sparkles, Star } from 'lucide-react';
import { useEditions } from '../lib/editions';
import { formatGenres } from '../lib/genres';
import { getTranslations, type Language } from '../lib/i18n';
import { buildEditionLinks } from '../lib/whereToPlay';
import type { CatalogGame, GameEdition, GameStatus, LibraryEntry, RankingMode, UserGameEntry } from '../types/catalog';

interface GameCardProps {
  game: CatalogGame;
  rank: number;
  rankingMode: RankingMode;
  lang: Language;
  entry?: UserGameEntry;
  owned?: LibraryEntry;
  onSetStatus: (gameId: string, status: GameStatus) => void;
  onSetReview?: (gameId: string, rating: number | null, note: string) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Manual',
  ygp: 'YGP',
  exophase: 'Exophase',
  recompachievements: 'RecompLauncher',
  steam: 'Steam',
  retroachievements: 'RetroAchievements',
  psn: 'PlayStation',
  xbox: 'Xbox',
  text: 'Importado',
};

function EditionBlock({ game, edition, lang }: { game: CatalogGame; edition: GameEdition; lang: Language }) {
  const t = getTranslations(lang);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [imgSrc, setImgSrc] = useState<string | null>(edition.coverUrl || game.coverUrl || null);
  const edLinks = buildEditionLinks(game, edition);
  const recompLinks = edLinks.filter((l) => l.kind === 'recomp');
  const emuLinks = edLinks.filter((l) => l.kind === 'emulator');
  const storeLinks = edLinks.filter((l) => l.kind === 'store');
  const synopsisText = lang === 'en' && edition.synopsisEn ? edition.synopsisEn : edition.synopsis;

  const handleImgError = () => {
    if (imgSrc && game.coverUrl && imgSrc !== game.coverUrl) {
      setImgSrc(game.coverUrl);
    } else {
      setImgSrc(null);
    }
  };

  return (
    <section className="edition-box">
      {imgSrc ? (
        <div className="edition-cover-frame">
          <img
            className="cover-backdrop"
            aria-hidden="true"
            loading="lazy"
            referrerPolicy="no-referrer"
            src={imgSrc}
            alt=""
          />
          <img
            className="edition-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
            src={imgSrc}
            alt={edition.coverAlt || `Capa de ${edition.title}`}
            onError={handleImgError}
          />
        </div>
      ) : (
        <div className="cover-placeholder">{lang === 'en' ? 'No cover available' : 'Sem capa disponível'}</div>
      )}

      <div className="edition-body">
        <h3>
          {edition.type} · {edition.title}
          {edition.year && !edition.title.includes(`(${edition.year})`) ? ` (${edition.year})` : ''}
        </h3>

        <dl className="game-origin-dl">
          {synopsisText && (
            <>
              <dt>{t.synopsis}</dt>
              <dd>{synopsisText}</dd>
            </>
          )}
          {edition.howToPlay && (
            <>
              <dt>{t.howToPlay}</dt>
              <dd>{edition.howToPlay}</dd>
            </>
          )}
          {edition.sourceUrl && (
            <>
              <dt>{t.source}</dt>
              <dd>
                <a href={edition.sourceUrl} target="_blank" rel="noreferrer">
                  {t.consultPage}
                </a>
              </dd>
            </>
          )}
          {edition.communityProjects.length > 0 && (
            <>
              <dt>{t.communityProjects}</dt>
              <dd>
                <ul className="community-projects">
                  {edition.communityProjects.map((proj) => (
                    <li key={`${proj.name}-${proj.url}`}>
                      {proj.url ? (
                        <a href={proj.url} target="_blank" rel="noreferrer">
                          {proj.name} (GitHub)
                        </a>
                      ) : (
                        <strong>{proj.name}</strong>
                      )}{' '}
                      ·{' '}
                      <a href="https://recomplauncher.com/?lang=pt-BR" target="_blank" rel="noreferrer">
                        RecompLauncher
                      </a>{' '}
                      · {proj.description}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
        </dl>

        {edLinks.length > 0 && (
          <div className="quick-links-bar" style={{ marginTop: '12px' }}>
            {recompLinks.length > 0 && (
              <div className="quick-links-group">
                <span className="quick-links-label">{t.recompLabel}</span>
                <div className="quick-links-list">
                  {recompLinks.map((lk) => (
                    <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" className="quick-link-pill kind-recomp">
                      {lk.label} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              </div>
            )}
            {emuLinks.length > 0 && (
              <div className="quick-links-group">
                <span className="quick-links-label">{t.emulatorLabel}</span>
                <div className="quick-links-list">
                  {emuLinks.map((lk) => (
                    <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                      {lk.label} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              </div>
            )}
            {storeLinks.length > 0 && (
              <div className="quick-links-group">
                <span className="quick-links-label">
                  <ShoppingCart size={12} /> {t.whereToBuy}
                </span>
                <div className="quick-links-list">
                  {storeLinks.map((lk) => (
                    <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      {lk.label} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="playtime-box">
          <h4>HowLongToBeat</h4>
          <div className="playtime-grid">
            {(
              [
                ['Main Story', edition.hltb.main, edition.hltb.mainHours],
                ['Main + Sides', edition.hltb.mainSides, edition.hltb.mainSidesHours],
                ['Completionist', edition.hltb.completionist, edition.hltb.completionistHours],
                ['All PlayStyles', edition.hltb.allPlayStyles, edition.hltb.allPlayStylesHours],
              ] as const
            ).map(([label, time, hours]) => (
              <div key={label} className="playtime-cell">
                <span>{label}</span>
                <strong>{time}</strong>
                <span className="playtime-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, hours ?? 0)}%` }} />
                </span>
              </div>
            ))}
          </div>
          {edition.hltb.url && (
            <p style={{ margin: '7px 0 0', color: 'var(--muted)' }}>
              {edition.hltb.note ? `${edition.hltb.note} · ` : ''}
              <a href={edition.hltb.url} target="_blank" rel="noreferrer">
                Abrir no HowLongToBeat
              </a>
            </p>
          )}
        </div>

        {edition.trailer && (
          edition.trailer.mode === 'iframe' ||
          edition.trailer.mode === 'video' ||
          edition.trailer.mode === 'file' ? (
            <details
              className="trailer-details"
              onToggle={(e) => setTrailerOpen((e.currentTarget as HTMLDetailsElement).open)}
            >
              <summary>{edition.trailer.summary || (lang === 'en' ? 'Watch trailer' : 'Assistir ao trailer')}</summary>
              {trailerOpen && (
                <div className="trailer-frame">
                  {edition.trailer.mode === 'iframe' && (
                    <iframe
                      src={edition.trailer.src}
                      title={edition.trailer.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  )}
                  {(edition.trailer.mode === 'file' || edition.trailer.mode === 'video') && (
                    <video controls preload="metadata" src={edition.trailer.src} />
                  )}
                  <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>
                    {lang === 'en' ? 'If the player fails to load, ' : 'Se o player não carregar, '}
                    <a href={edition.trailer.sourceUrl || edition.trailer.src} target="_blank" rel="noreferrer">
                      {lang === 'en' ? 'open directly on YouTube' : 'abra direto na fonte'}
                    </a>
                    .
                  </p>
                </div>
              )}
            </details>
          ) : (
            <div className="trailer-direct-wrap">
              <a
                href={edition.trailer.src}
                target="_blank"
                rel="noreferrer"
                className="quick-link-pill kind-emulator"
              >
                <Play size={12} />
                {lang === 'en' ? 'Search official trailer on YouTube' : 'Buscar trailer oficial no YouTube'}
                <ExternalLink size={11} />
              </a>
            </div>
          )
        )}
      </div>
    </section>
  );
}

function classifyEditionKind(ed: GameEdition): string {
  const raw = `${ed.type} ${ed.title}`.toLowerCase();
  if (/\bremake\b|part i\b|\b3d\b/.test(raw)) return 'Remake';
  if (/\bremaster|definitive edition|anniversary|hd\b/.test(raw)) return 'Remaster';
  if (/\bport\b/.test(raw)) return 'Port';
  if (/expandida|complete edition|royal|golden|director/.test(raw)) return 'Edição expandida';
  return ed.type || 'Edição';
}

function isSimplePort(ed: GameEdition, primary: GameEdition | undefined): boolean {
  if (!primary) return false;
  const kind = classifyEditionKind(ed);
  if (kind !== 'Port') return false;
  if (ed.communityProjects.length > 0) return false;
  // Se tem sinopse própria diferente da principal ou capa própria diferente, trata como edição completa
  const sameSynopsis = !ed.synopsis || ed.synopsis.trim() === (primary.synopsis || '').trim();
  const sameCover = !ed.coverUrl || ed.coverUrl === primary.coverUrl;
  return sameSynopsis && sameCover;
}

function CompactPortsBox({ game, ports, lang }: { game: CatalogGame; ports: GameEdition[]; lang: Language }) {
  const titleLabel = lang === 'en' ? 'Other official ports' : 'Outros ports oficiais';
  return (
    <section className="compact-ports-box">
      <h4>
        {titleLabel} ({ports.length})
      </h4>
      <ul className="compact-ports-list">
        {ports.map((port, idx) => {
          const links = buildEditionLinks(game, port);
          return (
            <li key={`${port.title}-${idx}`} className="compact-port-row">
              <div className="compact-port-title">
                <strong>{port.title}</strong>
                {port.sourceUrl && (
                  <a href={port.sourceUrl} target="_blank" rel="noreferrer">
                    {lang === 'en' ? 'Source' : 'Ficha'}
                  </a>
                )}
              </div>
              {links.length > 0 && (
                <div className="quick-links-list">
                  {links.map((lk) => (
                    <a
                      key={`${port.title}-${lk.url}`}
                      href={lk.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`quick-link-pill kind-${lk.kind}`}
                    >
                      {lk.label} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface GameSheetProps {
  game: CatalogGame;
  lang: Language;
  entry?: UserGameEntry;
  owned?: LibraryEntry;
}

/** Botões Zerei, Jogando e Ocultar. */
export function StatusActions({
  game,
  lang,
  entry,
  onSetStatus,
}: GameSheetProps & { onSetStatus: GameCardProps['onSetStatus'] }) {
  const t = getTranslations(lang);
  const status: GameStatus = entry?.status ?? 'unplayed';

  const toggleStatus = (target: GameStatus) => {
    onSetStatus(game.id, status === target ? 'unplayed' : target);
  };

  return (
    <div className="status-actions">
      <button
        type="button"
        className={`btn btn-sm ${status === 'completed' ? 'btn-success-active' : ''}`}
        onClick={() => toggleStatus('completed')}
      >
        <Check size={14} />
        {status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
      </button>
      <button
        type="button"
        className={`btn btn-sm ${status === 'playing' ? 'btn-blue-active' : ''}`}
        onClick={() => toggleStatus('playing')}
      >
        <Gamepad2 size={14} />
        {t.btnPlaying}
      </button>
      <button
        type="button"
        className={`btn btn-sm ${status === 'hidden' ? 'btn-danger-active' : ''}`}
        onClick={() => toggleStatus('hidden')}
      >
        <EyeOff size={14} />
        {status === 'hidden' ? t.btnHidden : t.btnHide}
      </button>
    </div>
  );
}

/** Selos e dados rápidos do jogo. */
export function GameFacts({ game, lang, entry, owned, rankingMode }: GameSheetProps & { rankingMode?: RankingMode }) {
  const t = getTranslations(lang);
  return (
    <div className="game-facts">
      <div className="score-badges">
        {game.scores.combinedScore !== null && (
          <span className="badge badge-combined" data-active={rankingMode === 'combined'}>
            {t.scoreAverage} {game.scores.combinedScore.toFixed(1)}
          </span>
        )}
        {game.scores.metascore !== null && (
          <span className="badge badge-meta" data-active={rankingMode === 'critics'}>
            {t.scoreCritics} {game.scores.metascore}
            {game.scores.criticCount ? ` (${game.scores.criticCount})` : ''}
          </span>
        )}
        {game.scores.userScore !== null && (
          <span className="badge badge-user" data-active={rankingMode === 'users'}>
            {t.scoreUsers} {game.scores.userScore.toFixed(1)}
            {game.scores.userCount ? ` (${game.scores.userCount.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')})` : ''}
          </span>
        )}
        {game.hasRecomp && (
          <span className="badge badge-recomp">
            <Sparkles size={13} />
            {game.recompCount} Recomp/Decomp PC
          </span>
        )}
        {game.ptBr && (
          <span className="badge badge-ptbr">
            {game.ptBr === 'dubbed'
              ? lang === 'en'
                ? 'PT-BR Audio & Sub'
                : 'PT-BR Dublado'
              : lang === 'en'
                ? 'PT-BR Subtitles'
                : 'PT-BR Legendas'}
          </span>
        )}
        {owned && <span className="badge">{t.ownedOnSteam(owned.hours)}</span>}
        {entry && (
          <span className="badge badge-source">
            {t.markedVia(SOURCE_LABELS[entry.source] ?? entry.source)}
          </span>
        )}
      </div>

      <div className="game-meta-line">
        <span>{formatGenres(game.genre, lang)}</span>
        {(game.developer || game.publisher) && (
          <span>
            ·{' '}
            {game.developer && game.publisher && game.developer !== game.publisher
              ? `${game.developer} / ${game.publisher}`
              : game.developer || game.publisher}
          </span>
        )}
        {game.scores.criticPlatform && <span>· {game.scores.criticPlatform}</span>}
        {game.scores.criticUrl && (
          <a href={game.scores.criticUrl} target="_blank" rel="noreferrer">
            {t.scoreCritics}
          </a>
        )}
        {game.scores.userUrl && (
          <a href={game.scores.userUrl} target="_blank" rel="noreferrer">
            {t.scoreUsers}
          </a>
        )}
      </div>
    </div>
  );
}

/** Ficha completa: plataformas, edições, tempos, onde jogar e nota pessoal. */
export function GameDetails({
  game,
  lang,
  entry,
  onSetReview,
}: GameSheetProps & { onSetReview?: GameCardProps['onSetReview'] }) {
  const t = getTranslations(lang);
  const { editions, failed, retry } = useEditions(game);
  const primaryEdition = editions?.[0];
  const extraEditions = editions?.slice(1) ?? [];
  const simplePorts = extraEditions.filter((ed) => isSimplePort(ed, primaryEdition));
  const richEditions = extraEditions.filter((ed) => !isSimplePort(ed, primaryEdition));
  const extraKinds = Array.from(new Set(extraEditions.map(classifyEditionKind)));

  return (
    <>
      {game.officialPlatforms && (
        <dl className="game-origin-dl">
          <dt>{t.platforms}</dt>
          <dd>
            {game.officialPlatforms}
            {game.officialLinks.length > 0 && (
              <>
                {' · '}
                {game.officialLinks.slice(0, 4).map((lk, i) => (
                  <span key={`${lk.url}-${i}`}>
                    {i > 0 ? ' · ' : ''}
                    <a href={lk.url} target="_blank" rel="noreferrer">
                      {lk.label}
                    </a>
                  </span>
                ))}
              </>
            )}
          </dd>
        </dl>
      )}

      {!editions && (
        <div className="sheet-loading" role="status">
          {failed ? (
            <>
              {t.sheetFailed}{' '}
              <button type="button" className="btn btn-sm" onClick={retry}>
                {t.tryAgain}
              </button>
            </>
          ) : (
            t.loadingSheet
          )}
        </div>
      )}

      {primaryEdition && <EditionBlock game={game} edition={primaryEdition} lang={lang} />}

      {extraEditions.length > 0 && (
        <details className="extra-editions-toggle">
          <summary>
            {t.otherVersions(extraEditions.length, extraKinds.join(' · '))}
          </summary>
          {richEditions.map((ed, idx) => (
            <EditionBlock key={`${game.id}-rich-${idx}`} game={game} edition={ed} lang={lang} />
          ))}
          {simplePorts.length > 0 && (
            <CompactPortsBox game={game} ports={simplePorts} lang={lang} />
          )}
        </details>
      )}

      {onSetReview && (
        <div className="personal-review-box">
          <div className="personal-review-rating">
            <span className="personal-review-label">
              <Star size={13} /> {lang === 'en' ? 'My rating:' : 'Minha nota:'}
            </span>
            <div className="rating-pills" role="group" aria-label={lang === 'en' ? 'Personal rating 1 to 10' : 'Nota pessoal de 1 a 10'}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                const active = entry?.personalRating === val;
                return (
                  <button
                    key={val}
                    type="button"
                    className={`rating-pill ${active ? 'active' : ''}`}
                    onClick={() => onSetReview(game.id, active ? null : val, entry?.personalNote ?? '')}
                    aria-pressed={active}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
          <input
            type="text"
            className="input personal-note-input"
            maxLength={180}
            placeholder={
              lang === 'en'
                ? 'Quick personal note (saved locally)...'
                : 'Comentário rápido pessoal (salvo neste navegador)...'
            }
            value={entry?.personalNote ?? ''}
            onChange={(e) => onSetReview(game.id, entry?.personalRating ?? null, e.target.value)}
          />
        </div>
      )}
    </>
  );
}

export function GameCard({ game, rank, rankingMode, lang, entry, owned, onSetStatus, onSetReview }: GameCardProps) {
  return (
    <article className="game-card">
      <div className="game-header">
        <h2 className="game-card-title">
          <span className="rank-num display">{rank}</span>
          {game.title} {game.year ? `(${game.year})` : ''}
        </h2>
        <StatusActions game={game} lang={lang} entry={entry} onSetStatus={onSetStatus} />
      </div>

      <GameFacts game={game} lang={lang} entry={entry} owned={owned} rankingMode={rankingMode} />
      <GameDetails game={game} lang={lang} entry={entry} onSetReview={onSetReview} />
    </article>
  );
}
