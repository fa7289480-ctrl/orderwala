import type { Category, DiningTable, MenuItem, Restaurant } from '../types/models';

export interface CachedCustomerMenu {
  slug: string;
  cachedAt: number;
  restaurant: Restaurant;
  categories: Category[];
  menuItems: MenuItem[];
  table?: DiningTable | null;
}

const MENU_DATA_CACHE = 'orderwala-customer-menu-v1';
const MENU_IMAGES_CACHE = 'menu-images-cache';
const LOCAL_STORAGE_PREFIX = 'orderwala-menu-cache-';
const MAX_CACHED_AGE_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const MAX_PREWARM_IMAGES = 30;

function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

function localKey(slug: string): string {
  return `${LOCAL_STORAGE_PREFIX}${normalizeSlug(slug)}`;
}

function swCacheUrl(slug: string): string {
  return `/__menu-cache/${encodeURIComponent(normalizeSlug(slug))}`;
}

export function readCustomerMenuCacheSync(slug: string): CachedCustomerMenu | null {
  if (!slug || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(localKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCustomerMenu;
    if (!parsed?.restaurant || !Array.isArray(parsed.menuItems)) return null;
    if (Date.now() - (parsed.cachedAt || 0) > MAX_CACHED_AGE_MS) {
      localStorage.removeItem(localKey(slug));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function readCustomerMenuCache(slug: string): Promise<CachedCustomerMenu | null> {
  if (!slug) return null;

  // Prefer Service Worker Cache Storage first
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MENU_DATA_CACHE);
      const match = await cache.match(swCacheUrl(slug));
      if (match) {
        const parsed = (await match.json()) as CachedCustomerMenu;
        if (parsed?.restaurant && Array.isArray(parsed.menuItems)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  return readCustomerMenuCacheSync(slug);
}

const warmedImageUrls = new Set<string>();

async function prewarmMenuImages(urls: string[]): Promise<void> {
  if (typeof caches === 'undefined' || !navigator.onLine) return;
  const targets = urls
    .filter((u) => Boolean(u) && !u.startsWith('data:') && !warmedImageUrls.has(u))
    .slice(0, MAX_PREWARM_IMAGES);

  if (targets.length === 0) return;

  try {
    const cache = await caches.open(MENU_IMAGES_CACHE);
    await Promise.allSettled(
      targets.map(async (url) => {
        warmedImageUrls.add(url);
        const existing = await cache.match(url);
        if (existing) return;
        const req = new Request(url, { mode: 'no-cors' });
        const res = await fetch(req);
        if (res) {
          await cache.put(url, res);
        }
      })
    );
  } catch {
    // Best-effort image prewarming
  }
}

export async function writeCustomerMenuCache(
  slug: string,
  payload: Omit<CachedCustomerMenu, 'slug' | 'cachedAt'>,
  pageUrl?: string
): Promise<CachedCustomerMenu> {
  const normalized = normalizeSlug(slug);
  const record: CachedCustomerMenu = {
    slug: normalized,
    cachedAt: Date.now(),
    restaurant: payload.restaurant,
    categories: payload.categories,
    menuItems: payload.menuItems,
    table: payload.table ?? null,
  };

  // 1. Synchronous fallback in localStorage
  try {
    localStorage.setItem(localKey(normalized), JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }

  // 2. Service Worker Cache Storage write
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MENU_DATA_CACHE);
      await cache.put(
        swCacheUrl(normalized),
        new Response(JSON.stringify(record), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-OrderWala-Cached-At': String(record.cachedAt),
          },
        })
      );
    } catch {
      // Ignore CacheStorage restrictions
    }
  }

  // 3. Notify active Service Worker to also keep navigation shell warm
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.controller?.postMessage({
        type: 'CACHE_CUSTOMER_MENU',
        slug: normalized,
        data: record,
        pageUrl,
      });
    } catch {
      // Ignore postMessage failure if controller is not ready yet
    }
  }

  // 4. Prewarm restaurant logo & dish photos for offline viewing
  const imageUrls: string[] = [];
  if (payload.restaurant.logoUrl) imageUrls.push(payload.restaurant.logoUrl);
  for (const item of payload.menuItems) {
    if (item.imageUrl) imageUrls.push(item.imageUrl);
  }
  void prewarmMenuImages(imageUrls);

  return record;
}
