import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterMapReports,
  distanceMeters,
  findNearbyDuplicates,
  parseNominatimAddress,
} from '../src/lib/geo.ts';
import {
  buildReportsCsv,
  computeAdminAnalytics,
  escapeCsvCell,
  formatResolutionDurationBs,
} from '../src/lib/analytics.ts';
import { extractMunicipalities, filterReports, type Report } from '../src/lib/domain.ts';

const reports: Report[] = [
  {
    id: 'a1',
    kategorija: 'rupa',
    opis: 'Rupa kod semafora',
    latitude: 43.8563,
    longitude: 18.4131,
    status: 'novo',
    prioritet: 'visok',
    adresa: 'Zmaja od Bosne 14, Sarajevo',
    opcina: 'Novo Sarajevo',
    confirmations_count: 5,
    photos: [],
    created_at: '2026-12-15T08:00:00Z',
  },
  {
    id: 'a2',
    kategorija: 'rupa',
    opis: 'Druga rupa odmah pored',
    latitude: 43.8567,
    longitude: 18.4135,
    status: 'rijeseno',
    prioritet: 'srednji',
    adresa: 'Zmaja od Bosne 20, Sarajevo',
    opcina: 'Novo Sarajevo',
    confirmations_count: 2,
    photos: [],
    created_at: '2026-12-14T08:00:00Z',
    updated_at: '2026-12-15T08:00:00Z',
  },
  {
    id: 'a3',
    kategorija: 'poplava',
    opis: 'Poplava na cesti u Mostaru',
    latitude: 43.3438,
    longitude: 17.8078,
    status: 'u_obradi',
    prioritet: 'kritican',
    adresa: 'Bulevar, Mostar',
    opcina: 'Mostar',
    confirmations_count: 11,
    photos: [],
    created_at: '2026-12-15T12:00:00Z',
  },
];

test('distanceMeters and findNearbyDuplicates detect only open same-category nearby reports', () => {
  const dist = distanceMeters(
    { latitude: 43.8563, longitude: 18.4131 },
    { latitude: 43.8567, longitude: 18.4135 }
  );
  assert.ok(dist > 30 && dist < 80);

  // Near a1 & a2 (a2 is resolved so excluded; a1 is open within ~55m)
  const dups = findNearbyDuplicates(
    reports,
    'rupa',
    { latitude: 43.8565, longitude: 18.4132 },
    150
  );
  assert.equal(dups.length, 1);
  assert.equal(dups[0].report.id, 'a1');

  // Different category should not match
  const diffCat = findNearbyDuplicates(
    reports,
    'pozar',
    { latitude: 43.8565, longitude: 18.4132 },
    150
  );
  assert.equal(diffCat.length, 0);
});

test('clusterMapReports merges close pins when zoomed out and expands all at high zoom', () => {
  const lowZoom = clusterMapReports(reports, 8);
  const clusters = lowZoom.filter((i) => i.kind === 'cluster');
  const singles = lowZoom.filter((i) => i.kind === 'single');
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].count, 2); // a1 + a2 in Sarajevo
  assert.equal(singles.length, 1); // a3 in Mostar

  const highZoom = clusterMapReports(reports, 15);
  assert.equal(highZoom.length, 3);
  assert.ok(highZoom.every((i) => i.kind === 'single'));
});

test('parseNominatimAddress extracts clean Bosnian street address and municipality', () => {
  const parsed = parseNominatimAddress({
    address: {
      road: 'Zmaja od Bosne',
      house_number: '14',
      municipality: 'Općina Novo Sarajevo',
      city: 'Sarajevo',
    },
  });
  assert.deepEqual(parsed, {
    adresa: 'Zmaja od Bosne 14, Sarajevo',
    opcina: 'Novo Sarajevo',
  });
});

test('extractMunicipalities and filterReports support municipality filtering', () => {
  assert.deepEqual(extractMunicipalities(reports), ['Mostar', 'Novo Sarajevo']);
  const mostarOnly = filterReports(reports, {
    query: '',
    category: 'all',
    status: 'all',
    priority: 'all',
    municipality: 'Mostar',
  });
  assert.equal(mostarOnly.length, 1);
  assert.equal(mostarOnly[0].id, 'a3');
});

test('escapeCsvCell neutralizes spreadsheet formula injection and buildReportsCsv emits BOM CSV', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Ulica "A", Sarajevo'), '"Ulica ""A"", Sarajevo"');

  const csv = buildReportsCsv(reports);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Zmaja od Bosne 14, Sarajevo'));
  assert.ok(csv.includes('Novo Sarajevo'));
});

test('computeAdminAnalytics computes average resolution duration, confirmations, and breakdowns', () => {
  const analytics = computeAdminAnalytics(reports);
  assert.equal(analytics.avgResolutionHours, 24);
  assert.equal(formatResolutionDurationBs(analytics.avgResolutionHours), '1.0 dana');
  assert.equal(analytics.totalConfirmations, 18);
  assert.equal(analytics.byCategory[0].id, 'rupa');
  assert.equal(analytics.byCategory[0].total, 2);
  assert.equal(analytics.byMunicipality[0].name, 'Novo Sarajevo');
  assert.equal(analytics.byMunicipality[0].count, 2);
});
