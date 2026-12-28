import { useEffect, useState } from 'react';
import type { CatalogGame, GameEdition } from '../types/catalog';

const cache = new Map<string, Promise<GameEdition[]>>();

function fetchEditions(gameId: string): Promise<GameEdition[]> {
  let pending = cache.get(gameId);
  if (!pending) {
    pending = fetch(`/data/games/${encodeURIComponent(gameId)}.json?v=${__BUILD_ID__}`).then((resp) => {
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp.json() as Promise<GameEdition[]>;
    });
    pending.catch(() => cache.delete(gameId)); // falhou: a próxima tentativa busca de novo
    cache.set(gameId, pending);
  }
  return pending;
}

/** Edições completas de um jogo, inclusive as das versões unificadas no mesmo card. */
export async function loadEditions(game: Pick<CatalogGame, 'id' | 'mergedIds'>): Promise<GameEdition[]> {
  const groups = await Promise.all([game.id, ...(game.mergedIds ?? [])].map(fetchEditions));
  const seen = new Set<string>();
  return groups.flat().filter((edition) => {
    const key = edition.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function useEditions(game: CatalogGame): { editions: GameEdition[] | null; failed: boolean; retry: () => void } {
  const [editions, setEditions] = useState<GameEdition[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setEditions(null);
    setFailed(false);
    loadEditions(game).then(
      (loaded) => active && setEditions(loaded),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
    // O jogo é o mesmo enquanto o id for o mesmo; o objeto muda a cada troca de ranking
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, attempt]);

  return { editions, failed, retry: () => setAttempt((n) => n + 1) };
}
