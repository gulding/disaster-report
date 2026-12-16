import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResolvedNotifications,
  countUnreadNotifications,
  formatBadgeCount,
  formatRelativeTimeBs,
} from '../lib/notifications.ts';
import type { Report, StatusHistoryEntry } from '../constants/Categories.ts';

const reports: Report[] = [
  {
    id: 'm1',
    kategorija: 'rupa',
    opis: 'Sanirana rupa na cesti',
    latitude: 43.8563,
    longitude: 18.4131,
    status: 'rijeseno',
    prioritet: 'srednji',
    photos: [],
    created_at: '2026-12-15T08:00:00Z',
    updated_at: '2026-12-16T10:00:00Z',
  },
  {
    id: 'm2',
    kategorija: 'kliziste',
    opis: 'Aktivno klizište',
    latitude: 44.1,
    longitude: 17.9,
    status: 'u_obradi',
    prioritet: 'visok',
    photos: [],
    created_at: '2026-12-16T11:00:00Z',
  },
  {
    id: 'm3',
    kategorija: 'infrastruktura',
    opis: 'Popravljena ulična rasvjeta',
    latitude: 43.85,
    longitude: 18.42,
    status: 'rijeseno',
    prioritet: 'nizak',
    photos: [],
    created_at: '2026-12-15T09:00:00Z',
    updated_at: '2026-12-16T12:30:00Z',
  },
];

test('buildResolvedNotifications builds deduplicated resolved notifications sorted newest-first', () => {
  const history = new Map<string, StatusHistoryEntry>([
    [
      'm3',
      {
        id: 'h3',
        report_id: 'm3',
        old_status: 'u_obradi',
        new_status: 'rijeseno',
        komentar: 'Zamijenjena sijalica',
        changed_at: '2026-12-16T12:35:00Z',
      },
    ],
  ]);

  const items = buildResolvedNotifications([reports[0], ...reports], new Set(['m3']), history);
  assert.equal(items.length, 2);
  assert.equal(items[0].reportId, 'm3');
  assert.equal(items[0].isOwnReport, true);
  assert.equal(items[0].resolutionNote, 'Zamijenjena sijalica');
  assert.equal(items[1].reportId, 'm1');
  assert.equal(items[1].isOwnReport, false);
});

test('countUnreadNotifications and formatBadgeCount track unread badge counts', () => {
  const items = buildResolvedNotifications(reports, new Set(), new Map());
  const readIds = new Set<string>();
  assert.equal(countUnreadNotifications(items, readIds), 2);
  assert.equal(formatBadgeCount(2), '2');

  readIds.add(items[0].id);
  assert.equal(countUnreadNotifications(items, readIds), 1);
  assert.equal(formatBadgeCount(1), '1');

  readIds.add(items[1].id);
  assert.equal(countUnreadNotifications(items, readIds), 0);
  assert.equal(formatBadgeCount(0), '');
  assert.equal(formatBadgeCount(105), '99+');
});

test('formatRelativeTimeBs produces clean Bosnian relative time labels', () => {
  const now = Date.parse('2026-12-16T15:00:00Z');
  assert.equal(formatRelativeTimeBs('2026-12-16T14:59:20Z', now), 'Upravo sada');
  assert.equal(formatRelativeTimeBs('2026-12-16T14:30:00Z', now), 'Prije 30 min');
  assert.equal(formatRelativeTimeBs('2026-12-16T12:00:00Z', now), 'Prije 3 h');
  assert.equal(formatRelativeTimeBs('2026-12-15T12:00:00Z', now), 'Jučer');
});
