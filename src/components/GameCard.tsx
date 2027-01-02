import { useEffect, useState } from 'react';
import { Check, CheckCircle2, ExternalLink, EyeOff, Gamepad2, Play, ShoppingCart, Sparkles, Star, Trophy } from 'lucide-react';
import { getAchievementSupport } from '../lib/achievementsInfo';
import { getAwardsForGame, getAwardShortLabel, getNominationsForGame, translateAwardCategory } from '../lib/awards';
import { useEditions } from '../lib/editions';
import { formatGenres } from '../lib/genres';
import { formatScore, getTranslations, pickLocalized, type Language, type Translations } from '../lib/i18n';
import { isCurrentYearCatalogGame } from '../lib/releases';
import { getTrophyGuideData } from '../lib/trophyGuide';
import { buildEditionLinks, inferStoreLabel } from '../lib/whereToPlay';
import type { CatalogGame, GameEdition, GameStatus, LibraryEntry, RankingMode, UserGameEntry } from '../types/catalog';
import { GameAwardsDetails } from './GameAwardsDetails';
import { GameLiveExtras, GameVersionsMixer, type MixerEditionTarget } from './GameLiveExtras';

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

function EditionBlock({
  game,
  edition,
  lang,
  hideScreenshots = false,
}: {
  game: CatalogGame;
  edition: GameEdition;
  lang: Language;
  hideScreenshots?: boolean;
}) {
  const t = getTranslations(lang);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const resolvedCover = edition.coverUrl || game.coverUrl || null;
  const [imgSrc, setImgSrc] = useState<string | null>(resolvedCover);

  useEffect(() => {
    setImgSrc(resolvedCover);
  }, [resolvedCover]);
  const edLinks = buildEditionLinks(game, edition, lang);
  const recompLinks = edLinks.filter((l) => l.kind === 'recomp');
  const emuLinks = edLinks.filter((l) => l.kind === 'emulator');
  const storeLinks = edLinks.filter((l) => l.kind === 'store');
  const synopsisText = pickLocalized(lang, edition.synopsis, edition.synopsisEn, edition.synopsisRu);
  const howToPlayText = pickLocalized(lang, edition.howToPlay, edition.howToPlayEn, edition.howToPlayRu);
  const editionType = classifyEditionKind(edition, t);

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
            alt={lang === 'pt-BR' ? edition.coverAlt || edition.title : edition.title}
            onError={handleImgError}
          />
        </div>
      ) : (
        <div className="cover-placeholder">{t.noCoverAvailable}</div>
      )}

      <div className="edition-body">
        <h3>
          {editionType} · {edition.title}
          {edition.year && !edition.title.includes(`(${edition.year})`) ? ` (${edition.year})` : ''}
        </h3>

        <dl className="game-origin-dl">
          {synopsisText && (
            <>
              <dt>{t.synopsis}</dt>
              <dd>{synopsisText}</dd>
            </>
          )}
          {howToPlayText && (
            <>
              <dt>{t.howToPlay}</dt>
              <dd>{howToPlayText}</dd>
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
                  {edition.communityProjects.map((proj) => {
                    const desc = pickLocalized(lang, proj.description, proj.descriptionEn, proj.descriptionRu);
                    return (
                      <li key={`${proj.name}-${proj.url}`}>
                        {proj.url ? (
                          <a href={proj.url} target="_blank" rel="noreferrer">
                            {proj.name} (GitHub)
                          </a>
                        ) : (
                          <strong>{proj.name}</strong>
                        )}{' '}
                        ·{' '}
                        <a
                          href={`https://recomplauncher.com/?lang=${lang === 'pt-BR' ? 'pt-BR' : 'en'}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          RecompLauncher
                        </a>
                        {desc ? ` · ${desc}` : ''}
                      </li>
                    );
                  })}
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
                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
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
                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
            {storeLinks.length > 0 && (
              <div className="quick-links-group">
                <span className="quick-links-label">
                  <ShoppingCart size={12} aria-hidden="true" /> {t.whereToBuy}
                </span>
                <div className="quick-links-list">
                  {storeLinks.map((lk) => (
                    <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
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
                [t.hltbLabels[0], edition.hltb.main, edition.hltb.mainHours],
                [t.hltbLabels[1], edition.hltb.mainSides, edition.hltb.mainSidesHours],
                [t.hltbLabels[2], edition.hltb.completionist, edition.hltb.completionistHours],
                [t.hltbLabels[3], edition.hltb.allPlayStyles, edition.hltb.allPlayStylesHours],
              ] as ReadonlyArray<readonly [string, string, number | null]>
            ).map(([label, time, hours]) => {
              const displayTime = time.trim().toLowerCase() === 'sem dado' ? t.noData : time;
              return (
                <div key={label} className="playtime-cell">
                  <span>{label}</span>
                  <strong>{displayTime}</strong>
                  <span className="playtime-bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, hours ?? 0)}%` }} />
                  </span>
                </div>
              );
            })}
          </div>
          {edition.hltb.url && (
            <p style={{ margin: '7px 0 0', color: 'var(--muted)' }}>
              {lang === 'pt-BR' && edition.hltb.note ? `${edition.hltb.note} · ` : ''}
              <a href={edition.hltb.url} target="_blank" rel="noreferrer">
                {t.openOnHltb}
              </a>
            </p>
          )}
        </div>

        {(() => {
          const guide = getTrophyGuideData(game, edition);
          const isEn = lang === 'en';
          const yesNo = (v: boolean | null) => (v === null ? null : v ? (isEn ? 'Yes' : 'Sim') : isEn ? 'No' : 'Não');
          return (
            <div className="trophy-guide-box">
              <h4 className="trophy-guide-title">
                <Trophy size={13} aria-hidden="true" />
                {isEn ? 'Platinum / 100% Achievement Guide' : 'Platina / 100% Conquistas (Roadmap)'}
                <span className={`ach-pill kind-${guide.achievementSupport.kind}`} title={guide.achievementSupport.detail}>
                  {guide.achievementSupport.label}
                </span>
              </h4>
              <p className="trophy-ach-detail">{guide.achievementSupport.detail}</p>

              {guide.hasCuratedMetrics ? (
                <div className="trophy-metrics-grid">
                  {guide.difficulty && (
                    <div className="trophy-metric">
                      <span>{isEn ? 'Difficulty' : 'Dificuldade'}</span>
                      <strong>{guide.difficulty}</strong>
                    </div>
                  )}
                  {guide.playthroughs && (
                    <div className="trophy-metric">
                      <span>{isEn ? 'Playthroughs' : 'Zeradas'}</span>
                      <strong>{guide.playthroughs}</strong>
                    </div>
                  )}
                  {guide.hours && (
                    <div className="trophy-metric">
                      <span>{isEn ? 'Hours (100%)' : 'Horas (100%)'}</span>
                      <strong>{guide.hours}</strong>
                    </div>
                  )}
                  <div className={`trophy-metric ${guide.missables ? 'is-warn' : 'is-ok'}`}>
                    <span>{isEn ? 'Missables' : 'Perdíveis'}</span>
                    <strong>{yesNo(guide.missables)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.online ? 'is-warn' : 'is-ok'}`}>
                    <span>Online</span>
                    <strong>{yesNo(guide.online)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.difficultySpecific ? 'is-warn' : 'is-ok'}`}>
                    <span>{isEn ? 'Difficulty Specific' : 'Por Dificuldade'}</span>
                    <strong>{yesNo(guide.difficultySpecific)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.paidDlcRequired ? 'is-warn' : 'is-ok'}`}>
                    <span>{isEn ? 'Paid DLC Req.' : 'DLC Pago p/ 100%'}</span>
                    <strong>{yesNo(guide.paidDlcRequired)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.postLaunchAchvs ? 'is-warn' : 'is-ok'}`}>
                    <span>{isEn ? 'Post-Launch' : 'Pós-lançamento'}</span>
                    <strong>{yesNo(guide.postLaunchAchvs)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.unobtainables ? 'is-danger' : 'is-ok'}`}>
                    <span>{isEn ? 'Unobtainables' : 'Impossíveis'}</span>
                    <strong>{yesNo(guide.unobtainables)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.condObtainables ? 'is-warn' : 'is-ok'}`}>
                    <span>{isEn ? 'Cond. Obtainable' : 'Condicionais'}</span>
                    <strong>{yesNo(guide.condObtainables)}</strong>
                  </div>
                  <div className={`trophy-metric ${guide.broken ? 'is-danger' : 'is-ok'}`}>
                    <span>{isEn ? 'Broken' : 'Bugadas'}</span>
                    <strong>{yesNo(guide.broken)}</strong>
                  </div>
                </div>
              ) : guide.hours ? (
                <p className="trophy-fallback-hours">
                  {isEn ? 'Estimated 100% time (HLTB): ' : 'Tempo estimado para 100% (HLTB): '}
                  <strong>{guide.hours}</strong>
                </p>
              ) : null}

              {guide.note && (
                <p className="trophy-ach-detail" style={{ marginTop: '8px', marginBottom: 0 }}>
                  {guide.note}
                </p>
              )}

              <div className="quick-links-list" style={{ marginTop: '8px' }}>
                {guide.links.map((lk) => (
                  <a
                    key={lk.url}
                    href={lk.url}
                    target="_blank"
                    rel="noreferrer"
                    className="quick-link-pill kind-recomp"
                  >
                    {lk.label} <ExternalLink size={11} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          );
        })()}

        {(() => {
          const guide = getTrophyGuideData(game, edition);
          const cleanEdTitle = edition.title
            .replace(/\s*\((PlayStation \d|PS\d|Xbox[^)]*|PC[^)]*|Nintendo[^)]*|GameCube|Wii|Switch|Remake)\)/gi, '')
            .replace(/\s*\(\d{4}\)\s*$/g, '')
            .trim();
          const edHow = `${edition.title} ${edition.howToPlay || ''}`;
          const isFanRecomp = /recompila[çc][aã]o|ship of harkinian|decomp/i.test(edition.howToPlay || '');
          const isPcEd = !isFanRecomp && /\b(pc|windows|steam)\b/i.test(edHow);
          const edSteamAppId =
            guide.steamAppId ||
            edition.sourceUrl?.match(/steampowered\.com\/app\/(\d+)/i)?.[1] ||
            (isPcEd
              ? game.officialLinks
                  .map((l) => l.url.match(/steampowered\.com\/app\/(\d+)/i)?.[1])
                  .find(Boolean) ?? null
              : null);

          return (
            <GameLiveExtras
              title={cleanEdTitle || game.title}
              year={edition.year ?? game.year}
              isPc={isPcEd}
              steamAppId={edSteamAppId}
              hideScreenshots={hideScreenshots}
              lang={lang}
            />
          );
        })()}

        {edition.trailer ? (
          edition.trailer.mode === 'iframe' ||
          edition.trailer.mode === 'video' ||
          edition.trailer.mode === 'file' ? (
            <details
              className="trailer-details"
              onToggle={(e) => setTrailerOpen((e.currentTarget as HTMLDetailsElement).open)}
            >
              <summary>{lang === 'pt-BR' ? edition.trailer.summary || t.watchTrailer : t.watchTrailer}</summary>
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
                    {t.playerLoadFailPrefix}
                    <a href={edition.trailer.sourceUrl || edition.trailer.src} target="_blank" rel="noreferrer">
                      {t.openSourceLink}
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
                <Play size={12} aria-hidden="true" />
                {t.searchTrailerYt}
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            </div>
          )
        ) : (
          <div className="trailer-direct-wrap">
            <a
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${edition.title} ${edition.year ?? ''} official trailer`)}`}
              target="_blank"
              rel="noreferrer"
              className="quick-link-pill kind-emulator"
            >
              <Play size={12} aria-hidden="true" />
              {t.searchTrailerYt}
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

function classifyEditionKind(ed: GameEdition, t: Translations): string {
  const raw = `${ed.type} ${ed.title}`.toLowerCase();
  if (/\bremake\b|part i\b|\b3d\b/.test(raw)) return t.editionKinds.remake;
  if (/\bremaster|definitive edition|anniversary|hd\b/.test(raw)) return t.editionKinds.remaster;
  if (/\bport\b/.test(raw)) return t.editionKinds.port;
  if (/expandida|complete edition|royal|golden|director/.test(raw)) return t.editionKinds.expanded;
  return ed.type === 'Original' ? 'Original' : t.editionKinds.edition;
}

function isSimplePort(ed: GameEdition, primary: GameEdition | undefined, t: Translations): boolean {
  if (!primary) return false;
  if (classifyEditionKind(ed, t) !== t.editionKinds.port) return false;
  if (ed.communityProjects.length > 0) return false;
  const sameSynopsis = !ed.synopsis || ed.synopsis.trim() === (primary.synopsis || '').trim();
  const sameCover = !ed.coverUrl || ed.coverUrl === primary.coverUrl;
  return sameSynopsis && sameCover;
}

function CompactPortsBox({ game, ports, lang }: { game: CatalogGame; ports: GameEdition[]; lang: Language }) {
  const t = getTranslations(lang);
  return (
    <section className="compact-ports-box">
      <h4>
        {t.otherOfficialPorts} ({ports.length})
      </h4>
      <ul className="compact-ports-list">
        {ports.map((port, idx) => {
          const links = buildEditionLinks(game, port, lang);
          return (
            <li key={`${port.title}-${idx}`} className="compact-port-row">
              <div className="compact-port-title">
                <strong>{port.title}</strong>
                {port.sourceUrl && (
                  <a href={port.sourceUrl} target="_blank" rel="noreferrer">
                    {t.sourceShort}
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
                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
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
        aria-pressed={status === 'completed'}
        onClick={() => toggleStatus('completed')}
      >
        <Check size={14} aria-hidden="true" />
        {status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
      </button>
      <button
        type="button"
        className={`btn btn-sm ${status === 'playing' ? 'btn-blue-active' : ''}`}
        aria-pressed={status === 'playing'}
        onClick={() => toggleStatus('playing')}
      >
        <Gamepad2 size={14} aria-hidden="true" />
        {t.btnPlaying}
      </button>
      <button
        type="button"
        className={`btn btn-sm ${status === 'hidden' ? 'btn-danger-active' : ''}`}
        aria-pressed={status === 'hidden'}
        onClick={() => toggleStatus('hidden')}
      >
        <EyeOff size={14} aria-hidden="true" />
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
            {t.scoreAverage} {formatScore(game.scores.combinedScore, lang)}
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
            {t.scoreUsers} {formatScore(game.scores.userScore, lang)}
            {game.scores.userCount ? ` (${game.scores.userCount.toLocaleString(lang)})` : ''}
          </span>
        )}
        {isCurrentYearCatalogGame(game.year) && game.year && (
          <span className="badge badge-new-release">
            <CheckCircle2 size={12} aria-hidden="true" />
            {t.catalogReleasedYear(game.year)}
          </span>
        )}
        {game.hasRecomp && (
          <span className="badge badge-recomp">
            <Sparkles size={13} aria-hidden="true" />
            {t.recompCountLabel(game.recompCount)}
          </span>
        )}
        {game.ptBr && (
          <span className="badge badge-ptbr">
            {game.ptBr === 'dubbed' ? t.ptBrDubbed : t.ptBrSubtitled}
          </span>
        )}
        {owned && <span className="badge">{t.ownedOnSteam(owned.hours)}</span>}
        {(() => {
          const awards = getAwardsForGame(game.title, game.id);
          const noms = getNominationsForGame(game.title, game.id);
          if (awards.length === 0 && noms.length === 0) return null;
          if (awards.length > 0) {
            const gotys = awards.filter((a) => a.isGoty);
            const primary = gotys[0] || awards[0];
            return (
              <span
                className="badge badge-goty"
                title={awards.map((a) => `${a.eventName} ${a.year}: ${translateAwardCategory(a.category, lang)}`).join(' · ')}
              >
                <Trophy size={11} aria-hidden="true" />
                {getAwardShortLabel(primary, lang)}
                {awards.length > 1 ? ` (+${awards.length - 1})` : ''}
              </span>
            );
          }
          return (
            <span
              className="badge badge-source"
              title={noms.map((n) => `Indicado: ${n.eventName} ${n.year} (${translateAwardCategory(n.category, lang)})`).join(' · ')}
            >
              <Star size={11} aria-hidden="true" /> {noms.length} {noms.length === 1 ? 'indicação' : 'indicações'}
            </span>
          );
        })()}
        {(() => {
          const ach = getAchievementSupport({
            officialPlatforms: game.officialPlatforms,
            year: game.year,
            hasRecomp: game.hasRecomp,
          });
          return (
            <span className={`badge ach-pill kind-${ach.kind}`} title={ach.detail}>
              {ach.label}
            </span>
          );
        })()}
        {entry && (
          <span className="badge badge-source">
            {t.markedVia(t.sourceLabels[entry.source] ?? entry.source)}
          </span>
        )}
      </div>

      <div className="game-meta-line">
        <span>{formatGenres(game.genre, lang)}</span>
        {game.developer && (
          <span>
            · <strong>Dev:</strong> {game.developer}
          </span>
        )}
        {game.publisher && (
          <span>
            · <strong>Pub:</strong> {game.publisher}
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
  const simplePorts = extraEditions.filter((ed) => isSimplePort(ed, primaryEdition, t));
  const richEditions = extraEditions.filter((ed) => !isSimplePort(ed, primaryEdition, t));
  const extraKinds = Array.from(new Set(extraEditions.map((ed) => classifyEditionKind(ed, t))));
  const platformsText = pickLocalized(
    lang,
    game.officialPlatforms,
    game.officialPlatformsEn,
    game.officialPlatformsRu,
  );

  return (
    <>
      {platformsText && (
        <dl className="game-origin-dl">
          <dt>{t.platforms}</dt>
          <dd>
            {platformsText}
            {game.officialLinks.length > 0 && (
              <>
                {' · '}
                {Array.from(new Map(game.officialLinks.map((lk) => [lk.url, lk])).values())
                  .slice(0, 4)
                  .map((lk, i) => (
                    <span key={lk.url}>
                      {i > 0 ? ' · ' : ''}
                      <a href={lk.url} target="_blank" rel="noreferrer">
                        {inferStoreLabel(lk.url, lk.label === 'Fonte' ? t.source : lk.label)}
                      </a>
                    </span>
                  ))}
              </>
            )}
          </dd>
        </dl>
      )}

      <GameAwardsDetails title={game.title} catalogId={game.id} lang={lang} />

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

      {primaryEdition && (
        <EditionBlock
          game={game}
          edition={primaryEdition}
          lang={lang}
          hideScreenshots={Boolean(editions && editions.length >= 2)}
        />
      )}

      {editions && editions.length >= 2 && (
        <GameVersionsMixer
          targets={editions.slice(0, 4).map((ed): MixerEditionTarget => {
            const gData = getTrophyGuideData(game, ed);
            const cleanTitle = ed.title
              .replace(/\s*\((PlayStation \d|PS\d|Xbox[^)]*|PC[^)]*|Nintendo[^)]*|GameCube|Wii|Switch|Remake)\)/gi, '')
              .replace(/\s*\(\d{4}\)\s*$/g, '')
              .trim();
            const isFanRecomp = /recompila[çc][aã]o|ship of harkinian|decomp/i.test(ed.howToPlay || '');
            const isPcEd = !isFanRecomp && /\b(pc|windows|steam)\b/i.test(`${ed.title} ${ed.howToPlay || ''}`);
            return {
              label: `${classifyEditionKind(ed, t)}${ed.year ? ` (${ed.year})` : ''}`,
              title: cleanTitle || game.title,
              year: ed.year ?? game.year,
              isPc: isPcEd,
              steamAppId:
                gData.steamAppId ||
                ed.sourceUrl?.match(/steampowered\.com\/app\/(\d+)/i)?.[1] ||
                null,
            };
          })}
          lang={lang}
        />
      )}

      {extraEditions.length > 0 && (
        <details className="extra-editions-toggle">
          <summary>{t.otherVersions(extraEditions.length, extraKinds.join(' · '))}</summary>
          {richEditions.map((ed, idx) => (
            <EditionBlock
              key={`${game.id}-rich-${idx}`}
              game={game}
              edition={ed}
              lang={lang}
              hideScreenshots={Boolean(editions && editions.length >= 2)}
            />
          ))}
          {simplePorts.length > 0 && <CompactPortsBox game={game} ports={simplePorts} lang={lang} />}
        </details>
      )}

      {onSetReview && (
        <div className="personal-review-box">
          <div className="personal-review-rating">
            <span className="personal-review-label">
              <Star size={13} aria-hidden="true" /> {t.myRating}
            </span>
            <div className="rating-pills" role="group" aria-label={t.personalRatingAria}>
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
            aria-label={t.personalNotePlaceholder}
            placeholder={t.personalNotePlaceholder}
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
