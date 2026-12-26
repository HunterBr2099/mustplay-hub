import type { GameStatus, SyncSource, UserState } from '../types/catalog';

const STORAGE_KEY = 'mustplay_hub_user_v1';

export const DEFAULT_USER_STATE: UserState = {
  entries: {},
  profiles: {},
  lastSyncAt: {},
  dismissedMatches: [],
};

export function loadUserState(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_STATE;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    return {
      entries: parsed.entries ?? {},
      profiles: parsed.profiles ?? {},
      lastSyncAt: parsed.lastSyncAt ?? {},
      dismissedMatches: Array.isArray(parsed.dismissedMatches) ? parsed.dismissedMatches : [],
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
  if (status === 'unplayed') {
    delete nextEntries[gameId];
  } else {
    nextEntries[gameId] = {
      status,
      source,
      updatedAt: new Date().toISOString(),
      matchedTitle,
    };
  }
  return { ...state, entries: nextEntries };
}

export function exportUserStateJson(state: UserState): string {
  return JSON.stringify(
    {
      schema: 'mustplay-hub-backup-v1',
      exportedAt: new Date().toISOString(),
      ...state,
    },
    null,
    2,
  );
}

export function parseImportedBackup(rawJson: string): UserState | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<UserState>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object') {
      return null;
    }
    return {
      entries: parsed.entries ?? {},
      profiles: parsed.profiles ?? {},
      lastSyncAt: parsed.lastSyncAt ?? {},
    };
  } catch {
    return null;
  }
}
