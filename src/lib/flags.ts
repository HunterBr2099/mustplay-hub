export interface FeatureFlags {
  urlRouting: boolean;
  bookmarkletSync: boolean;
  backlogCalc: boolean;
  timelineCatalogLink: boolean;
}

function readFlag(params: URLSearchParams | null, key: string, defaultValue: boolean): boolean {
  const raw = params?.get(key);
  if (raw === '0' || raw === 'false') return false;
  if (raw === '1' || raw === 'true') return true;
  return defaultValue;
}

/**
 * Flags aditivas do Must-Play Hub. Todas iniciam ativas e podem ser desligadas
 * individualmente pela URL (ex.: ?ff_url_routing=0) sem recompilar.
 */
export function getFeatureFlags(search?: string): FeatureFlags {
  const query = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const params = query ? new URLSearchParams(query) : null;
  return {
    urlRouting: readFlag(params, 'ff_url_routing', true),
    bookmarkletSync: readFlag(params, 'ff_bookmarklet_sync', true),
    backlogCalc: readFlag(params, 'ff_backlog_calc', true),
    timelineCatalogLink: readFlag(params, 'ff_timeline_catalog_link', true),
  };
}
