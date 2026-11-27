import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'docs/screenshots');
const TEMP_DIR = path.join(os.tmpdir(), 'hnm-buddy-list-e2e');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const mockHtml = fs.readFileSync(path.join(ROOT, 'tests/mock-hn.html'), 'utf8');
const contentScripts = manifest.content_scripts[0].js.map((rel) =>
  fs.readFileSync(path.join(ROOT, rel), 'utf8')
);

const mockUserHtml = (username) => `
<html><body><table>
  <tr><td>user:</td><td>${username}</td></tr>
  <tr><td>created:</td><td>October 12, 2008</td></tr>
  <tr><td>karma:</td><td>94210</td></tr>
  <tr><td>about:</td><td>Security engineer &amp; long-time HN commenter.</td></tr>
</table></body></html>`;

let passed = 0;
async function step(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('Running Playwright E2E browser verification for HNM...');

const launchOpts = { headless: true };
if (process.env.CHROME_EXECUTABLE) {
  launchOpts.executablePath = process.env.CHROME_EXECUTABLE;
}
const browser = await chromium.launch(launchOpts);
const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
const page = await context.newPage();

const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

// Intercept https://news.ycombinator.com/* so everything runs at the exact real origin
await page.route('https://news.ycombinator.com/**', async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === '/item') {
    await route.fulfill({ status: 200, contentType: 'text/html', body: mockHtml });
  } else if (url.pathname === '/user') {
    const id = url.searchParams.get('id') || 'unknown';
    await route.fulfill({ status: 200, contentType: 'text/html', body: mockUserHtml(id) });
  } else {
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>ok</body></html>' });
  }
});

await page.addInitScript(() => {
  const syncStore = {};
  const localStore = {};
  const makeArea = (store) => ({
    get(keys, cb) {
      const res = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (k in store) res[k] = JSON.parse(JSON.stringify(store[k]));
      }
      cb(res);
    },
    set(obj, cb) {
      for (const [k, v] of Object.entries(obj)) {
        store[k] = JSON.parse(JSON.stringify(v));
      }
      if (cb) cb();
    }
  });
  window.chrome = {
    storage: {
      sync: makeArea(syncStore),
      local: makeArea(localStore),
      onChanged: { addListener: () => {} }
    },
    runtime: {
      lastError: null,
      sendMessage: () => Promise.resolve({ ok: true }),
      onMessage: { addListener: () => {} }
    }
  };
});

await page.goto('https://news.ycombinator.com/item?id=42001337', { waitUntil: 'domcontentloaded' });

for (const code of contentScripts) {
  await page.addScriptTag({ content: code });
}

await page.waitForFunction(() => Boolean(document.querySelector('#hnaim-shadow-host')?.shadowRoot?.querySelector('.aim-buddylist-window')));

const shadowEval = (fn, arg) => page.evaluate(({ fnStr, argVal }) => {
  const sr = document.querySelector('#hnaim-shadow-host').shadowRoot;
  return eval(`(${fnStr})`)(sr, argVal);
}, { fnStr: fn.toString(), argVal: arg });

const openMenu = (id) => shadowEval((sr, mId) => {
  sr.querySelector(`.aim-menu-trigger[data-menu-id="${mId}"]`).click();
}, id);

const clickMenuItem = (labelContains) => shadowEval((sr, txt) => {
  const items = Array.from(sr.querySelectorAll('.aim-menu-dropdown.open .aim-menu-item'))
    .filter((i) => !i.querySelector('.aim-submenu'));
  const match = items.find((i) => i.textContent.includes(txt));
  if (!match) throw new Error('Menu item not found: ' + txt);
  match.click();
}, labelContains);

await step('renders HNM Buddy List overlay with online & offline buddies and zero AIM/AOL text', async () => {
  const info = await shadowEval((sr) => {
    const winText = sr.querySelector('.aim-buddylist-window').textContent;
    const title = sr.querySelector('.aim-buddylist-window .aim-titlebar-text').textContent;
    const banner = sr.querySelector('.aim-banner-title').textContent;
    const menuLabels = Array.from(sr.querySelectorAll('.aim-menu-trigger')).map((b) => b.textContent);
    const online = Array.from(sr.querySelectorAll('.aim-buddy-row.online')).map((r) => ({
      name: r.querySelector('.aim-buddy-name').textContent,
      count: r.querySelector('.aim-count-pill')?.textContent || '',
      op: Boolean(r.querySelector('.aim-op-badge'))
    }));
    const offline = Array.from(sr.querySelectorAll('.aim-buddy-row.offline')).map((r) =>
      r.querySelector('.aim-buddy-name').textContent
    );
    return { winText, title, banner, menuLabels, online, offline };
  });

  assert.equal(info.title, "fluxdev's Buddy List");
  assert.equal(info.banner, 'HNM');
  assert.deepEqual(info.menuLabels, ['My HNM', 'People', 'Help']);
  assert.ok(!/\b(AIM|AOL)\b/.test(info.winText), `Unexpected AIM/AOL text in Buddy List: ${info.winText}`);
  assert.deepEqual(info.online.map((x) => x.name), ['dang', 'tptacek', 'simonw']);
  assert.equal(info.online.find((x) => x.name === 'dang').count, '(3)');
  assert.equal(info.online.find((x) => x.name === 'tptacek').op, true);
  assert.deepEqual(info.offline, ['pg', 'patio11']);
});

await step('double-clicking an online buddy cycles through comments and highlights them', async () => {
  const dblClickBuddy = async (key) => {
    await shadowEval((sr, k) => {
      sr.querySelector(`.aim-buddy-row[data-buddy="${k}"]`).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    }, key);
  };

  await dblClickBuddy('dang');
  let activeId = await page.evaluate(() => document.querySelector('tr.comtr.hnaim-active-comment')?.id);
  let banner = await page.evaluate(() => document.querySelector('.hnaim-jump-label')?.textContent);
  assert.equal(activeId, '42001401');
  assert.equal(banner, 'HNM Buddy: dang (1/3)');

  // Capture Full-Page Screenshot #1: Classic HNM overlay + highlighted jumped comment
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-hnm-classic-overlay.png'), fullPage: true });

  await dblClickBuddy('dang');
  assert.equal(await page.evaluate(() => document.querySelector('tr.comtr.hnaim-active-comment')?.id), '42001455');

  await dblClickBuddy('dang');
  assert.equal(await page.evaluate(() => document.querySelector('tr.comtr.hnaim-active-comment')?.id), '42001520');

  // Wrap around back to 1/3
  await dblClickBuddy('dang');
  assert.equal(await page.evaluate(() => document.querySelector('tr.comtr.hnaim-active-comment')?.id), '42001401');
});

await step('window can be dragged around smoothly via its titlebar', async () => {
  await page.evaluate(() => window.scrollTo(0, 0));
  const before = await shadowEval((sr) => {
    const r = sr.querySelector('.aim-buddylist-window').getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top) };
  });

  const tb = await shadowEval((sr) => {
    const r = sr.querySelector('.aim-buddylist-window .aim-titlebar').getBoundingClientRect();
    return { x: r.left + 60, y: r.top + 10 };
  });

  await page.mouse.move(tb.x, tb.y);
  await page.mouse.down();
  await page.mouse.move(tb.x - 160, tb.y + 70, { steps: 8 });
  await page.mouse.up();

  const after = await shadowEval((sr) => {
    const r = sr.querySelector('.aim-buddylist-window').getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top) };
  });

  assert.ok(after.left < before.left - 100);
  assert.ok(after.top > before.top + 40);
});

await step('double-clicking a buddy with a collapsed comment auto-expands the collapsed subtree', async () => {
  const dblClickSimon = () => shadowEval((sr) => {
    sr.querySelector('.aim-buddy-row[data-buddy="simonw"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });

  await dblClickSimon();
  assert.equal(await page.evaluate(() => document.querySelector('tr.comtr.hnaim-active-comment')?.id), '42001430');

  await dblClickSimon();
  const res = await page.evaluate(() => {
    const target = document.getElementById('42001475');
    const parent = document.getElementById('42001470');
    return {
      activeId: document.querySelector('tr.comtr.hnaim-active-comment')?.id,
      targetHidden: target.classList.contains('noshow'),
      parentCollapsed: parent.classList.contains('coll')
    };
  });
  assert.equal(res.activeId, '42001475');
  assert.equal(res.targetHidden, false);
  assert.equal(res.parentCollapsed, false);
});

await step('My HNM menu: Reset Position, Away Mode, Edit Profile, Import/Export, Sign Off / Sign On', async () => {
  await openMenu('myaim');
  await clickMenuItem('Reset Window Position & Size');
  const resetLeft = await shadowEval((sr) => Math.round(sr.querySelector('.aim-buddylist-window').getBoundingClientRect().left));
  assert.ok(resetLeft > 1050, `Expected docked right side, got left=${resetLeft}`);

  // Away Mode + Open My HNM menu for Full-Page Screenshot #2
  await openMenu('myaim');
  await clickMenuItem('Reading HN');
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-away-strip').style.display !== 'none'), true);

  await openMenu('myaim');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-hnm-menus-and-away.png'), fullPage: true });

  await shadowEval((sr) => sr.querySelector('.aim-away-strip button').click());
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-away-strip').style.display), 'none');

  // Edit Profile
  await openMenu('myaim');
  await clickMenuItem('Edit Profile');
  await shadowEval((sr) => {
    const dlg = sr.querySelector('[data-dialog-id="edit_profile"]');
    dlg.querySelector('input').value = 'RetroHN99';
    dlg.querySelector('.aim-btn.primary').click();
  });
  assert.equal(
    await shadowEval((sr) => sr.querySelector('.aim-buddylist-window .aim-titlebar-text').textContent),
    "RetroHN99's Buddy List"
  );

  // Import/Export (.blt preview)
  await openMenu('myaim');
  await clickMenuItem('Export Buddy List');
  const bltPreview = await shadowEval((sr) => sr.querySelector('[data-dialog-id="import_export"] textarea').value);
  assert.ok(bltPreview.includes('screenName "RetroHN99"'));
  await shadowEval((sr) => sr.querySelector('[data-dialog-id="import_export"] .aim-win-btn').click());

  // Sign Off -> Tray button -> Sign On
  await openMenu('myaim');
  await clickMenuItem('Sign Off');
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-buddylist-window').style.display), 'none');
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-tray-btn').style.display), 'inline-flex');
  await shadowEval((sr) => sr.querySelector('.aim-tray-btn').click());
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-buddylist-window').style.display), 'flex');
});

await step('People menu: Add Buddy, IM Viewer, Thread Chat + Draft on HN composer, Buddy Info, Highlight All, Block User', async () => {
  await openMenu('people');
  await clickMenuItem('Add Buddy...');
  await shadowEval((sr) => {
    const dlg = sr.querySelector('[data-dialog-id="add_buddy"]');
    const row = Array.from(dlg.querySelectorAll('.aim-list-item')).find((r) => r.textContent.includes('rustacean99'));
    row.querySelector('button').click();
    dlg.querySelector('.aim-win-btn').click();
  });
  assert.equal(await shadowEval((sr) => Boolean(sr.querySelector('.aim-buddy-row.online[data-buddy="rustacean99"]'))), true);

  // Open IM Viewer & Thread Chat
  await shadowEval((sr) => sr.querySelector('.aim-buddy-row[data-buddy="tptacek"]').click());
  await openMenu('people');
  await clickMenuItem('View Buddy Comments (IM)...');
  assert.equal(await shadowEval((sr) => sr.querySelectorAll('[data-dialog-id="im_tptacek"] .aim-im-msg').length), 2);

  await openMenu('people');
  await clickMenuItem('Open Thread Buddy Chat...');
  const chatMsgs = await shadowEval((sr) => sr.querySelectorAll('[data-dialog-id="thread_chat"] .aim-im-msg').length);
  assert.ok(chatMsgs >= 7);

  // Test Thread Chat "Draft on HN" composer inserts into HN's real comment textarea
  await shadowEval((sr) => {
    const chat = sr.querySelector('[data-dialog-id="thread_chat"]');
    chat.querySelector('.aim-chat-composer input').value = 'Great point about ambient presence!';
    chat.querySelector('.aim-chat-composer button').click();
  });
  const hnTextareaVal = await page.evaluate(() => document.querySelector('form[action="comment"] textarea[name="text"]').value);
  assert.equal(hnTextareaVal, 'Great point about ambient presence!');

  // Capture Full-Page Screenshot #3: Thread Chat + IM Comment Viewer + Buddy List
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-hnm-thread-chat.png'), fullPage: true });

  await shadowEval((sr) => {
    sr.querySelector('[data-dialog-id="im_tptacek"] .aim-win-btn')?.click();
    sr.querySelector('[data-dialog-id="thread_chat"] .aim-win-btn')?.click();
  });

  // Get Buddy Info (fetches mocked HN user profile)
  await openMenu('people');
  await clickMenuItem('Get Buddy Info...');
  await page.waitForFunction(() => {
    const sr = document.querySelector('#hnaim-shadow-host').shadowRoot;
    return sr.querySelector('[data-dialog-id="info_tptacek"]')?.textContent.includes('94210');
  });
  await shadowEval((sr) => sr.querySelector('[data-dialog-id="info_tptacek"] .aim-win-btn').click());

  // Highlight All Online Buddies on Page
  await openMenu('people');
  await clickMenuItem('Highlight Online Buddies on Page');
  const tagTexts = await page.evaluate(() => Array.from(document.querySelectorAll('.hnaim-buddy-tag')).map((el) => el.textContent));
  assert.ok(tagTexts.length >= 7);
  assert.ok(tagTexts.every((t) => t === 'HNM'));

  // Block throwaway42
  await openMenu('people');
  await clickMenuItem('Block / Mute HN Users...');
  await shadowEval((sr) => {
    const dlg = sr.querySelector('[data-dialog-id="blocked_users"]');
    dlg.querySelector('input').value = 'throwaway42';
    dlg.querySelector('.aim-btn.primary').click();
    dlg.querySelector('.aim-win-btn').click();
  });
  const blockedText = await page.evaluate(() => document.querySelector('tr[id="42001440"] .hnaim-blocked-bar')?.textContent || '');
  assert.ok(blockedText.includes('[HNM Blocked: throwaway42]'));
});

await step('Help menu: Help, Thread Stats, About HNM + Preferences Midnight Dark Theme & List Setup tab', async () => {
  await openMenu('help');
  await clickMenuItem('HN Thread Statistics...');
  assert.equal(await shadowEval((sr) => Boolean(sr.querySelector('[data-dialog-id="thread_stats"]'))), true);
  await shadowEval((sr) => sr.querySelector('[data-dialog-id="thread_stats"] .aim-win-btn').click());

  await openMenu('help');
  await clickMenuItem('About HNM...');
  const aboutText = await shadowEval((sr) => sr.querySelector('[data-dialog-id="about"]').textContent);
  assert.ok(aboutText.includes('HNM Buddy List'));
  assert.ok(!/\b(AIM|AOL)\b/.test(aboutText));
  await shadowEval((sr) => sr.querySelector('[data-dialog-id="about"] .aim-win-btn').click());

  // List Setup tab
  await shadowEval((sr) => {
    Array.from(sr.querySelectorAll('.aim-tab')).find((b) => b.textContent === 'List Setup').click();
  });
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-setup-actions').style.display !== 'none'), true);

  // Switch back to Online tab & enable Midnight Dark Theme via Preferences
  await shadowEval((sr) => {
    Array.from(sr.querySelectorAll('.aim-tab')).find((b) => b.textContent === 'Online').click();
  });
  await openMenu('myaim');
  await clickMenuItem('Appearance & Theme...');
  await shadowEval((sr) => {
    const dlg = sr.querySelector('[data-dialog-id="preferences"]');
    dlg.querySelector('select').value = 'dark';
    dlg.querySelector('select').dispatchEvent(new Event('change'));
    dlg.querySelector('.aim-btn.primary').click();
  });
  assert.equal(await shadowEval((sr) => sr.querySelector('.aim-root').classList.contains('theme-dark')), true);

  // Capture Full-Page Screenshot #4: Midnight Dark Theme + Page Highlights + Blocked User Bar + Active Jump Banner
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-hnm-dark-mode.png'), fullPage: true });
});

await step('zero console or page errors occurred', () => {
  assert.deepEqual(errors, [], `Console/page errors detected: ${errors.join('; ')}`);
});

await browser.close();

await step('Chrome loads unpacked MV3 extension and renders HNM popup cleanly', async () => {
  const userDataDir = path.join(TEMP_DIR, 'chrome-ext-profile');
  fs.rmSync(userDataDir, { recursive: true, force: true });
  const extContext = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    executablePath: process.env.CHROME_EXECUTABLE || undefined,
    args: [
      `--disable-extensions-except=${ROOT}`,
      `--load-extension=${ROOT}`,
      '--headless=new'
    ]
  });

  try {
    let sw = extContext.serviceWorkers()[0];
    if (!sw) {
      sw = await extContext.waitForEvent('serviceworker', { timeout: 8000 });
    }
    const extId = new URL(sw.url()).host;
    assert.ok(extId && extId.length > 10);

    const popupPage = await extContext.newPage();
    const popupErrors = [];
    popupPage.on('pageerror', (e) => popupErrors.push(e.message));
    await popupPage.goto(`chrome-extension://${extId}/src/popup.html`, { waitUntil: 'domcontentloaded' });
    await popupPage.waitForSelector('#quick-add-input');
    const bodyText = await popupPage.textContent('body');
    assert.ok(bodyText.includes('HNM Buddy List'));
    assert.ok(!/\b(AIM|AOL)\b/.test(bodyText));
    assert.deepEqual(popupErrors, [], `Popup errors: ${popupErrors.join('; ')}`);
  } finally {
    await extContext.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

console.log(`All ${passed} Playwright E2E checks passed! Full-page screenshots saved to ${SCREENSHOTS_DIR}`);
