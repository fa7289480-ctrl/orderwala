import { describe, expect, it } from 'bun:test';
import {
  buildTableQrUrl,
  isDevPreviewOrigin,
  isLocalhostOrigin,
  mapDevOriginToPublicOrigin,
  matchTableByLabel,
  normalizeBaseOrigin,
  normalizeTableCode,
} from '../src/lib/qrUrl';
import type { DiningTable } from '../src/types/models';

const sampleTables: DiningTable[] = [
  {
    id: 'rest_1_T01',
    restaurantId: 'rest_1',
    label: 'T01',
    seats: 4,
    status: 'free',
    guests: 0,
    seatedAt: null,
    activeSessionId: '',
    qrUrl: '',
  },
  {
    id: 'rest_1_VIP-2',
    restaurantId: 'rest_1',
    label: 'VIP-2',
    seats: 6,
    status: 'free',
    guests: 0,
    seatedAt: null,
    activeSessionId: '',
    qrUrl: '',
  },
];

describe('QR URL & Mobile Table Matching', () => {
  it('maps private ais-dev preview URLs to public ais-pre URLs for phone scanning', () => {
    const devOrigin =
      'https://ais-dev-d45kiafpddugw6vlz724zf-1067859993366.asia-southeast1.run.app';
    const expectedPublic =
      'https://ais-pre-d45kiafpddugw6vlz724zf-1067859993366.asia-southeast1.run.app';

    expect(isDevPreviewOrigin(devOrigin)).toBe(true);
    expect(isDevPreviewOrigin(expectedPublic)).toBe(false);
    expect(mapDevOriginToPublicOrigin(devOrigin)).toBe(expectedPublic);
    expect(mapDevOriginToPublicOrigin('https://orderwala.pk')).toBe('https://orderwala.pk');
  });

  it('detects localhost origins and validates custom base origins', () => {
    expect(isLocalhostOrigin('http://localhost:3000')).toBe(true);
    expect(isLocalhostOrigin('http://127.0.0.1:3000')).toBe(true);
    expect(isLocalhostOrigin('https://orderwala.pk')).toBe(false);

    expect(normalizeBaseOrigin('https://menu.orderwala.pk/some/path')).toBe(
      'https://menu.orderwala.pk'
    );
    expect(normalizeBaseOrigin('javascript:alert(1)')).toBe(null);
    expect(normalizeBaseOrigin('not-a-url')).toBe(null);
  });

  it('builds normalized lowercase slug and uppercase table QR links', () => {
    const url = buildTableQrUrl(' Desi-Dastarkhwan ', 't04', 'https://orderwala.pk/');
    expect(url).toBe('https://orderwala.pk/m/desi-dastarkhwan/T04');
  });

  it('matches table labels case-insensitively and handles zero-padding differences', () => {
    expect(normalizeTableCode(' t01 ')).toBe('T01');
    expect(matchTableByLabel(sampleTables, 't01')?.id).toBe('rest_1_T01');
    expect(matchTableByLabel(sampleTables, 'T1')?.id).toBe('rest_1_T01');
    expect(matchTableByLabel(sampleTables, 'vip-2')?.id).toBe('rest_1_VIP-2');
    expect(matchTableByLabel(sampleTables, 'vip2')?.id).toBe('rest_1_VIP-2');
    expect(matchTableByLabel(sampleTables, 'T99')).toBe(null);
  });
});
