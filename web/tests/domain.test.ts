import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStats,
  detectPiiInText,
  filterReports,
  isValidJmbg,
  isWithinBiHBounds,
  validateWebReportForm,
  type Report,
} from '../src/lib/domain.ts';

const sampleReports: Report[] = [
  {
    id: '1',
    kategorija: 'pozar',
    opis: 'Šumski požar iznad Mostara',
    latitude: 43.3438,
    longitude: 17.8078,
    status: 'novo',
    prioritet: 'kritican',
    moderation_status: 'pending',
    nadlezna_institucija: 'Vatrogasna brigada / MUP',
    photos: ['u1/a.jpg'],
    created_at: '2026-12-15T10:00:00Z',
  },
  {
    id: '2',
    kategorija: 'rupa',
    opis: 'Duboka rupa na glavnoj saobraćajnici u Sarajevu',
    latitude: 43.8563,
    longitude: 18.4131,
    status: 'rijeseno',
    prioritet: 'srednji',
    moderation_status: 'approved',
    nadlezna_institucija: 'Komunalno preduzeće / Direkcija za ceste',
    photos: [],
    created_at: '2026-12-14T10:00:00Z',
  },
  {
    id: '3',
    kategorija: 'poplava',
    opis: 'Poplavljen podvožnjak u Tuzli',
    latitude: 44.5384,
    longitude: 18.6671,
    status: 'u_obradi',
    prioritet: 'visok',
    moderation_status: 'approved',
    nadlezna_institucija: 'Civilna zaštita',
    photos: [],
    created_at: '2026-12-13T10:00:00Z',
  },
];

test('isValidJmbg & detectPiiInText catch Bosnian JMBG and phone numbers cleanly', () => {
  assert.equal(isValidJmbg('1505995175000'), true);
  assert.equal(isValidJmbg('1505995175001'), false);
  assert.ok(detectPiiInText('JMBG 1505995175000'));
  assert.ok(detectPiiInText('Zovite na +387 61 987 654'));
  assert.equal(detectPiiInText('Ulica Zmaja od Bosne 14, rupa pored semafora'), null);
});

test('validateWebReportForm blocks unsafe MIME types, oversized uploads, and PII', () => {
  assert.ok(
    validateWebReportForm({
      category: 'rupa',
      description: 'Validan opis problema na ulici',
      priority: 'srednji',
      location: { latitude: 43.85, longitude: 18.41 },
      files: [{ size: 1024, type: 'image/svg+xml' }],
    })
  );

  assert.ok(
    validateWebReportForm({
      category: 'rupa',
      description: 'Validan opis problema na ulici',
      priority: 'srednji',
      location: { latitude: 43.85, longitude: 18.41 },
      files: [{ size: 6 * 1024 * 1024, type: 'image/jpeg' }],
    })
  );

  assert.ok(
    validateWebReportForm({
      category: 'rupa',
      description: 'Nazovite me na 061-123-456 za lokaciju',
      priority: 'srednji',
      location: { latitude: 43.85, longitude: 18.41 },
      files: [],
    })
  );

  assert.equal(
    validateWebReportForm({
      category: 'pozar',
      description: 'Dim i plamen u blizini ceste M-17',
      priority: 'kritican',
      location: { latitude: 43.85, longitude: 18.41 },
      files: [
        { size: 500_000, type: 'image/jpeg' },
        { size: 300_000, type: 'image/webp' },
      ],
    }),
    null
  );
});

test('filterReports filters by category, status, priority, and free-text query', () => {
  const byCategory = filterReports(sampleReports, {
    query: '',
    category: 'pozar',
    status: 'all',
    priority: 'all',
  });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].id, '1');

  const byQuery = filterReports(sampleReports, {
    query: 'civilna zaštita',
    category: 'all',
    status: 'u_obradi',
    priority: 'all',
  });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, '3');
});

test('computeStats accurately aggregates counts and resolved percentage', () => {
  const stats = computeStats(sampleReports);
  assert.equal(stats.total, 3);
  assert.equal(stats.active, 1);
  assert.equal(stats.inProgress, 1);
  assert.equal(stats.resolved, 1);
  assert.equal(stats.critical, 1);
  assert.equal(stats.pendingModeration, 1);
  assert.equal(stats.resolvedPct, 33);
  assert.equal(isWithinBiHBounds(43.85, 18.41), true);
  assert.equal(isWithinBiHBounds(48.2, 16.3), false);
});
