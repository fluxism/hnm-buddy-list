(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  const ALLOWED_TAGS = new Set(['P', 'I', 'EM', 'B', 'STRONG', 'A', 'CODE', 'PRE', 'BR', 'SPAN']);

  function isThreadPage(doc, loc) {
    const locationObj = loc || global.location;
    const documentObj = doc || global.document;
    const pathname = (locationObj && locationObj.pathname) || '';
    if (pathname === '/item' || pathname === '/context') return true;
    return Boolean(documentObj && documentObj.querySelector('table.comment-tree, tr.athing.comtr'));
  }

  function getLoggedInUser(doc) {
    const documentObj = doc || global.document;
    if (!documentObj) return '';
    const meEl = documentObj.querySelector('#me, .pagetop a[href^="user?id="]');
    return meEl ? meEl.textContent.trim() : '';
  }

  function extractUsernameFromLink(linkEl) {
    if (!linkEl) return '';
    const text = linkEl.textContent ? linkEl.textContent.trim() : '';
    if (text) return text;
    const href = linkEl.getAttribute('href') || '';
    const m = href.match(/[?&]id=([A-Za-z0-9_-]+)/i);
    return m ? m[1] : '';
  }

  function findCommentAuthorLink(row) {
    if (!row) return null;
    return row.querySelector(
      '.comhead a.hnuser, .comhead a[href^="user?id="], .comhead a[href^="/user?id="], .comhead a[href*="news.ycombinator.com/user?id="]'
    );
  }

  function getThreadMeta(doc, loc) {
    const documentObj = doc || global.document;
    const locationObj = loc || global.location;
    const params = new URLSearchParams((locationObj && locationObj.search) || '');
    const id = params.get('id') || '';
    const titleEl = documentObj && documentObj.querySelector('table.fatitem .titleline a, table.fatitem .storylink');
    const opEl = documentObj && documentObj.querySelector(
      'table.fatitem .subtext a.hnuser, table.fatitem .subtext a[href^="user?id="], table.fatitem .subtext a[href^="/user?id="], table.fatitem a.hnuser, table.fatitem a[href^="user?id="]'
    );
    const title = titleEl ? titleEl.textContent.trim() : (documentObj && documentObj.title) || 'Hacker News';
    const op = extractUsernameFromLink(opEl);
    const isThread = isThreadPage(documentObj, locationObj);
    return { id, title, op, isThread };
  }

  // Safely sanitize HN comment HTML into plain safe markup for the AIM IM Comment Viewer
  function sanitizeCommentNode(sourceNode, doc) {
    const documentObj = doc || global.document;
    const frag = documentObj.createDocumentFragment();
    if (!sourceNode) return frag;

    function walk(node, parent) {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3) {
          parent.appendChild(documentObj.createTextNode(child.nodeValue || ''));
        } else if (child.nodeType === 1) {
          const tag = child.tagName.toUpperCase();
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME') continue;
          if (child.classList && child.classList.contains('reply')) continue;
          if (ALLOWED_TAGS.has(tag)) {
            const el = documentObj.createElement(tag.toLowerCase());
            if (tag === 'A') {
              const href = child.getAttribute('href') || '';
              if (/^(https?:\/\/|item\?|user\?|\/)/i.test(href)) {
                el.setAttribute('href', href);
                el.setAttribute('target', '_blank');
                el.setAttribute('rel', 'noopener noreferrer');
              }
            }
            walk(child, el);
            parent.appendChild(el);
          } else {
            walk(child, parent);
          }
        }
      }
    }

    walk(sourceNode, frag);
    return frag;
  }

  function extractCommentPlainText(commEl) {
    if (!commEl) return '';
    return commEl.textContent.replace(/\s+/g, ' ').trim();
  }

  function scanThreadComments(doc) {
    const documentObj = doc || global.document;
    const rows = Array.from(documentObj.querySelectorAll('tr.athing.comtr, tr.comtr'));
    const allComments = [];
    const byUser = new Map(); // lowerKey -> { username, comments: [...] }

    rows.forEach((row, domOrder) => {
      const userEl = findCommentAuthorLink(row);
      if (!userEl) return;
      const username = extractUsernameFromLink(userEl);
      if (!username) return;

      const key = HNAIM.Storage.usernameKey(username);
      const ageEl = row.querySelector('.comhead .age');
      const ageLink = ageEl ? ageEl.querySelector('a') : null;
      const ageText = ageEl ? ageEl.textContent.trim() : '';
      const rawTitle = ageEl ? ageEl.getAttribute('title') || '' : '';
      const titleParts = rawTitle.trim().split(/\s+/);
      const isoDate = titleParts[0] || '';
      let epochSec = Number(titleParts[1]) || 0;
      if (!epochSec && isoDate) {
        const parsedMs = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(isoDate) ? isoDate : isoDate + 'Z');
        if (Number.isFinite(parsedMs)) epochSec = Math.floor(parsedMs / 1000);
      }
      const permalink = (ageLink && ageLink.getAttribute('href')) || (row.id ? `item?id=${row.id}` : '');
      const indEl = row.querySelector('td.ind');
      const indent = indEl ? parseInt(indEl.getAttribute('indent') || '0', 10) || 0 : 0;
      const commEl = row.querySelector('.commtext');
      const replyEl = row.querySelector('.reply a');

      const item = {
        id: row.id || `row_${domOrder}`,
        domOrder,
        username,
        userKey: key,
        row,
        userEl,
        commEl,
        indent,
        ageText,
        isoDate,
        epochSec,
        permalink,
        replyHref: replyEl ? replyEl.getAttribute('href') : '',
        snippet: extractCommentPlainText(commEl).slice(0, 180)
      };

      allComments.push(item);
      if (!byUser.has(key)) {
        byUser.set(key, { username, comments: [] });
      }
      byUser.get(key).comments.push(item);
    });

    return {
      allComments,
      byUser,
      totalComments: allComments.length,
      uniqueAuthors: byUser.size
    };
  }

  // If a target comment is hidden inside collapsed parent comment(s), expand them cleanly
  function ensureCommentVisible(targetRow, doc) {
    if (!targetRow) return false;
    const documentObj = doc || global.document;
    let expandedAny = false;

    const allRows = Array.from(documentObj.querySelectorAll('tr.athing.comtr, tr.comtr'));
    const idx = allRows.indexOf(targetRow);
    if (idx !== -1 && targetRow.classList.contains('noshow')) {
      const targetIndent = parseInt((targetRow.querySelector('td.ind') && targetRow.querySelector('td.ind').getAttribute('indent')) || '0', 10) || 0;
      let neededMaxIndent = targetIndent;
      const ancestorsToExpand = [];
      for (let i = idx - 1; i >= 0; i--) {
        const r = allRows[i];
        const rIndent = parseInt((r.querySelector('td.ind') && r.querySelector('td.ind').getAttribute('indent')) || '0', 10) || 0;
        if (rIndent < neededMaxIndent) {
          neededMaxIndent = rIndent;
          if (r.classList.contains('coll')) {
            ancestorsToExpand.push(r);
          }
          if (rIndent === 0) break;
        }
      }
      // Expand from outermost ancestor inward
      ancestorsToExpand.reverse().forEach((anc) => {
        const togg = anc.querySelector('a.togg');
        if (togg) {
          togg.click();
          expandedAny = true;
        } else {
          anc.classList.remove('coll');
          expandedAny = true;
        }
      });
      // Fallback in case HN's toggle script didn't run (e.g. static snapshot / test fixture)
      if (targetRow.classList.contains('noshow')) {
        targetRow.classList.remove('noshow');
        expandedAny = true;
      }
    }

    if (targetRow.classList.contains('coll')) {
      const selfTogg = targetRow.querySelector('a.togg');
      if (selfTogg) {
        selfTogg.click();
        expandedAny = true;
      }
      if (targetRow.classList.contains('coll')) {
        targetRow.classList.remove('coll');
        const commentDiv = targetRow.querySelector('.comment');
        if (commentDiv) commentDiv.classList.remove('noshow');
        expandedAny = true;
      }
    }

    return expandedAny;
  }

  let activeBannerEl = null;
  let activeHighlightedRow = null;

  function clearActiveHighlight(doc) {
    const documentObj = doc || global.document;
    if (activeHighlightedRow) {
      activeHighlightedRow.classList.remove('hnaim-active-comment', 'hnaim-flash', 'hnaim-style-subtle');
      activeHighlightedRow = null;
    }
    if (activeBannerEl && activeBannerEl.parentNode) {
      activeBannerEl.parentNode.removeChild(activeBannerEl);
    }
    activeBannerEl = null;
    documentObj.querySelectorAll('.hnaim-active-comment').forEach((el) => {
      el.classList.remove('hnaim-active-comment', 'hnaim-flash', 'hnaim-style-subtle');
    });
  }

  function highlightAndScrollToComment(commentItem, index, total, prefs, callbacks, doc) {
    const documentObj = doc || global.document;
    if (!commentItem || !commentItem.row) return false;

    if (prefs.autoExpandCollapsed) {
      ensureCommentVisible(commentItem.row, documentObj);
    }

    clearActiveHighlight(documentObj);

    const row = commentItem.row;
    row.classList.add('hnaim-active-comment');
    if (prefs.highlightStyle === 'subtle') {
      row.classList.add('hnaim-style-subtle');
    }
    // Restart animation cleanly
    void row.offsetWidth;
    row.classList.add('hnaim-flash');
    activeHighlightedRow = row;

    // Attach crisp floating HNM jump indicator directly inside the comment cell
    const targetCell = row.querySelector('td.default') || row;
    const banner = documentObj.createElement('div');
    banner.className = 'hnaim-jump-banner';
    banner.setAttribute('data-hnaim-ui', '1');

    const label = documentObj.createElement('span');
    label.className = 'hnaim-jump-label';
    label.textContent = `HNM Buddy: ${commentItem.username} (${index + 1}/${total})`;

    const controls = documentObj.createElement('span');
    controls.className = 'hnaim-jump-controls';

    if (total > 1) {
      const prevBtn = documentObj.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'hnaim-jump-btn';
      prevBtn.textContent = '◀ Prev';
      prevBtn.title = 'Jump to previous comment by ' + commentItem.username;
      prevBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (callbacks && callbacks.onPrev) callbacks.onPrev(commentItem.username);
      });

      const nextBtn = documentObj.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'hnaim-jump-btn';
      nextBtn.textContent = 'Next ▶';
      nextBtn.title = 'Jump to next comment by ' + commentItem.username;
      nextBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (callbacks && callbacks.onNext) callbacks.onNext(commentItem.username);
      });

      controls.appendChild(prevBtn);
      controls.appendChild(nextBtn);
    }

    const closeBtn = documentObj.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'hnaim-jump-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Dismiss highlight';
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearActiveHighlight(documentObj);
    });
    controls.appendChild(closeBtn);

    banner.appendChild(label);
    banner.appendChild(controls);
    targetCell.insertBefore(banner, targetCell.firstChild);
    activeBannerEl = banner;

    if (typeof row.scrollIntoView === 'function') {
      try {
        row.scrollIntoView({
          behavior: prefs.smoothScroll ? 'smooth' : 'auto',
          block: 'center'
        });
      } catch (_e) {
        row.scrollIntoView();
      }
    }
    return true;
  }

  function applyPageBuddyHighlights(scan, buddyKeySet, enabled, doc) {
    const documentObj = doc || global.document;
    documentObj.querySelectorAll('.hnaim-buddy-row').forEach((el) => el.classList.remove('hnaim-buddy-row'));
    documentObj.querySelectorAll('.hnaim-buddy-tag').forEach((el) => el.remove());

    if (!enabled || !scan) return;

    for (const c of scan.allComments) {
      if (buddyKeySet.has(c.userKey)) {
        c.row.classList.add('hnaim-buddy-row');
        if (c.userEl && !c.userEl.parentNode.querySelector('.hnaim-buddy-tag')) {
          const tag = documentObj.createElement('span');
          tag.className = 'hnaim-buddy-tag';
          tag.textContent = 'HNM';
          tag.title = 'Followed on HNM Buddy List';
          c.userEl.insertAdjacentElement('afterend', tag);
        }
      }
    }
  }

  function applyBlockedUsers(scan, blockedList, doc) {
    const documentObj = doc || global.document;
    const blockedSet = new Set((blockedList || []).map(HNAIM.Storage.usernameKey));

    // Clean up existing block placeholders
    documentObj.querySelectorAll('.hnaim-blocked-row').forEach((el) => {
      el.classList.remove('hnaim-blocked-row', 'hnaim-blocked-revealed');
    });
    documentObj.querySelectorAll('.hnaim-blocked-bar').forEach((el) => el.remove());

    if (!scan || blockedSet.size === 0) return;

    for (const c of scan.allComments) {
      if (!blockedSet.has(c.userKey)) continue;
      c.row.classList.add('hnaim-blocked-row');
      const cell = c.row.querySelector('td.default');
      if (!cell) continue;

      const bar = documentObj.createElement('div');
      bar.className = 'hnaim-blocked-bar';
      const txt = documentObj.createElement('span');
      txt.textContent = `[HNM Blocked: ${c.username}] `;
      const toggle = documentObj.createElement('a');
      toggle.href = '#';
      toggle.textContent = 'show comment';
      toggle.addEventListener('click', (e) => {
        e.preventDefault();
        const revealed = c.row.classList.toggle('hnaim-blocked-revealed');
        toggle.textContent = revealed ? 'hide comment' : 'show comment';
      });
      bar.appendChild(txt);
      bar.appendChild(toggle);
      cell.insertBefore(bar, cell.firstChild);
    }
  }

  function applyInlineAddButtons(scan, buddyKeySet, enabled, onToggleBuddy, doc) {
    const documentObj = doc || global.document;
    documentObj.querySelectorAll('.hnaim-inline-follow').forEach((el) => el.remove());
    if (!enabled || !scan) return;

    for (const c of scan.allComments) {
      if (!c.userEl || !c.userEl.parentNode) continue;
      const isBuddy = buddyKeySet.has(c.userKey);
      const btn = documentObj.createElement('a');
      btn.href = '#';
      btn.className = 'hnaim-inline-follow' + (isBuddy ? ' is-buddy' : '');
      btn.textContent = isBuddy ? '[★HNM]' : '[+HNM]';
      btn.title = isBuddy
        ? `${c.username} is on your HNM Buddy List (click to remove)`
        : `Add ${c.username} to your HNM Buddy List`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (onToggleBuddy) onToggleBuddy(c.username, !isBuddy);
      });
      c.userEl.insertAdjacentElement('afterend', btn);
    }
  }

  // Same-origin live HN user profile fetch (requires zero extra host permissions!)
  async function fetchHNUserProfile(username) {
    const clean = HNAIM.Storage.normalizeUsername(username);
    if (!clean) return { ok: false, error: 'Invalid username' };
    const profileUrl = `https://news.ycombinator.com/user?id=${encodeURIComponent(clean)}`;

    try {
      const fetchUrl = (global.location && global.location.origin === 'https://news.ycombinator.com')
        ? `/user?id=${encodeURIComponent(clean)}`
        : profileUrl;
      const res = await fetch(fetchUrl, { credentials: 'same-origin' });
      if (!res.ok) {
        return { ok: false, username: clean, profileUrl, error: `HTTP ${res.status}` };
      }
      const html = await res.text();
      if (/No such user/i.test(html)) {
        return { ok: false, username: clean, profileUrl, error: 'No such Hacker News user.' };
      }
      const parser = new DOMParser();
      const parsed = parser.parseFromString(html, 'text/html');
      const rows = Array.from(parsed.querySelectorAll('table tr'));
      let created = '';
      let karma = '';
      let about = '';
      for (const tr of rows) {
        const tds = tr.querySelectorAll('td');
        if (tds.length >= 2) {
          const k = tds[0].textContent.trim().toLowerCase();
          const v = tds[1].textContent.trim();
          if (k === 'created:') created = v;
          else if (k === 'karma:') karma = v;
          else if (k === 'about:') about = v;
        }
      }
      return {
        ok: true,
        username: clean,
        profileUrl,
        submissionsUrl: `https://news.ycombinator.com/submitted?id=${encodeURIComponent(clean)}`,
        commentsUrl: `https://news.ycombinator.com/threads?id=${encodeURIComponent(clean)}`,
        created: created || 'Unknown',
        karma: karma || 'Unknown',
        about: about || '(No bio)'
      };
    } catch (err) {
      return {
        ok: false,
        username: clean,
        profileUrl,
        submissionsUrl: `https://news.ycombinator.com/submitted?id=${encodeURIComponent(clean)}`,
        commentsUrl: `https://news.ycombinator.com/threads?id=${encodeURIComponent(clean)}`,
        error: err && err.message ? err.message : 'Unable to fetch profile'
      };
    }
  }

  HNAIM.HNDom = {
    isThreadPage,
    getLoggedInUser,
    getThreadMeta,
    sanitizeCommentNode,
    scanThreadComments,
    ensureCommentVisible,
    clearActiveHighlight,
    highlightAndScrollToComment,
    applyPageBuddyHighlights,
    applyBlockedUsers,
    applyInlineAddButtons,
    fetchHNUserProfile
  };
})(globalThis);
