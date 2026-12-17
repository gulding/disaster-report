import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterMapReports,
  distanceMeters,
  findNearbyDuplicates,
  parseNominatimAddress,
  zoomFromLongitudeDelta,
} from '../lib/geo.ts';
import {
  enqueueOfflineDraft,
  isLikelyNetworkError,
  markDraftSyncError,
  removeOfflineDraft,
  type QueuedReportDraft,
} from '../lib/offlineQueue.ts';
import type { Report } from '../constants/Categories.ts';

const sampleReports: Report[] = [
  {
    id: 'm1',
    kategorija: 'rupa',
    opis: 'Velika rupa na Ilidži',
    latitude: 43.8295,
    longitude: 18.3086,
    status: 'novo',
    prioritet: 'visok',
    photos: [],
    created_at: '2026-12-16T08:00:00Z',
  },
  {
    id: 'm2',
    kategorija: 'rupa',
    opis: 'Još jedna rupa blizu Ilidže',
    latitude: 43.8301,
    longitude: 18.309,
    status: 'u_obradi',
    prioritet: 'srednji',
    photos: [],
    created_at: '2026-12-16T09:00:00Z',
  },
];

test('mobile geo helpers compute distances, nearby duplicates, zoom, clustering, and addresses', () => {
  assert.ok(
    distanceMeters(
      { latitude: 43.8295, longitude: 18.3086 },
      { latitude: 43.8301, longitude: 18.309 }
    ) < 100
  );

  const dups = findNearbyDuplicates(
    sampleReports,
    'rupa',
    { latitude: 43.8296, longitude: 18.3087 },
    150
  );
  assert.equal(dups.length, 2);
  assert.equal(dups[0].report.id, 'm1');

  assert.ok(zoomFromLongitudeDelta(3.5) <= 8);
  assert.ok(zoomFromLongitudeDelta(0.01) >= 15);

  const clustered = clusterMapReports(sampleReports, 8);
  assert.equal(clustered.length, 1);
  assert.equal(clustered[0].kind, 'cluster');

  const addr = parseNominatimAddress({
    address: { road: 'Rustempašina', house_number: '5', municipality: 'Općina Ilidža' },
  });
  assert.deepEqual(addr, { adresa: 'Rustempašina 5, Općina Ilidža', opcina: 'Ilidža' });
});

test('offline queue classifies network errors accurately and manages queued drafts', () => {
  assert.equal(isLikelyNetworkError(new Error('Network request failed')), true);
  assert.equal(isLikelyNetworkError(new Error('Failed to fetch')), true);
  assert.equal(
    isLikelyNetworkError(new Error('Zaštita od spama: sačekajte 5 minuta')),
    false
  );
  assert.equal(isLikelyNetworkError(new Error('Vaš račun je blokiran')), false);

  const draft: QueuedReportDraft = {
    id: 'd1',
    category: 'kliziste',
    description: 'Klizište blokiralo lokalni put',
    priority: 'kritican',
    location: { latitude: 44.1, longitude: 17.9 },
    adresa: 'Lokalni put, Travnik',
    opcina: 'Travnik',
    photos: [],
    createdAt: '2026-12-17T10:00:00Z',
  };

  let queue = enqueueOfflineDraft([], draft);
  assert.equal(queue.length, 1);

  queue = markDraftSyncError(queue, 'd1', 'Timeout');
  assert.equal(queue[0].lastError, 'Timeout');

  queue = removeOfflineDraft(queue, 'd1');
  assert.equal(queue.length, 0);
});
