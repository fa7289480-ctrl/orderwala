import type { DiningTable } from '../types/models';

export const QR_BASE_URL_STORAGE_KEY = 'orderwala-qr-base-url';

export function normalizeBaseOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isLocalhostOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.endsWith('.local')
    );
  } catch {
    return false;
  }
}

export function isDevPreviewOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname.startsWith('ais-dev-') && hostname.endsWith('.run.app');
  } catch {
    return false;
  }
}

export function mapDevOriginToPublicOrigin(origin: string): string {
  try {
    const parsed = new URL(origin);
    if (parsed.hostname.startsWith('ais-dev-') && parsed.hostname.endsWith('.run.app')) {
      return `${parsed.protocol}//${parsed.hostname.replace(/^ais-dev-/, 'ais-pre-')}${parsed.port ? `:${parsed.port}` : ''}`;
    }
    return parsed.origin;
  } catch {
    return origin.replace(/\/+$/, '');
  }
}

export function getSavedQrBaseOrigin(): string {
  if (typeof localStorage === 'undefined') return '';
  try {
    const saved = localStorage.getItem(QR_BASE_URL_STORAGE_KEY) || '';
    return normalizeBaseOrigin(saved) || '';
  } catch {
    return '';
  }
}

export function setSavedQrBaseOrigin(raw: string): string {
  const normalized = normalizeBaseOrigin(raw) || '';
  if (typeof localStorage !== 'undefined') {
    try {
      if (normalized) {
        localStorage.setItem(QR_BASE_URL_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(QR_BASE_URL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }
  return normalized;
}

export function resolvePublicQrOrigin(override?: string): string {
  const cleanOverride = override ? normalizeBaseOrigin(override) : null;
  if (cleanOverride) return cleanOverride;

  const saved = getSavedQrBaseOrigin();
  if (saved) return saved;

  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_PUBLIC_APP_URL
      ? normalizeBaseOrigin(String(import.meta.env.VITE_PUBLIC_APP_URL))
      : null;
  if (envUrl) return envUrl;

  if (typeof window !== 'undefined' && window.location?.origin) {
    return mapDevOriginToPublicOrigin(window.location.origin);
  }
  return '';
}

export function buildTableQrUrl(
  restaurantSlug: string,
  tableLabel: string,
  overrideOrigin?: string
): string {
  const origin = resolvePublicQrOrigin(overrideOrigin);
  const safeSlug = encodeURIComponent(restaurantSlug.trim().toLowerCase() || 'demo');
  const safeTable = encodeURIComponent(tableLabel.trim().toUpperCase() || 'T01');
  return `${origin}/m/${safeSlug}/${safeTable}`;
}

export function normalizeTableCode(label: string): string {
  let decoded = label;
  try {
    decoded = decodeURIComponent(label);
  } catch {
    decoded = label;
  }
  return decoded.trim().toUpperCase();
}

function compactTableKey(label: string): string {
  return label
    .trim()
    .toUpperCase()
    .replace(/[-_\s]+/g, '')
    .replace(/([A-Z]+)0+(\d+)$/, '$1$2');
}

export function matchTableByLabel(
  tables: DiningTable[],
  rawLabel: string
): DiningTable | null {
  const target = normalizeTableCode(rawLabel);
  if (!target || tables.length === 0) return null;

  const exact = tables.find((t) => t.label.trim().toUpperCase() === target);
  if (exact) return exact;

  const compactTarget = compactTableKey(target);
  const loose = tables.find((t) => compactTableKey(t.label) === compactTarget);
  return loose ?? null;
}
