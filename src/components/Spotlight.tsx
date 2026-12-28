import type { CSSProperties } from 'react';
import { largeCover, type GameArtMap } from '../lib/gameArt';
import { getTranslations, type Language } from '../lib/i18n';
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

export function Spotlight({ slots, active, art, lang, onSelect, onAnother, onOpenDetails }: SpotlightProps) {
  const t = getTranslations(lang);
  const { game, rank } = active.item;
  const gameArt = art[game.id];
  const hours = game.mainHours !== null ? Math.max(1, Math.round(game.mainHours)) : null;
  const cover = largeCover(game.coverUrl);

  const slotLabel = (slot: SpotlightSlot) => {
    if (slot.id === 'now') return slot.isPlaying ? t.spotContinue : t.spotStart;
    return { weekend: t.spotWeekend, twoWeeks: t.spotTwoWeeks, holidays: t.spotHolidays }[slot.id];
  };

  return (
    <section className="spotlight" aria-label={t.spotLabel}>
      {gameArt?.wide ? (
        <div
          key={game.id}
          className="spotlight-art is-wide"
          style={{ backgroundImage: `url(${gameArt.wide})`, '--focus': gameArt.focus ?? 0.5 } as CSSProperties}
          aria-hidden="true"
        />
      ) : (
        cover && (
          <div
            key={game.id}
            className="spotlight-art is-cover"
            style={{ backgroundImage: `url(${cover})` }}
            aria-hidden="true"
          />
        )
      )}
      <div className="spotlight-shade" aria-hidden="true" />

      <div className="spotlight-body">
        <div className="spotlight-text" aria-live="polite">
          {hours !== null && <p className="spotlight-hours display">{hours}h</p>}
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

        <div className="spotlight-slots" role="group" aria-label={t.spotQuestion}>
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
