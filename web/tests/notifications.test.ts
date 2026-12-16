import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResolvedNotifications,
  countUnreadNotifications,
  findNewlyResolved,
  formatBadgeCount,
  formatRelativeTimeBs,
} from '../src/lib/notifications.ts';
import type { Report, StatusHistoryEntry } from '../src/lib/domain.ts';

const reports: Report[] = [
  {
    id: 'r1',
    kategorija: 'rupa',
    opis: 'Rupa sanirana kod mosta',
    latitude: 43.85,
    longitude: 18.41,
    status: 'rijeseno',
    prioritet: 'srednji',
    nadlezna_institucija: 'Direkcija za ceste',
    photos: [],
    created_at: '2026-12-15T08:00:00Z',
    updated_at: '2026-12-16T10:00:00Z',
  },
  {
    id: 'r2',
    kategorija: 'pozar',
    opis: 'Aktivan požar (ne treba biti u riješenim)',
    latitude: 43.34,
    longitude: 17.8,
    status: 'novo',
    prioritet: 'kritican',
    photos: [],
    created_at: '2026-12-16T11:00:00Z',
  },
  {
    id: 'r3',
    kategorija: 'poplava',
    opis: 'Očišćen odvod u Tuzli',
    latitude: 44.53,
    longitude: 18.66,
    status: 'rijeseno',
    prioritet: 'visok',
    photos: [],
    created_at: '2026-12-15T09:00:00Z',
    updated_at: '2026-12-16T12:00:00Z',
  },
];

test('buildResolvedNotifications filters only resolved reports, sorts newest-first, and merges history notes', () => {
  const ownIds = new Set(['r1']);
  const history = new Map<string, StatusHistoryEntry>([
    [
      'r1',
      {
        id: 'h1',
        report_id: 'r1',
        old_status: 'u_obradi',
        new_status: 'rijeseno',
        komentar: 'Asfaltirano jutros',
        changed_at: '2026-12-16T13:00:00Z',
      },
    ],
  ]);

  const items = buildResolvedNotifications(reports, ownIds, history);
  assert.equal(items.length, 2);
  // r1 has newer changed_at (13:00) than r3 updated_at (12:00)
  assert.equal(items[0].reportId, 'r1');
  assert.equal(items[0].isOwnReport, true);
  assert.equal(items[0].resolutionNote, 'Asfaltirano jutros');
  assert.equal(items[1].reportId, 'r3');
  assert.equal(items[1].isOwnReport, false);
  assert.equal(items[1].institution, 'Civilna zaštita');
});

test('countUnreadNotifications and findNewlyResolved accurately flag 1, 2, 3 unread notifications', () => {
  const initial = buildResolvedNotifications([reports[0]], new Set(), new Map());
  const readIds = new Set<string>();
  assert.equal(countUnreadNotifications(initial, readIds), 1);

  // User marks first resolved notification as read
  readIds.add(initial[0].id);
  assert.equal(countUnreadNotifications(initial, readIds), 0);

  // Another report gets resolved -> automatically flagged as newly resolved (count = 1)
  const next = buildResolvedNotifications(reports, new Set(), new Map());
  const newly = findNewlyResolved(initial, next, readIds);
  assert.equal(newly.length, 1);
  assert.equal(newly[0].reportId, 'r3');
  assert.equal(countUnreadNotifications(next, readIds), 1);
});

test('formatBadgeCount and formatRelativeTimeBs format counts and Bosnian relative timestamps', () => {
  assert.equal(formatBadgeCount(0), '');
  assert.equal(formatBadgeCount(3), '3');
  assert.equal(formatBadgeCount(120), '99+');

  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(formatRelativeTimeBs('2026-12-16T11:59:30Z', now), 'Upravo sada');
  assert.equal(formatRelativeTimeBs('2026-12-16T11:45:00Z', now), 'Prije 15 min');
  assert.equal(formatRelativeTimeBs('2026-12-16T09:00:00Z', now), 'Prije 3 h');
  assert.equal(formatRelativeTimeBs('2026-12-15T10:00:00Z', now), 'Jučer');
  assert.equal(formatRelativeTimeBs('2026-12-13T10:00:00Z', now), 'Prije 3 dana');
});
