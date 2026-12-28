// SC-8553: one bad field or one flaky source must not fail the whole daily discovery run.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { toReview } from '../scripts/enrich.mjs';
import { failedSources, persistentSourceFailures, withRetry } from '../scripts/discover/core.mjs';
import { validateEntry } from '../scripts/lib.mjs';

test('toReview falls back to the uploader when yt-dlp omits the channel (2026-12-13)', () => {
  const r = toReview({ id: 'C5mpF1dQ6tw', title: 'RFG VR Mod Test', channel: null, uploader: 'Press start to begin' });
  assert.equal(r?.channel, 'Press start to begin');
  assert.equal(toReview({ id: 'x', title: 't', channel: undefined, uploader_id: '@Tkillaahh' })?.channel, '@Tkillaahh');
});

test('toReview drops a video with no channel at all, never writing a schema-invalid review', () => {
  assert.equal(toReview({ id: 'C5mpF1dQ6tw', title: 'RFG VR Mod Test', channel: null }), null);
  assert.equal(toReview({ id: 'x', title: 't', channel: '   ' }), null);
});

test('a review built by toReview passes the schema; one without a channel does not', () => {
  const base = {
    name: 'RFG_3PVR_Mod',
    games: ['Red Faction: Guerrilla Re-Mars-tered'],
    category: 'mod',
    platform: 'pcvr',
    status: 'stable',
    download_url: 'https://github.com/ds9redefined/RFG_3PVR_Mod/releases/latest',
    version_date: '2026-12-13',
    known_bugs: [],
  };
  const good = toReview({ id: 'C5mpF1dQ6tw', title: 'RFG VR', channel: null, uploader: 'Press start' });
  const ok = validateEntry({ ...base, reviews: [good] });
  assert.ok(!ok.some((e: string) => e.includes('/reviews')), ok.join('; '));
  const bad = validateEntry({ ...base, reviews: [{ title: 'RFG VR', url: 'https://www.youtube.com/watch?v=x' }] });
  assert.ok(
    bad.some((e: string) => e.includes("required property 'channel'")),
    bad.join('; '),
  );
});

test('withRetry retries a failing source once, then gives up', async () => {
  let calls = 0;
  const got = await withRetry(
    async () => {
      if (++calls === 1) throw new Error('spawnSync reddit ETIMEDOUT');
      return ['candidate'];
    },
    { delayMs: 0 },
  );
  assert.deepEqual(got, ['candidate']);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(
    withRetry(
      async () => {
        calls++;
        throw new Error('down');
      },
      { delayMs: 0 },
    ),
    /down/,
  );
  assert.equal(calls, 2);
});

test('a source failing on one run is a warning; failing two runs in a row fails the run', () => {
  const today = ['source reddit: reddit new flat2vr: spawnSync reddit ETIMEDOUT', 'bump check x: HTTP 451'];
  assert.deepEqual(failedSources(today), ['reddit']);
  assert.deepEqual(persistentSourceFailures(undefined, today), []);
  assert.deepEqual(persistentSourceFailures(['bump check x: HTTP 451'], today), []);
  assert.deepEqual(persistentSourceFailures(['source github: 502'], today), []);
  assert.deepEqual(persistentSourceFailures(['source reddit: Command failed'], today), ['reddit']);
});
