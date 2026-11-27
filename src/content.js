(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  async function bootstrap() {
    if (global.__HNAIM_INITIALIZED__) return;
    global.__HNAIM_INITIALIZED__ = true;

    const [data, winState] = await Promise.all([
      HNAIM.Storage.loadData(),
      HNAIM.Storage.loadWindowState()
    ]);

    const app = new HNAIM.BuddyListApp(data, winState);
    app.mount();
    HNAIM.app = app;

    // Watch HN comment tree for dynamically added/modified comments (debounced, ignoring our own UI nodes)
    const commentTree = document.querySelector('table.comment-tree');
    if (commentTree && typeof MutationObserver !== 'undefined') {
      let timer = null;
      const observer = new MutationObserver((mutations) => {
        const hasExternalChange = mutations.some((m) => {
          for (const n of Array.from(m.addedNodes || [])) {
            if (n.nodeType === 1 && (n.matches('.hnaim-jump-banner, .hnaim-buddy-tag, .hnaim-inline-follow, .hnaim-blocked-bar') || n.getAttribute('data-hnaim-ui'))) {
              return false;
            }
          }
          return m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0);
        });
        if (!hasExternalChange) return;
        clearTimeout(timer);
        timer = setTimeout(() => app.rescanThread(false), 350);
      });
      observer.observe(commentTree, { childList: true, subtree: false });
    }

    // Cross-tab live sync via chrome.storage.onChanged
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if ((areaName === 'sync' || areaName === 'local') && changes[HNAIM.STORAGE_KEY_DATA]) {
          const newVal = changes[HNAIM.STORAGE_KEY_DATA].newValue;
          if (newVal) {
            app.applyExternalDataUpdate(newVal);
          }
        }
      });
    }

    // Messages from popup / background service worker
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || typeof msg !== 'object') return false;
        switch (msg.type) {
          case 'HNAIM_GET_STATUS': {
            const online = app.getOnlineBuddies().map((b) => ({
              username: b.displayName,
              count: b.comments.length
            }));
            sendResponse({
              ok: true,
              isThread: Boolean(app.threadMeta && app.threadMeta.isThread),
              threadTitle: (app.threadMeta && app.threadMeta.title) || document.title,
              visible: !app.winState.hidden && !app.winState.minimized,
              online,
              totalBuddies: app.data.buddies.length
            });
            return true;
          }
          case 'HNAIM_TOGGLE_WINDOW':
            app.toggleWindowVisibility();
            sendResponse({ ok: true, visible: !app.winState.hidden && !app.winState.minimized });
            return true;

          case 'HNAIM_SHOW_WINDOW':
            app.signOn();
            sendResponse({ ok: true });
            return true;

          case 'HNAIM_RESET_WINDOW':
            app.resetWindowPosition();
            sendResponse({ ok: true });
            return true;

          case 'HNAIM_JUMP_BUDDY':
            if (msg.username) {
              app.signOn();
              app.jumpBuddyComment(msg.username, 1);
            }
            sendResponse({ ok: true });
            return true;

          case 'HNAIM_OPEN_ADD_BUDDY':
            app.signOn();
            app.dialogs.openAddBuddy();
            sendResponse({ ok: true });
            return true;

          default:
            return false;
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(globalThis);
