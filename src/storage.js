(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function normalizeUsername(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    // Accept pasted HN profile URLs like https://news.ycombinator.com/user?id=pg
    const urlMatch = s.match(/[?&]id=([A-Za-z0-9_-]+)/i);
    if (urlMatch) {
      s = urlMatch[1];
    }
    s = s.replace(/^@+/, '').trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) return '';
    return s;
  }

  function usernameKey(username) {
    return String(username || '').trim().toLowerCase();
  }

  function createDefaultData() {
    return {
      version: 1,
      groups: deepClone(HNAIM.DEFAULT_GROUPS),
      buddies: deepClone(HNAIM.STARTER_BUDDIES),
      blocked: [],
      away: {
        active: false,
        activeId: 'reading',
        message: HNAIM.DEFAULT_AWAY_PRESETS[0].message,
        presets: deepClone(HNAIM.DEFAULT_AWAY_PRESETS)
      },
      prefs: deepClone(HNAIM.DEFAULT_PREFS)
    };
  }

  function sanitizeData(raw) {
    const base = createDefaultData();
    if (!raw || typeof raw !== 'object') return base;

    const groups = Array.isArray(raw.groups) && raw.groups.length > 0
      ? raw.groups
          .filter((g) => g && typeof g.name === 'string' && g.name.trim())
          .map((g, idx) => ({
            id: typeof g.id === 'string' && g.id.trim() ? g.id.trim() : `group_${idx}`,
            name: g.name.trim().slice(0, 48),
            collapsed: Boolean(g.collapsed)
          }))
      : base.groups;

    const validGroupIds = new Set(groups.map((g) => g.id));
    const defaultGroupId = groups[0].id;

    const seenBuddies = new Set();
    const buddies = Array.isArray(raw.buddies)
      ? raw.buddies
          .map((b) => {
            if (typeof b === 'string') {
              const u = normalizeUsername(b);
              return u ? { username: u, groupId: defaultGroupId, note: '' } : null;
            }
            if (!b || typeof b !== 'object') return null;
            const u = normalizeUsername(b.username);
            if (!u) return null;
            return {
              username: u,
              groupId: validGroupIds.has(b.groupId) ? b.groupId : defaultGroupId,
              note: typeof b.note === 'string' ? b.note.slice(0, 240) : ''
            };
          })
          .filter((b) => {
            if (!b) return false;
            const key = usernameKey(b.username);
            if (seenBuddies.has(key)) return false;
            seenBuddies.add(key);
            return true;
          })
      : base.buddies;

    const seenBlocked = new Set();
    const blocked = Array.isArray(raw.blocked)
      ? raw.blocked
          .map((u) => normalizeUsername(typeof u === 'string' ? u : u && u.username))
          .filter((u) => {
            if (!u) return false;
            const k = usernameKey(u);
            if (seenBlocked.has(k)) return false;
            seenBlocked.add(k);
            return true;
          })
      : [];

    const awayRaw = raw.away && typeof raw.away === 'object' ? raw.away : {};
    const presets = Array.isArray(awayRaw.presets) && awayRaw.presets.length > 0
      ? awayRaw.presets
          .filter((p) => p && typeof p.title === 'string' && p.title.trim())
          .map((p, idx) => ({
            id: typeof p.id === 'string' && p.id ? p.id : `away_${idx}`,
            title: p.title.trim().slice(0, 40),
            message: typeof p.message === 'string' ? p.message.slice(0, 240) : ''
          }))
      : base.away.presets;

    const away = {
      active: Boolean(awayRaw.active),
      activeId: typeof awayRaw.activeId === 'string' ? awayRaw.activeId : presets[0].id,
      message: typeof awayRaw.message === 'string' && awayRaw.message.trim()
        ? awayRaw.message.slice(0, 240)
        : presets[0].message,
      presets
    };

    const prefs = Object.assign({}, base.prefs, raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {});
    if (!['classic', 'xp', 'dark'].includes(prefs.theme)) prefs.theme = 'classic';
    if (!['manual', 'alpha', 'comments'].includes(prefs.sortOrder)) prefs.sortOrder = 'manual';
    if (!['classic', 'subtle'].includes(prefs.highlightStyle)) prefs.highlightStyle = 'classic';
    prefs.soundVolume = Math.max(0, Math.min(1, Number(prefs.soundVolume) || 0.35));

    return {
      version: 1,
      groups,
      buddies,
      blocked,
      away,
      prefs
    };
  }

  function sanitizeWindowState(raw) {
    const base = deepClone(HNAIM.DEFAULT_WINDOW_STATE);
    if (!raw || typeof raw !== 'object') return base;
    return {
      x: typeof raw.x === 'number' && Number.isFinite(raw.x) ? raw.x : null,
      y: typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : base.y,
      width: typeof raw.width === 'number' && raw.width >= 190 && raw.width <= 520 ? raw.width : base.width,
      height: typeof raw.height === 'number' && raw.height >= 260 && raw.height <= 960 ? raw.height : base.height,
      minimized: Boolean(raw.minimized),
      hidden: Boolean(raw.hidden),
      rolledUp: Boolean(raw.rolledUp),
      offlineCollapsed: Boolean(raw.offlineCollapsed),
      activeTab: raw.activeTab === 'setup' ? 'setup' : 'online'
    };
  }

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome && chrome.storage && chrome.storage.local;
  }

  function storageGet(area, key) {
    return new Promise((resolve) => {
      if (hasChromeStorage() && chrome.storage[area]) {
        try {
          chrome.storage[area].get([key], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(undefined);
            } else {
              resolve(res ? res[key] : undefined);
            }
          });
          return;
        } catch (_e) {
          // fallback below
        }
      }
      try {
        const raw = global.localStorage && global.localStorage.getItem(key);
        resolve(raw ? JSON.parse(raw) : undefined);
      } catch (_e) {
        resolve(undefined);
      }
    });
  }

  function storageSet(area, key, value) {
    return new Promise((resolve) => {
      if (hasChromeStorage() && chrome.storage[area]) {
        try {
          chrome.storage[area].set({ [key]: value }, () => {
            resolve(!chrome.runtime || !chrome.runtime.lastError);
          });
          return;
        } catch (_e) {
          // fallback below
        }
      }
      try {
        if (global.localStorage) {
          global.localStorage.setItem(key, JSON.stringify(value));
        }
        resolve(true);
      } catch (_e) {
        resolve(false);
      }
    });
  }

  async function loadData() {
    // Prefer sync storage, fall back to local if sync unavailable
    let raw = await storageGet('sync', HNAIM.STORAGE_KEY_DATA);
    if (raw === undefined) {
      raw = await storageGet('local', HNAIM.STORAGE_KEY_DATA);
    }
    return sanitizeData(raw);
  }

  async function saveData(data) {
    const clean = sanitizeData(data);
    const okSync = await storageSet('sync', HNAIM.STORAGE_KEY_DATA, clean);
    await storageSet('local', HNAIM.STORAGE_KEY_DATA, clean);
    return okSync;
  }

  async function loadWindowState() {
    const raw = await storageGet('local', HNAIM.STORAGE_KEY_WINDOW);
    return sanitizeWindowState(raw);
  }

  async function saveWindowState(winState) {
    const clean = sanitizeWindowState(winState);
    return storageSet('local', HNAIM.STORAGE_KEY_WINDOW, clean);
  }

  // Pure state mutations
  function addBuddy(data, rawUsername, groupId, note) {
    const username = normalizeUsername(rawUsername);
    if (!username) return { data, added: false, error: 'Invalid HN username.' };

    const key = usernameKey(username);
    const next = deepClone(data);
    const existing = next.buddies.find((b) => usernameKey(b.username) === key);
    if (existing) {
      return { data: next, added: false, duplicate: true, buddy: existing, error: `${existing.username} is already on your Buddy List.` };
    }

    const targetGroup = next.groups.find((g) => g.id === groupId) || next.groups[0];
    const buddy = {
      username,
      groupId: targetGroup.id,
      note: typeof note === 'string' ? note.trim().slice(0, 240) : ''
    };
    next.buddies.push(buddy);
    return { data: next, added: true, buddy };
  }

  function removeBuddy(data, username) {
    const key = usernameKey(username);
    const next = deepClone(data);
    const before = next.buddies.length;
    next.buddies = next.buddies.filter((b) => usernameKey(b.username) !== key);
    return { data: next, removed: next.buddies.length < before };
  }

  function moveBuddyToGroup(data, username, targetGroupId) {
    const key = usernameKey(username);
    const next = deepClone(data);
    const grp = next.groups.find((g) => g.id === targetGroupId);
    const buddy = next.buddies.find((b) => usernameKey(b.username) === key);
    if (!grp || !buddy) return { data: next, moved: false };
    buddy.groupId = grp.id;
    return { data: next, moved: true };
  }

  function reorderBuddy(data, username, delta) {
    const key = usernameKey(username);
    const next = deepClone(data);
    const idx = next.buddies.findIndex((b) => usernameKey(b.username) === key);
    if (idx === -1) return { data: next, moved: false };
    const groupId = next.buddies[idx].groupId;
    // Find previous/next buddy in same group
    const step = delta < 0 ? -1 : 1;
    let swapIdx = idx + step;
    while (swapIdx >= 0 && swapIdx < next.buddies.length && next.buddies[swapIdx].groupId !== groupId) {
      swapIdx += step;
    }
    if (swapIdx < 0 || swapIdx >= next.buddies.length) return { data: next, moved: false };
    const tmp = next.buddies[idx];
    next.buddies[idx] = next.buddies[swapIdx];
    next.buddies[swapIdx] = tmp;
    return { data: next, moved: true };
  }

  function setBuddyNote(data, username, note) {
    const key = usernameKey(username);
    const next = deepClone(data);
    const buddy = next.buddies.find((b) => usernameKey(b.username) === key);
    if (!buddy) return { data: next, updated: false };
    buddy.note = String(note || '').trim().slice(0, 240);
    return { data: next, updated: true };
  }

  function addGroup(data, rawName) {
    const name = String(rawName || '').trim().slice(0, 48);
    if (!name) return { data, added: false, error: 'Group name cannot be empty.' };
    const next = deepClone(data);
    if (next.groups.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
      return { data: next, added: false, error: `Group "${name}" already exists.` };
    }
    const id = 'grp_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString(36).slice(-4);
    const group = { id, name, collapsed: false };
    next.groups.push(group);
    return { data: next, added: true, group };
  }

  function renameGroup(data, groupId, rawName) {
    const name = String(rawName || '').trim().slice(0, 48);
    if (!name) return { data, renamed: false, error: 'Group name cannot be empty.' };
    const next = deepClone(data);
    const grp = next.groups.find((g) => g.id === groupId);
    if (!grp) return { data: next, renamed: false, error: 'Group not found.' };
    if (next.groups.some((g) => g.id !== groupId && g.name.toLowerCase() === name.toLowerCase())) {
      return { data: next, renamed: false, error: `Group "${name}" already exists.` };
    }
    grp.name = name;
    return { data: next, renamed: true, group: grp };
  }

  function removeGroup(data, groupId, deleteBuddies) {
    const next = deepClone(data);
    if (next.groups.length <= 1) {
      return { data: next, removed: false, error: 'You must keep at least one Buddy group.' };
    }
    const idx = next.groups.findIndex((g) => g.id === groupId);
    if (idx === -1) return { data: next, removed: false, error: 'Group not found.' };
    next.groups.splice(idx, 1);
    const fallbackId = next.groups[0].id;
    if (deleteBuddies) {
      next.buddies = next.buddies.filter((b) => b.groupId !== groupId);
    } else {
      next.buddies.forEach((b) => {
        if (b.groupId === groupId) b.groupId = fallbackId;
      });
    }
    return { data: next, removed: true };
  }

  function reorderGroup(data, groupId, delta) {
    const next = deepClone(data);
    const idx = next.groups.findIndex((g) => g.id === groupId);
    if (idx === -1) return { data: next, moved: false };
    const target = idx + (delta < 0 ? -1 : 1);
    if (target < 0 || target >= next.groups.length) return { data: next, moved: false };
    const tmp = next.groups[idx];
    next.groups[idx] = next.groups[target];
    next.groups[target] = tmp;
    return { data: next, moved: true };
  }

  function addBlockedUser(data, rawUsername) {
    const username = normalizeUsername(rawUsername);
    if (!username) return { data, added: false, error: 'Invalid HN username.' };
    const key = usernameKey(username);
    const next = deepClone(data);
    if (next.blocked.some((u) => usernameKey(u) === key)) {
      return { data: next, added: false, error: `${username} is already blocked.` };
    }
    next.blocked.push(username);
    return { data: next, added: true, username };
  }

  function removeBlockedUser(data, username) {
    const key = usernameKey(username);
    const next = deepClone(data);
    const before = next.blocked.length;
    next.blocked = next.blocked.filter((u) => usernameKey(u) !== key);
    return { data: next, removed: next.blocked.length < before };
  }

  // Authentic classic AIM .blt (Buddy List Text) exporter!
  function exportAsBLT(data, screenName) {
    const sn = (screenName || data.prefs.screenName || 'HN_Buddy').replace(/"/g, '\\"');
    const lines = [
      'Config {',
      '  version 1',
      '}',
      'User {',
      `  screenName "${sn}"`,
      '}',
      'Buddy {',
      '  list {'
    ];
    for (const grp of data.groups) {
      const safeGrp = grp.name.replace(/"/g, '\\"');
      lines.push(`    "${safeGrp}" {`);
      const members = data.buddies.filter((b) => b.groupId === grp.id);
      for (const b of members) {
        lines.push(`      "${b.username}"`);
      }
      lines.push('    }');
    }
    lines.push('  }');
    lines.push('}');
    return lines.join('\n') + '\n';
  }

  function exportAsJSON(data) {
    return JSON.stringify(
      {
        format: 'hnm-buddy-list',
        version: 1,
        exportedAt: new Date().toISOString(),
        groups: data.groups,
        buddies: data.buddies,
        blocked: data.blocked,
        away: data.away,
        prefs: data.prefs
      },
      null,
      2
    );
  }

  function parseBLT(text) {
    const listStart = text.search(/list\s*\{/i);
    if (listStart === -1) return null;
    const afterList = text.slice(listStart).replace(/^list\s*\{/i, '');
    const groups = [];
    const buddies = [];
    const groupRegex = /"([^"]+)"\s*\{([^}]*)\}/g;
    let m;
    while ((m = groupRegex.exec(afterList)) !== null) {
      const grpName = m[1].trim();
      if (!grpName) continue;
      const grpId = 'grp_' + grpName.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + groups.length;
      groups.push({ id: grpId, name: grpName, collapsed: false });
      const body = m[2];
      const itemRegex = /"([^"]+)"|([A-Za-z0-9_-]+)/g;
      let im;
      while ((im = itemRegex.exec(body)) !== null) {
        const u = normalizeUsername(im[1] || im[2]);
        if (u) buddies.push({ username: u, groupId: grpId, note: '' });
      }
    }
    if (groups.length === 0 && buddies.length === 0) return null;
    return { groups, buddies };
  }

  function parseImportText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return { ok: false, error: 'Nothing to import.' };

    // 1. Try JSON
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const buddies = parsed
            .map((x) => normalizeUsername(typeof x === 'string' ? x : x && x.username))
            .filter(Boolean)
            .map((username) => ({ username, groupId: 'buddies', note: '' }));
          return { ok: true, format: 'json-array', groups: [], buddies };
        }
        if (parsed && typeof parsed === 'object') {
          return {
            ok: true,
            format: 'json',
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            buddies: Array.isArray(parsed.buddies) ? parsed.buddies : [],
            blocked: Array.isArray(parsed.blocked) ? parsed.blocked : undefined,
            prefs: parsed.prefs && typeof parsed.prefs === 'object' ? parsed.prefs : undefined
          };
        }
      } catch (_e) {
        // Fall through to BLT / plain list
      }
    }

    // 2. Try classic AIM .blt
    if (/Buddy\s*\{/i.test(trimmed) || /list\s*\{/i.test(trimmed)) {
      const blt = parseBLT(trimmed);
      if (blt) {
        return { ok: true, format: 'blt', groups: blt.groups, buddies: blt.buddies };
      }
    }

    // 3. Plain text list (lines or commas)
    const tokens = trimmed.split(/[\r\n,;]+/).map((s) => normalizeUsername(s)).filter(Boolean);
    if (tokens.length === 0) {
      return { ok: false, error: 'Could not find any valid Hacker News usernames in input.' };
    }
    return {
      ok: true,
      format: 'text',
      groups: [],
      buddies: tokens.map((username) => ({ username, groupId: 'buddies', note: '' }))
    };
  }

  function mergeImportedData(currentData, imported, replaceAll) {
    let next = replaceAll ? createDefaultData() : deepClone(currentData);
    if (replaceAll) {
      next.buddies = [];
      if (imported.groups && imported.groups.length > 0) {
        next.groups = [];
      }
    }

    const groupIdMap = new Map();
    if (Array.isArray(imported.groups)) {
      for (const g of imported.groups) {
        if (!g || !g.name) continue;
        const existing = next.groups.find((eg) => eg.name.toLowerCase() === g.name.trim().toLowerCase());
        if (existing) {
          groupIdMap.set(g.id, existing.id);
        } else {
          const newId = g.id && !next.groups.some((eg) => eg.id === g.id)
            ? g.id
            : 'grp_' + g.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + next.groups.length;
          next.groups.push({ id: newId, name: g.name.trim().slice(0, 48), collapsed: Boolean(g.collapsed) });
          groupIdMap.set(g.id, newId);
        }
      }
    }
    if (next.groups.length === 0) {
      next.groups = deepClone(HNAIM.DEFAULT_GROUPS);
    }

    let addedCount = 0;
    const seen = new Set(next.buddies.map((b) => usernameKey(b.username)));
    if (Array.isArray(imported.buddies)) {
      for (const b of imported.buddies) {
        const u = normalizeUsername(typeof b === 'string' ? b : b && b.username);
        if (!u) continue;
        const k = usernameKey(u);
        if (seen.has(k)) continue;
        seen.add(k);
        const mappedGroupId = (b && groupIdMap.get(b.groupId)) ||
          (b && next.groups.some((g) => g.id === b.groupId) ? b.groupId : next.groups[0].id);
        next.buddies.push({
          username: u,
          groupId: mappedGroupId,
          note: b && typeof b.note === 'string' ? b.note.slice(0, 240) : ''
        });
        addedCount++;
      }
    }

    if (Array.isArray(imported.blocked)) {
      const seenBlk = new Set(next.blocked.map(usernameKey));
      for (const u of imported.blocked) {
        const cleanU = normalizeUsername(u);
        if (cleanU && !seenBlk.has(usernameKey(cleanU))) {
          seenBlk.add(usernameKey(cleanU));
          next.blocked.push(cleanU);
        }
      }
    }

    next = sanitizeData(next);
    return { data: next, addedCount };
  }

  HNAIM.Storage = {
    deepClone,
    normalizeUsername,
    usernameKey,
    createDefaultData,
    sanitizeData,
    sanitizeWindowState,
    loadData,
    saveData,
    loadWindowState,
    saveWindowState,
    addBuddy,
    removeBuddy,
    moveBuddyToGroup,
    reorderBuddy,
    setBuddyNote,
    addGroup,
    renameGroup,
    removeGroup,
    reorderGroup,
    addBlockedUser,
    removeBlockedUser,
    exportAsBLT,
    exportAsJSON,
    parseImportText,
    mergeImportedData
  };
})(globalThis);
