import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { largeCover, type GameArtMap } from '../lib/gameArt';
import { formatHoursCompact, getTranslations, type Language } from '../lib/i18n';
import { clamp, MOTION, prefersReducedMotion, useAnimatedNumber, useSlidingIndicator } from '../lib/motion';
import type { SpotlightSlot, SpotlightSlotId } from '../lib/spotlight';
import type { CatalogGame } from '../types/catalog';

interface SpotlightProps {
  slots: SpotlightSlot[];
  active: SpotlightSlot;
  art: GameArtMap;
  lang: Language;
  onSelect: (id: SpotlightSlotId) => void;
  onAnother: (slot: SpotlightSlot) => void;
  onOpenDetails: (game: CatalogGame, rank: number) => void;
}

interface SpotlightArtLayer {
  id: string;
  wide?: string;
  focus?: number;
  cover: string | null;
}

export function Spotlight({ slots, active, art, lang, onSelect, onAnother, onOpenDetails }: SpotlightProps) {
  const t = getTranslations(lang);
  const { game, rank } = active.item;
  const gameArt = art[game.id];
  const cover = largeCover(game.coverUrl);
  const sectionRef = useRef<HTMLElement | null>(null);
  const slotsRef = useRef<HTMLDivElement | null>(null);
  const slotIndicator = useSlidingIndicator(slotsRef, "[aria-pressed='true']", [active.id, lang, slots.length]);

  const currentArt: SpotlightArtLayer = {
    id: game.id,
    wide: gameArt?.wide,
    focus: gameArt?.focus,
    cover,
  };
  const previousArtRef = useRef<SpotlightArtLayer | null>(null);
  const [leavingArt, setLeavingArt] = useState<SpotlightArtLayer | null>(null);

  const animatedHours = useAnimatedNumber(game.mainHours, MOTION.counter);
  const hoursText = animatedHours !== null ? formatHoursCompact(animatedHours, lang) : null;

  // Crossfade duplo real entre artes para evitar flash escuro ao trocar o jogo em destaque
  useEffect(() => {
    const prev = previousArtRef.current;
    if (prev && prev.id !== game.id && !prefersReducedMotion()) {
      setLeavingArt(prev);
      const timer = window.setTimeout(() => {
        setLeavingArt((cur) => (cur?.id === prev.id ? null : cur));
      }, MOTION.spotlightCrossfade);
      previousArtRef.current = currentArt;
      return () => window.clearTimeout(timer);
    }
    previousArtRef.current = currentArt;
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, gameArt?.wide, gameArt?.focus, cover]);

  // Paralaxe cinematográfica sutil via CSS custom property (zero re-render no scroll)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      if (prefersReducedMotion() || window.innerWidth <= 720) {
        el.style.setProperty('--spot-p', '0');
        return;
      }
      const rect = el.getBoundingClientRect();
      const progress = rect.height > 0 ? clamp(-rect.top / rect.height, 0, 1) : 0;
      el.style.setProperty('--spot-p', progress.toFixed(4));
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const renderArtLayer = (layer: SpotlightArtLayer, leaving = false) => {
    const cls = leaving ? ' is-leaving' : '';
    if (layer.wide) {
      return (
        <div
          key={`${leaving ? 'leaving' : 'active'}-${layer.id}`}
          className={`spotlight-art is-wide${cls}`}
          style={{ backgroundImage: `url(${layer.wide})`, '--focus': layer.focus ?? 0.5 } as CSSProperties}
          aria-hidden="true"
        />
      );
    }
    if (layer.cover) {
      return (
        <div
          key={`${leaving ? 'leaving' : 'active'}-${layer.id}`}
          className={`spotlight-art is-cover${cls}`}
          style={{ backgroundImage: `url(${layer.cover})` }}
          aria-hidden="true"
        />
      );
    }
    return null;
  };

  const slotLabel = (slot: SpotlightSlot) => {
    if (slot.id === 'now') return slot.isPlaying ? t.spotContinue : t.spotStart;
    return { weekend: t.spotWeekend, twoWeeks: t.spotTwoWeeks, holidays: t.spotHolidays }[slot.id];
  };

  return (
    <section ref={sectionRef} className="spotlight" aria-label={t.spotLabel}>
      <div className="spotlight-stage-media" aria-hidden="true">
        {leavingArt && renderArtLayer(leavingArt, true)}
        {renderArtLayer(currentArt, false)}
      </div>
      <div className="spotlight-shade" aria-hidden="true" />

      <div className="spotlight-body">
        <div key={game.id} className="spotlight-text" aria-live="polite">
          <p className="spotlight-kicker">{t.spotTagline}</p>
          {hoursText !== null && (
            <p className="spotlight-hours-wrap">
              <span className="spotlight-hours display">{hoursText}</span>
              <span className="spotlight-hours-unit">{t.spotHoursUnit}</span>
            </p>
          )}
          <h2 className="spotlight-title display">{game.title}</h2>
          <p className="spotlight-note">
            {active.isPlaying ? t.spotNotePlaying(rank) : t.spotNote(rank, game.year)}
          </p>
        </div>

        <div className="spotlight-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onOpenDetails(game, rank)}>
            {t.spotWhere}
          </button>
          {active.optionCount > 1 && (
            <button type="button" className="btn btn-lg" onClick={() => onAnother(active)}>
              {t.spotAnother}
            </button>
          )}
        </div>

        <div
          ref={slotsRef}
          className={`spotlight-slots ${slotIndicator.visible ? 'has-indicator' : ''}`}
          role="group"
          aria-label={t.spotQuestion}
        >
          {slotIndicator.visible && (
            <span
              className="spotlight-slots-indicator"
              data-animated={slotIndicator.animated}
              style={{
                transform: `translate3d(${slotIndicator.x}px, ${slotIndicator.y}px, 0)`,
                width: `${slotIndicator.width}px`,
                height: `${slotIndicator.height}px`,
              }}
              aria-hidden="true"
            />
          )}
          {slots.map((slot) => (
            <button
              key={slot.id}
              type="button"
              className="spotlight-slot"
              aria-pressed={slot.id === active.id}
              onClick={() => onSelect(slot.id)}
            >
              <span className="spotlight-slot-label">{slotLabel(slot)}</span>
              <span className="spotlight-slot-game">{slot.item.game.title}</span>
              <span
                className="spotlight-slot-line"
                style={{ width: `${Math.min(100, slot.item.game.mainHours ?? 0)}%` }}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
