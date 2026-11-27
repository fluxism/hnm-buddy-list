import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadScriptsInContext(files) {
  const ctx = {
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    URLSearchParams,
    localStorage: (() => {
      const store = new Map();
      return {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
      };
    })()
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx;
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('Running HNM Buddy List unit tests...');

await test('manifest.json is valid MV3, uses HNM branding (no AIM/AOL), and all referenced files exist', () => {
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.includes('HNM'));
  assert.ok(!/\b(AIM|AOL)\b/.test(manifest.name + ' ' + manifest.description + ' ' + manifest.action.default_title));
  assert.ok(manifest.content_scripts[0].matches.includes('https://news.ycombinator.com/*'));
  for (const js of manifest.content_scripts[0].js) {
    assert.ok(fs.existsSync(path.join(ROOT, js)), `Missing content script: ${js}`);
  }
  for (const icon of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(ROOT, icon)), `Missing icon: ${icon}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(ROOT, manifest.action.default_popup)));
});

await test('all JS source files pass node --check syntax validation', () => {
  const srcDir = path.join(ROOT, 'src');
  const jsFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length >= 9);
  for (const f of jsFiles) {
    execFileSync(process.execPath, ['--check', path.join(srcDir, f)]);
  }
});

const ctx = loadScriptsInContext(['src/constants.js', 'src/storage.js']);
const S = ctx.HNAIM.Storage;

await test('normalizeUsername handles raw usernames, @handles, HN URLs, and rejects invalid input', () => {
  assert.equal(S.normalizeUsername('pg'), 'pg');
  assert.equal(S.normalizeUsername('  @tptacek  '), 'tptacek');
  assert.equal(S.normalizeUsername('https://news.ycombinator.com/user?id=patio11'), 'patio11');
  assert.equal(S.normalizeUsername('user_name-2'), 'user_name-2');
  assert.equal(S.normalizeUsername('bad name!'), '');
  assert.equal(S.normalizeUsername('<script>alert(1)</script>'), '');
  assert.equal(S.normalizeUsername(''), '');
});

await test('buddy CRUD, deduplication (case-insensitive), group move, and reordering work', () => {
  let d = S.createDefaultData();
  const initialLen = d.buddies.length;

  // Duplicate case-insensitive check
  let res = S.addBuddy(d, 'DANG');
  assert.equal(res.added, false);
  assert.equal(res.duplicate, true);

  // Add new buddy
  res = S.addBuddy(d, 'antirez', 'buddies', 'Redis creator');
  assert.equal(res.added, true);
  d = res.data;
  assert.equal(d.buddies.length, initialLen + 1);

  // Reorder up
  const beforeIdx = d.buddies.findIndex((b) => b.username === 'antirez');
  res = S.reorderBuddy(d, 'antirez', -1);
  assert.equal(res.moved, true);
  d = res.data;
  assert.equal(d.buddies.findIndex((b) => b.username === 'antirez'), beforeIdx - 1);

  // Create group & move buddy into it
  const gRes = S.addGroup(d, 'Systems');
  assert.equal(gRes.added, true);
  d = gRes.data;
  const mv = S.moveBuddyToGroup(d, 'antirez', gRes.group.id);
  assert.equal(mv.moved, true);
  d = mv.data;
  assert.equal(d.buddies.find((b) => b.username === 'antirez').groupId, gRes.group.id);

  // Update note
  const noteRes = S.setBuddyNote(d, 'antirez', 'Updated note');
  assert.equal(noteRes.updated, true);
  d = noteRes.data;
  assert.equal(d.buddies.find((b) => b.username === 'antirez').note, 'Updated note');

  // Remove group moves buddies to fallback group
  const delGrp = S.removeGroup(d, gRes.group.id, false);
  assert.equal(delGrp.removed, true);
  d = delGrp.data;
  assert.equal(d.buddies.find((b) => b.username === 'antirez').groupId, 'buddies');

  // Cannot delete last remaining group
  const delLast = S.removeGroup(d, 'buddies', false);
  assert.equal(delLast.removed, false);

  // Remove buddy
  const rm = S.removeBuddy(d, 'antirez');
  assert.equal(rm.removed, true);
  d = rm.data;
  assert.equal(d.buddies.length, initialLen);
});

await test('classic AIM .blt export & import round-trips groups and buddies', () => {
  let d = S.createDefaultData();
  const g = S.addGroup(d, 'Founders');
  d = g.data;
  d = S.moveBuddyToGroup(d, 'pg', g.group.id).data;
  d = S.addBuddy(d, 'jacquesm', g.group.id).data;

  const blt = S.exportAsBLT(d, 'fluxdev');
  assert.ok(blt.includes('screenName "fluxdev"'));
  assert.ok(blt.includes('"Founders" {'));
  assert.ok(blt.includes('"jacquesm"'));

  const parsed = S.parseImportText(blt);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.format, 'blt');
  assert.equal(parsed.groups.length, 2);
  assert.ok(parsed.buddies.some((b) => b.username === 'jacquesm'));

  const merged = S.mergeImportedData(S.createDefaultData(), parsed, true);
  assert.equal(merged.data.groups.length, 2);
  const foundersGrp = merged.data.groups.find((x) => x.name === 'Founders');
  assert.ok(foundersGrp);
  assert.equal(merged.data.buddies.find((b) => b.username === 'jacquesm').groupId, foundersGrp.id);
});

await test('JSON and plain text imports work cleanly', () => {
  const base = S.createDefaultData();
  const jsonStr = S.exportAsJSON(base);
  const parsedJson = S.parseImportText(jsonStr);
  assert.equal(parsedJson.ok, true);
  assert.equal(parsedJson.format, 'json');

  const parsedTxt = S.parseImportText('antirez, geohot\n@danso\nhttps://news.ycombinator.com/user?id=cperciva');
  assert.equal(parsedTxt.ok, true);
  assert.equal(parsedTxt.format, 'text');
  assert.deepEqual(
    Array.from(parsedTxt.buddies.map((b) => b.username)),
    ['antirez', 'geohot', 'danso', 'cperciva']
  );

  const merged = S.mergeImportedData(base, parsedTxt, false);
  assert.equal(merged.addedCount, 4);
});

await test('blocked users add/remove and localStorage persistence round-trip', async () => {
  let d = S.createDefaultData();
  let r = S.addBlockedUser(d, 'troll99');
  assert.equal(r.added, true);
  d = r.data;
  assert.equal(S.addBlockedUser(d, 'TROLL99').added, false);

  await S.saveData(d);
  const loaded = await S.loadData();
  assert.deepEqual(Array.from(loaded.blocked), ['troll99']);

  r = S.removeBlockedUser(loaded, 'troll99');
  assert.equal(r.removed, true);
  assert.equal(r.data.blocked.length, 0);
});

console.log(`All ${passed} unit tests passed!`);
