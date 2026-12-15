import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildPlaceQueries, searchPlaceLatLng } from '../src/utils/geocodePlace.ts';
import { ensureGoogleMapsLoaded, getGoogleMapsApiKey } from '../src/utils/mapsHelper.ts';

test('getGoogleMapsApiKey returns empty string when unconfigured and trims custom key', () => {
  assert.equal(getGoogleMapsApiKey(), '');
  assert.equal(getGoogleMapsApiKey({ mapsApiKey: '   ' }), '');
  assert.equal(getGoogleMapsApiKey({ mapsApiKey: ' custom-test-key ' }), 'custom-test-key');
});

test('ensureGoogleMapsLoaded resolves cleanly when window/key are absent', async () => {
  await assert.doesNotReject(async () => {
    await ensureGoogleMapsLoaded('');
  });
});

test('searchPlaceLatLng handles missing, partial, or failing Places SDK safely', async () => {
  assert.equal(await searchPlaceLatLng(null, ['Louvre, Paris']), null);
  assert.equal(await searchPlaceLatLng({}, ['Louvre, Paris']), null);
  assert.equal(await searchPlaceLatLng({ Place: {} }, ['Louvre, Paris']), null);

  const failingLib = {
    Place: {
      searchByText: async () => {
        throw new Error('Places quota or network failure');
      }
    }
  };
  assert.equal(await searchPlaceLatLng(failingLib, ['Louvre, Paris']), null);

  const okLib = {
    Place: {
      searchByText: async () => ({
        places: [{ location: { lat: () => 48.8606, lng: () => 2.3376 } }]
      })
    }
  };
  assert.deepEqual(await searchPlaceLatLng(okLib, ['Louvre, Paris']), { lat: 48.8606, lng: 2.3376 });
});

test('buildPlaceQueries generates ordered non-empty fallbacks', () => {
  const queries = buildPlaceQueries({
    name: 'Dishoom Shoreditch',
    address: '7 Boundary St',
    tripName: 'London',
    country: 'UK'
  });
  assert.ok(queries.length >= 4);
  assert.equal(queries[0], 'Dishoom Shoreditch, 7 Boundary St');
});

test('repository source contains no hardcoded Google Maps API keys and excludes secrets in .gitignore', () => {
  const root = process.cwd();
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gitignore, /^\.env\.local$/m);
  assert.match(gitignore, /^\.env$/m);

  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.match(envExample, /^VITE_GOOGLE_MAPS_API_KEY=$/m);
  assert.doesNotMatch(envExample, /AIza[0-9A-Za-z_-]{20,}/);

  const filesToScan = [
    'index.html',
    'src/App.tsx',
    'src/main.tsx',
    'src/utils/mapsHelper.ts',
    'src/components/TripMap.tsx',
    'src/components/ResearchMap.tsx',
    'src/components/Modals.tsx'
  ];

  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(content), false, `Found hardcoded Google key in ${rel}`);
  }

  for (const mapFile of ['src/components/TripMap.tsx', 'src/components/ResearchMap.tsx']) {
    const content = fs.readFileSync(path.join(root, mapFile), 'utf8');
    assert.match(content, /gmp_mcp_codeassist_v1_aistudio/);
  }
});
