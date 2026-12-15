import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPiiInText,
  getRemainingCooldownMinutes,
  inferImageMime,
  isValidJmbg,
  isWithinBiHBounds,
  validateCredentials,
  validateReportInput,
} from '../lib/validation.ts';

test('isWithinBiHBounds accepts BiH cities and rejects outside coordinates', () => {
  assert.equal(isWithinBiHBounds(43.8563, 18.4131), true); // Sarajevo
  assert.equal(isWithinBiHBounds(44.7722, 17.191), true); // Banja Luka
  assert.equal(isWithinBiHBounds(43.3438, 17.8078), true); // Mostar
  assert.equal(isWithinBiHBounds(45.815, 15.9819), false); // Zagreb
  assert.equal(isWithinBiHBounds(44.7866, 20.4489), false); // Belgrade
  assert.equal(isWithinBiHBounds(Number.NaN, 18.4), false);
});

test('isValidJmbg validates official Mod-11 checksum and rejects random 13-digit numbers', () => {
  assert.equal(isValidJmbg('1505995175000'), true);
  assert.equal(isValidJmbg('0101990170011'), true);
  assert.equal(isValidJmbg('1505995175001'), false); // bad checksum
  assert.equal(isValidJmbg('3515995175000'), false); // invalid day/month
  assert.equal(isValidJmbg('123456789012'), false); // wrong length
});

test('detectPiiInText blocks JMBG and BiH phone numbers while allowing safe street numbers', () => {
  assert.ok(detectPiiInText('Moj JMBG je 1505995175000, javite se'));
  assert.ok(detectPiiInText('Pozovite me na +387 61 123 456'));
  assert.ok(detectPiiInText('Kontakt telefon 062/555-888'));
  assert.ok(detectPiiInText('Fiksni 033-123-456'));
  assert.equal(
    detectPiiInText('Velika rupa na cesti M-17 kod broja 42, datum 15.12.2026.'),
    null
  );
  assert.equal(detectPiiInText('Šifra stubnog mjesta 9999999999999 ne radi'), null);
});

test('validateReportInput enforces category, bounds, description length, PII, and photo cap', () => {
  assert.ok(
    validateReportInput({
      category: null,
      description: 'Velika rupa na glavnoj ulici',
      priority: 'srednji',
      location: { latitude: 43.8563, longitude: 18.4131 },
      photoCount: 0,
    })
  );

  assert.ok(
    validateReportInput({
      category: 'rupa',
      description: 'Test',
      priority: 'srednji',
      location: { latitude: 43.8563, longitude: 18.4131 },
      photoCount: 1,
    })
  );

  assert.ok(
    validateReportInput({
      category: 'rupa',
      description: 'Rupa ispred kuće, zovite 061 234 567',
      priority: 'srednji',
      location: { latitude: 43.8563, longitude: 18.4131 },
      photoCount: 0,
    })
  );

  assert.ok(
    validateReportInput({
      category: 'pozar',
      description: 'Požar na otvorenom području u blizini naselja',
      priority: 'kritican',
      location: { latitude: 43.8563, longitude: 18.4131 },
      photoCount: 4,
    })
  );

  assert.equal(
    validateReportInput({
      category: 'poplava',
      description: 'Izlila se rijeka kod mosta, put je neprohodan.',
      priority: 'visok',
      location: { latitude: 44.5384, longitude: 18.6671 },
      photoCount: 2,
    }),
    null
  );
});

test('getRemainingCooldownMinutes computes accurate wait times', () => {
  const now = Date.parse('2026-12-15T12:05:00Z');
  assert.equal(getRemainingCooldownMinutes('2026-12-15T12:04:30Z', now, 5), 5);
  assert.equal(getRemainingCooldownMinutes('2026-12-15T12:02:30Z', now, 5), 3);
  assert.equal(getRemainingCooldownMinutes('2026-12-15T11:59:00Z', now, 5), 0);
  assert.equal(getRemainingCooldownMinutes(null, now, 5), 0);
});

test('inferImageMime maps extensions safely and strips query strings', () => {
  assert.deepEqual(inferImageMime('file:///cache/photo.PNG?v=1'), {
    ext: 'png',
    contentType: 'image/png',
  });
  assert.deepEqual(inferImageMime('file:///cache/img.webp'), {
    ext: 'webp',
    contentType: 'image/webp',
  });
  assert.deepEqual(inferImageMime('file:///cache/photo.heic'), {
    ext: 'jpg',
    contentType: 'image/jpeg',
  });
});

test('validateCredentials validates email format and registration password strength', () => {
  assert.ok(validateCredentials('not-an-email', 'password123', true));
  assert.ok(validateCredentials('user@example.ba', 'short', true));
  assert.equal(validateCredentials('user@example.ba', 'short', false), null);
  assert.equal(validateCredentials('user@example.ba', 'StrongPass123', true), null);
});
