import type { BackupExtras, GameStatus, ImportedBackup, SyncSource, UserState } from '../types/catalog';
import { isAmbiguousRebootTitle, isMultiGameCollectionTitle } from './matching';

const STORAGE_KEY = 'mustplay_hub_user_v1';

export const DEFAULT_USER_STATE: UserState = {
  entries: {},
  profiles: {},
  lastSyncAt: {},
  dismissedMatches: [],
  syncedTitles: [],
  syncedBySource: {},
  library: {},
};

function sanitizeEntries(entries: UserState['entries']): UserState['entries'] {
  const clean: UserState['entries'] = {};
  for (const [gameId, entry] of Object.entries(entries)) {
    if (!entry) continue;
    // Remove falsos positivos antigos salvos antes das regras de coletâneas/reboots (preserva marcações manuais e confirmadas)
    if (entry.source !== 'manual' && entry.matchedTitle && !entry.matchedTitle.startsWith('Coletânea:')) {
      if (
        isMultiGameCollectionTitle(entry.matchedTitle) ||
        isAmbiguousRebootTitle(entry.matchedTitle) ||
        (gameId === 'tomb-raider' && /definitive edition/i.test(entry.matchedTitle)) ||
        (gameId === 'silent-hill' && /\bsilent hill\s+f\b/i.test(entry.matchedTitle)) ||
        (gameId === 'call-of-duty-modern-warfare-2' && /modern warfare\s+ii\b/i.test(entry.matchedTitle))
      ) {
        continue;
      }
    }
    clean[gameId] = entry;
  }
  return clean;
}

export function loadUserState(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_STATE;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    return {
      entries: sanitizeEntries(parsed.entries ?? {}),
      profiles: parsed.profiles ?? {},
      lastSyncAt: parsed.lastSyncAt ?? {},
      dismissedMatches: Array.isArray(parsed.dismissedMatches) ? parsed.dismissedMatches : [],
      syncedTitles: Array.isArray(parsed.syncedTitles) ? parsed.syncedTitles : [],
      syncedBySource: parsed.syncedBySource ?? {},
      library: parsed.library ?? {},
    };
  } catch {
    return DEFAULT_USER_STATE;
  }
}

export function saveUserState(state: UserState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function setGameStatusInState(
  state: UserState,
  gameId: string,
  status: GameStatus,
  source: SyncSource = 'manual',
  matchedTitle?: string,
): UserState {
  const nextEntries = { ...state.entries };
  const prev = nextEntries[gameId];
  if (status === 'unplayed' && !prev?.personalRating && !prev?.personalNote?.trim()) {
    delete nextEntries[gameId];
  } else {
    nextEntries[gameId] = {
      ...prev,
      status,
      source,
      updatedAt: new Date().toISOString(),
      matchedTitle: matchedTitle ?? prev?.matchedTitle,
    };
  }
  return { ...state, entries: nextEntries };
}

export function setGameReviewInState(
  state: UserState,
  gameId: string,
  personalRating: number | null,
  personalNote: string,
): UserState {
  const nextEntries = { ...state.entries };
  const prev = nextEntries[gameId];
  const trimmedNote = personalNote.trim();
  const normalizedRating =
    personalRating !== null && personalRating >= 1 && personalRating <= 10 ? Math.round(personalRating) : null;

  if (!normalizedRating && !trimmedNote && (!prev || prev.status === 'unplayed')) {
    delete nextEntries[gameId];
  } else {
    nextEntries[gameId] = {
      status: prev?.status ?? 'unplayed',
      source: prev?.source ?? 'manual',
      matchedTitle: prev?.matchedTitle,
      updatedAt: new Date().toISOString(),
      personalRating: normalizedRating,
      personalNote: trimmedNote || undefined,
    };
  }
  return { ...state, entries: nextEntries };
}

export function exportUserStateJson(state: UserState, extras: BackupExtras): string {
  return JSON.stringify(
    {
      schema: 'mustplay-hub-backup-v1',
      exportedAt: new Date().toISOString(),
      ...state,
      ...extras,
    },
    null,
    2,
  );
}

function toStringList(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : undefined;
}

export function parseImportedBackup(rawJson: string): ImportedBackup | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<UserState & BackupExtras> | null;
    // Sem um mapa de jogos válido o arquivo não é um backup: aceitar apagaria o progresso atual
    if (!parsed?.entries || typeof parsed.entries !== 'object' || Array.isArray(parsed.entries)) {
      return null;
    }

    const extras: ImportedBackup['extras'] = {};
    for (const key of ['watchlist', 'completedReleaseIds', 'timelineDoneIds', 'timelineDismissedIds'] as const) {
      const list = toStringList(parsed[key]);
      if (list) extras[key] = list;
    }

    return {
      state: {
        entries: sanitizeEntries(parsed.entries),
        profiles: parsed.profiles ?? {},
        lastSyncAt: parsed.lastSyncAt ?? {},
        dismissedMatches: toStringList(parsed.dismissedMatches) ?? [],
        syncedTitles: toStringList(parsed.syncedTitles) ?? [],
        syncedBySource: parsed.syncedBySource ?? {},
        library: parsed.library ?? {},
      },
      extras,
    };
  } catch {
    return null;
  }
}
