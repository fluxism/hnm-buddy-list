(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'className') node.className = v;
        else if (k === 'textContent') node.textContent = v;
        else if (k === 'innerHTML') node.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (children) {
      const list = Array.isArray(children) ? children : [children];
      for (const c of list) {
        if (c === null || c === undefined || c === false) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  class BuddyListApp {
    constructor(data, winState) {
      this.data = data;
      this.winState = winState;
      this.scan = null;
      this.threadMeta = null;
      this.buddyCursors = new Map(); // userKey -> current comment index (-1 before first jump)
      this.globalCycleIndex = -1;
      this.selectedKey = null; // 'buddy:<lower>' | 'group:<id>' | null
      this.openMenuId = null;
      this.topZ = 100;
      this.statusMessage = '';
      this.inlineFilter = '';
      this.showInlineFilter = false;
      this.contextMenuEl = null;
      this.hostEl = null;
      this.shadow = null;
      this.rootEl = null;
      this.mainWin = null;
      this.trayBtn = null;
      this.dialogs = new HNAIM.DialogManager(this);
      this.hasPlayedInitialOnlineSound = false;
    }

    mount() {
      // Inject minimal page-level highlight/block stylesheet
      if (!document.getElementById('hnaim-page-style')) {
        const pageStyle = document.createElement('style');
        pageStyle.id = 'hnaim-page-style';
        pageStyle.textContent = HNAIM.PAGE_CSS;
        (document.head || document.documentElement).appendChild(pageStyle);
      }

      // Mount isolated Shadow DOM host
      let existingHost = document.getElementById('hnaim-shadow-host');
      if (existingHost) existingHost.remove();

      this.hostEl = document.createElement('div');
      this.hostEl.id = 'hnaim-shadow-host';
      this.hostEl.setAttribute('data-hnaim-ui', '1');
      this.shadow = this.hostEl.attachShadow({ mode: 'open' });

      const styleEl = document.createElement('style');
      styleEl.textContent = HNAIM.SHADOW_CSS;
      this.shadow.appendChild(styleEl);

      this.rootEl = el('div', { className: 'aim-root' });
      this.shadow.appendChild(this.rootEl);
      document.body.appendChild(this.hostEl);

      this.buildMainWindow();
      this.buildTrayButton();
      this.applyThemeClasses();
      this.rescanThread(true);
      this.applyWindowGeometry();
      this.updateVisibility();
      this.bindGlobalEvents();
    }

    getScreenName() {
      if (this.data.prefs.screenName && this.data.prefs.screenName.trim()) {
        return this.data.prefs.screenName.trim();
      }
      return HNAIM.HNDom.getLoggedInUser(document) || 'HN_Buddy';
    }

    applyThemeClasses() {
      if (!this.rootEl) return;
      this.rootEl.classList.remove('theme-classic', 'theme-xp', 'theme-dark', 'compact');
      this.rootEl.classList.add('theme-' + (this.data.prefs.theme || 'classic'));
      if (this.data.prefs.compact) {
        this.rootEl.classList.add('compact');
      }
    }

    focusWindow(winEl) {
      this.topZ += 1;
      const allWins = this.rootEl.querySelectorAll('.aim-window');
      allWins.forEach((w) => {
        if (w === winEl) {
          w.classList.remove('inactive');
          w.style.zIndex = String(this.topZ);
        } else {
          w.classList.add('inactive');
        }
      });
    }

    attachDrag(winEl, handleEl, onDragEnd) {
      handleEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('button')) return;
        e.preventDefault();
        this.focusWindow(winEl);

        const rect = winEl.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = rect.left;
        const origTop = rect.top;

        handleEl.setPointerCapture && handleEl.setPointerCapture(e.pointerId);

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const maxLeft = Math.max(0, window.innerWidth - 60);
          const maxTop = Math.max(0, window.innerHeight - 28);
          const newLeft = Math.max(-rect.width + 60, Math.min(maxLeft, origLeft + dx));
          const newTop = Math.max(0, Math.min(maxTop, origTop + dy));
          winEl.style.left = Math.round(newLeft) + 'px';
          winEl.style.top = Math.round(newTop) + 'px';
          winEl.style.right = 'auto';
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (onDragEnd) {
            const finalRect = winEl.getBoundingClientRect();
            onDragEnd(Math.round(finalRect.left), Math.round(finalRect.top));
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    attachResize(winEl, gripEl) {
      gripEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        this.focusWindow(winEl);

        const rect = winEl.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const origW = rect.width;
        const origH = rect.height;

        const onMove = (ev) => {
          const newW = Math.max(198, Math.min(500, origW + (ev.clientX - startX)));
          const newH = Math.max(280, Math.min(window.innerHeight - 20, origH + (ev.clientY - startY)));
          winEl.style.width = Math.round(newW) + 'px';
          winEl.style.height = Math.round(newH) + 'px';
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const finalRect = winEl.getBoundingClientRect();
          this.winState.width = Math.round(finalRect.width);
          this.winState.height = Math.round(finalRect.height);
          HNAIM.Storage.saveWindowState(this.winState);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    applyWindowGeometry() {
      if (!this.mainWin) return;
      const w = Math.max(198, Math.min(500, this.winState.width || 236));
      const h = Math.max(280, Math.min(window.innerHeight - 24, this.winState.height || 492));
      let x = this.winState.x;
      if (x === null || x === undefined) {
        x = Math.max(8, window.innerWidth - w - 16);
      } else {
        x = Math.max(0, Math.min(window.innerWidth - 60, x));
      }
      const y = Math.max(0, Math.min(window.innerHeight - 40, this.winState.y || 44));

      this.mainWin.style.left = Math.round(x) + 'px';
      this.mainWin.style.top = Math.round(y) + 'px';
      this.mainWin.style.width = Math.round(w) + 'px';
      this.mainWin.style.height = Math.round(h) + 'px';
      this.mainWin.classList.toggle('rolled-up', Boolean(this.winState.rolledUp));
    }

    resetWindowPosition() {
      this.winState.x = null;
      this.winState.y = 44;
      this.winState.width = 236;
      this.winState.height = 492;
      this.winState.rolledUp = false;
      this.winState.minimized = false;
      this.winState.hidden = false;
      HNAIM.Storage.saveWindowState(this.winState);
      this.applyWindowGeometry();
      this.updateVisibility();
      this.setStatus('Window position reset');
    }

    buildMainWindow() {
      this.mainWin = el('div', {
        className: 'aim-window aim-buddylist-window',
        'data-aim-main': '1',
        role: 'region',
        'aria-label': 'HNM Buddy List'
      });

      this.titleTextEl = el('span', { className: 'aim-titlebar-text', textContent: "Buddy List Window" });

      const minBtn = el('button', {
        type: 'button',
        className: 'aim-win-btn',
        title: 'Minimize to Dock',
        textContent: '_',
        onClick: (e) => {
          e.stopPropagation();
          this.setMinimized(true);
        }
      });

      this.rollBtn = el('button', {
        type: 'button',
        className: 'aim-win-btn',
        title: 'Roll Up / Expand Window Shade',
        textContent: '□',
        onClick: (e) => {
          e.stopPropagation();
          this.winState.rolledUp = !this.winState.rolledUp;
          this.mainWin.classList.toggle('rolled-up', this.winState.rolledUp);
          HNAIM.Storage.saveWindowState(this.winState);
        }
      });

      const closeBtn = el('button', {
        type: 'button',
        className: 'aim-win-btn',
        title: 'Sign Off (Hide Buddy List)',
        textContent: '×',
        onClick: (e) => {
          e.stopPropagation();
          this.signOff();
        }
      });

      const titlebar = el('div', { className: 'aim-titlebar' }, [
        el('div', { className: 'aim-titlebar-left' }, [
          el('span', { className: 'aim-titlebar-icon', innerHTML: HNAIM.ICONS.hnmLogo }),
          this.titleTextEl
        ]),
        el('div', { className: 'aim-win-controls' }, [minBtn, this.rollBtn, closeBtn])
      ]);

      titlebar.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        this.winState.rolledUp = !this.winState.rolledUp;
        this.mainWin.classList.toggle('rolled-up', this.winState.rolledUp);
        HNAIM.Storage.saveWindowState(this.winState);
      });

      this.menubarEl = el('div', { className: 'aim-menubar', role: 'menubar' });
      this.bannerSubEl = el('span', { className: 'aim-banner-sub', textContent: 'Hacker News' });
      this.bannerEl = el('div', { className: 'aim-banner' }, [
        el('div', { className: 'aim-banner-brand' }, [
          el('span', { className: 'aim-banner-logo', innerHTML: HNAIM.ICONS.hnmLogo }),
          el('div', { className: 'aim-banner-wordmark' }, [
            el('span', { className: 'aim-banner-title', textContent: 'HNM' }),
            this.bannerSubEl
          ])
        ]),
        el('span', { className: 'aim-banner-hn', title: 'Hacker News Messenger', textContent: 'HN' })
      ]);

      this.awayStripEl = el('div', { className: 'aim-away-strip', style: { display: 'none' } });

      // Tabs (Online | List Setup)
      this.onlineTabBtn = el('button', {
        type: 'button',
        className: 'aim-tab',
        textContent: 'Online',
        onClick: () => this.setActiveTab('online')
      });
      this.setupTabBtn = el('button', {
        type: 'button',
        className: 'aim-tab',
        textContent: 'List Setup',
        onClick: () => this.setActiveTab('setup')
      });

      this.filterInputEl = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'Filter buddies...',
        onInput: () => {
          this.inlineFilter = this.filterInputEl.value;
          this.renderBuddyTree();
        }
      });
      this.filterBarEl = el('div', { className: 'aim-filter-bar', style: { display: 'none' } }, [
        this.filterInputEl,
        el('button', {
          type: 'button',
          className: 'aim-btn aim-btn-sm',
          textContent: '×',
          title: 'Clear filter',
          onClick: () => {
            this.inlineFilter = '';
            this.filterInputEl.value = '';
            this.showInlineFilter = false;
            this.filterBarEl.style.display = 'none';
            this.renderBuddyTree();
          }
        })
      ]);

      this.treeBoxEl = el('div', { className: 'aim-tree-box', tabindex: '0', role: 'tree' });
      this.treeBoxEl.addEventListener('keydown', (e) => this.handleTreeKeydown(e));

      this.setupActionsEl = el('div', { className: 'aim-setup-actions', style: { display: 'none' } });
      this.buildSetupButtons();

      const tabsWrap = el('div', { className: 'aim-tabs-wrap' }, [
        el('div', { className: 'aim-tabs' }, [this.onlineTabBtn, this.setupTabBtn]),
        el('div', { className: 'aim-tab-panel' }, [
          this.filterBarEl,
          this.treeBoxEl,
          this.setupActionsEl
        ])
      ]);

      // Classic AIM Bottom Toolbar
      this.tbImBtn = el('button', {
        type: 'button',
        className: 'aim-tool-btn',
        title: 'View selected buddy comments (IM Window)',
        onClick: () => this.actionOpenIM()
      }, [el('span', { innerHTML: HNAIM.ICONS.imBubble }), el('span', { textContent: 'IM' })]);

      this.tbInfoBtn = el('button', {
        type: 'button',
        className: 'aim-tool-btn',
        title: 'Get HN Buddy Info',
        onClick: () => this.actionGetInfo()
      }, [el('span', { innerHTML: HNAIM.ICONS.buddyInfo }), el('span', { textContent: 'Info' })]);

      this.tbChatBtn = el('button', {
        type: 'button',
        className: 'aim-tool-btn',
        title: 'Thread Buddy Chat (all online buddies)',
        onClick: () => this.dialogs.openThreadBuddyChat()
      }, [el('span', { innerHTML: HNAIM.ICONS.chatRoom }), el('span', { textContent: 'Chat' })]);

      this.tbAddBtn = el('button', {
        type: 'button',
        className: 'aim-tool-btn',
        title: 'Add a Buddy',
        onClick: () => this.dialogs.openAddBuddy(this.getSelectedGroupId())
      }, [el('span', { innerHTML: HNAIM.ICONS.addBuddy }), el('span', { textContent: 'Add' })]);

      this.tbNextBtn = el('button', {
        type: 'button',
        className: 'aim-tool-btn',
        title: 'Jump to next comment (selected buddy or next online buddy)',
        onClick: () => this.actionNextComment()
      }, [el('span', { innerHTML: HNAIM.ICONS.nextJump }), el('span', { textContent: 'Next' })]);

      const toolbar = el('div', { className: 'aim-toolbar' }, [
        this.tbImBtn, this.tbInfoBtn, this.tbChatBtn, this.tbAddBtn, this.tbNextBtn
      ]);

      // Status Bar
      this.statusPaneEl = el('div', { className: 'aim-status-pane', textContent: 'Ready' });
      this.soundBtnEl = el('button', {
        type: 'button',
        className: 'aim-sound-btn',
        title: 'Toggle HNM Sound Effects',
        onClick: () => this.toggleSounds()
      });

      const statusBar = el('div', { className: 'aim-statusbar' }, [
        this.statusPaneEl,
        this.soundBtnEl
      ]);

      const resizeGrip = el('div', { className: 'aim-resize-grip', title: 'Drag to resize' });

      const bodyWrap = el('div', { className: 'aim-window-body' }, [
        this.menubarEl,
        this.bannerEl,
        this.awayStripEl,
        tabsWrap,
        toolbar,
        statusBar,
        resizeGrip
      ]);

      this.mainWin.appendChild(titlebar);
      this.mainWin.appendChild(bodyWrap);
      this.rootEl.appendChild(this.mainWin);

      this.attachDrag(this.mainWin, titlebar, (x, y) => {
        this.winState.x = x;
        this.winState.y = y;
        HNAIM.Storage.saveWindowState(this.winState);
      });
      this.attachResize(this.mainWin, resizeGrip);
      this.mainWin.addEventListener('pointerdown', () => this.focusWindow(this.mainWin));
      this.focusWindow(this.mainWin);
    }

    buildTrayButton() {
      this.trayBadgeEl = el('span', { className: 'aim-tray-badge', textContent: '0' });
      this.trayLabelEl = el('span', { textContent: 'HNM' });
      this.trayBtn = el('button', {
        type: 'button',
        className: 'aim-tray-btn',
        title: 'Open HNM Buddy List',
        style: { display: 'none' },
        onClick: () => this.signOn()
      }, [
        el('span', { innerHTML: HNAIM.ICONS.hnmLogo }),
        this.trayLabelEl,
        this.trayBadgeEl
      ]);
      this.rootEl.appendChild(this.trayBtn);
    }

    buildSetupButtons() {
      this.setupActionsEl.innerHTML = '';
      const mkBtn = (label, title, onClick) => el('button', {
        type: 'button',
        className: 'aim-btn aim-btn-sm',
        textContent: label,
        title,
        onClick
      });

      this.setupActionsEl.appendChild(mkBtn('+ Buddy', 'Add a new HN buddy', () => this.dialogs.openAddBuddy(this.getSelectedGroupId())));
      this.setupActionsEl.appendChild(mkBtn('+ Group', 'Add a new buddy group', () => this.dialogs.openGroupDialog('add')));
      this.setupActionsEl.appendChild(mkBtn('Rename', 'Rename selected group or edit buddy note', () => this.actionRenameSelected()));
      this.setupActionsEl.appendChild(mkBtn('Delete', 'Remove selected buddy or group', () => this.actionRemoveSelected()));
      this.setupActionsEl.appendChild(mkBtn('↑ Up', 'Move selected item up', () => this.actionMoveSelected(-1)));
      this.setupActionsEl.appendChild(mkBtn('↓ Down', 'Move selected item down', () => this.actionMoveSelected(1)));
    }

    // Build all three classic AIM menus (My AIM, People, Help) — 100% functional!
    buildMenuBar() {
      this.menubarEl.innerHTML = '';
      const selectedBuddy = this.getSelectedBuddy();
      const selectedOnline = selectedBuddy && this.isBuddyOnline(selectedBuddy.username);
      const hasAnyOnline = this.getOnlineBuddies().length > 0;

      const awaySubItems = [
        {
          label: this.data.away.active ? "I'm Back (Exit Away Mode)" : 'Go Away (Mute Notifications)',
          checked: this.data.away.active,
          onClick: () => this.setAway(!this.data.away.active)
        },
        { sep: true },
        ...this.data.away.presets.map((p) => ({
          label: p.title,
          checked: this.data.away.active && this.data.away.activeId === p.id,
          onClick: () => this.setAway(true, p.id, p.message)
        })),
        { sep: true },
        {
          label: 'New / Edit Away Messages...',
          onClick: () => this.dialogs.openAwayManager()
        }
      ];

      const menus = [
        {
          id: 'myaim',
          label: 'My HNM',
          items: [
            { label: 'Edit Profile / Screen Name...', onClick: () => this.dialogs.openEditProfile() },
            {
              label: 'Edit Options',
              submenu: [
                { label: 'Edit Preferences...', onClick: () => this.dialogs.openPreferences('general') },
                { label: 'Sound Settings...', onClick: () => this.dialogs.openPreferences('sounds') },
                { label: 'Appearance & Theme...', onClick: () => this.dialogs.openPreferences('appearance') },
                { sep: true },
                { label: 'Reset Window Position & Size', onClick: () => this.resetWindowPosition() }
              ]
            },
            {
              label: 'Away Message',
              submenu: awaySubItems
            },
            {
              label: 'Import / Export Buddy List',
              submenu: [
                { label: 'Export Buddy List (.blt / JSON)...', onClick: () => this.dialogs.openImportExport('export') },
                { label: 'Import Buddy List...', onClick: () => this.dialogs.openImportExport('import') }
              ]
            },
            { sep: true },
            { label: 'Scan / Refresh Thread', shortcut: 'R', onClick: () => { this.rescanThread(); this.setStatus('Thread refreshed'); } },
            { sep: true },
            { label: 'Sign Off (Hide Window)', onClick: () => this.signOff() }
          ]
        },
        {
          id: 'people',
          label: 'People',
          items: [
            { label: 'Add Buddy...', onClick: () => this.dialogs.openAddBuddy(this.getSelectedGroupId()) },
            { label: 'Add Group...', onClick: () => this.dialogs.openGroupDialog('add') },
            {
              label: 'Remove Selected',
              disabled: !this.selectedKey,
              onClick: () => this.actionRemoveSelected()
            },
            { sep: true },
            {
              label: 'Jump to Next Comment',
              shortcut: 'Enter',
              disabled: !selectedOnline && !hasAnyOnline,
              onClick: () => this.actionNextComment()
            },
            {
              label: 'Jump to Previous Comment',
              shortcut: 'Shift+Enter',
              disabled: !selectedOnline && !hasAnyOnline,
              onClick: () => this.actionPrevComment()
            },
            {
              label: 'Cycle All Online Buddies',
              disabled: !hasAnyOnline,
              onClick: () => this.cycleNextOnlineBuddyComment()
            },
            { sep: true },
            {
              label: 'View Buddy Comments (IM)...',
              disabled: !selectedBuddy,
              onClick: () => this.actionOpenIM()
            },
            {
              label: 'Open Thread Buddy Chat...',
              onClick: () => this.dialogs.openThreadBuddyChat()
            },
            {
              label: 'Get Buddy Info...',
              disabled: !selectedBuddy,
              onClick: () => this.actionGetInfo()
            },
            { sep: true },
            {
              label: 'Find a Buddy in Thread...',
              onClick: () => this.dialogs.openFindBuddy()
            },
            {
              label: 'Filter Buddy List',
              checked: this.showInlineFilter,
              onClick: () => this.toggleInlineFilter()
            },
            {
              label: 'Highlight Online Buddies on Page',
              checked: Boolean(this.data.prefs.highlightAllOnPage),
              onClick: () => this.updatePrefs({ highlightAllOnPage: !this.data.prefs.highlightAllOnPage })
            },
            {
              label: 'Block / Mute HN Users...',
              onClick: () => this.dialogs.openBlockedUsers()
            }
          ]
        },
        {
          id: 'help',
          label: 'Help',
          items: [
            { label: 'HNM Help & Shortcuts...', onClick: () => this.dialogs.openHelp() },
            { label: 'Suggested HN Buddies...', onClick: () => this.dialogs.openSuggestedBuddies() },
            { label: 'HN Thread Statistics...', onClick: () => this.dialogs.openThreadStats() },
            { sep: true },
            { label: 'About HNM...', onClick: () => this.dialogs.openAbout() }
          ]
        }
      ];

      const buildMenuItems = (list, isSubmenu) => {
        const container = el('div', { className: isSubmenu ? 'aim-submenu' : 'aim-menu-dropdown' });
        for (const item of list) {
          if (item.sep) {
            container.appendChild(el('div', { className: 'aim-menu-sep' }));
            continue;
          }
          const btn = el('div', {
            className: 'aim-menu-item' + (item.disabled ? ' disabled' : ''),
            role: 'menuitem',
            tabindex: item.disabled ? '-1' : '0'
          });
          if (item.checked) {
            btn.appendChild(el('span', { className: 'aim-menu-check', textContent: '✓' }));
          }
          btn.appendChild(el('span', { textContent: item.label }));
          if (item.shortcut) {
            btn.appendChild(el('span', { className: 'aim-menu-shortcut', textContent: item.shortcut }));
          }
          if (item.submenu) {
            btn.appendChild(el('span', { className: 'aim-menu-arrow', textContent: '▶' }));
            const subEl = buildMenuItems(item.submenu, true);
            btn.appendChild(subEl);
            const flipSubmenu = () => {
              const rect = btn.getBoundingClientRect();
              subEl.classList.toggle('flip-left', rect.right + 195 > window.innerWidth);
            };
            btn.addEventListener('mouseenter', flipSubmenu);
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              flipSubmenu();
              btn.classList.toggle('submenu-open');
            });
          } else if (!item.disabled) {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              this.closeMenus();
              if (item.onClick) item.onClick();
            });
          }
          container.appendChild(btn);
        }
        return container;
      };

      for (const m of menus) {
        const wrapper = el('div', { style: { position: 'relative' } });
        const trigger = el('button', {
          type: 'button',
          className: 'aim-menu-trigger' + (this.openMenuId === m.id ? ' open' : ''),
          'data-menu-id': m.id,
          textContent: m.label
        });
        const dropdown = buildMenuItems(m.items, false);
        if (this.openMenuId === m.id) {
          dropdown.classList.add('open');
        }

        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          this.closeContextMenu();
          if (this.openMenuId === m.id) {
            this.closeMenus();
          } else {
            this.openMenuId = m.id;
            this.buildMenuBar();
            // Edge-flip dropdown if near right viewport edge
            const openedDrop = this.menubarEl.querySelector('.aim-menu-dropdown.open');
            if (openedDrop) {
              const r = openedDrop.getBoundingClientRect();
              if (r.right > window.innerWidth - 4) {
                openedDrop.classList.add('align-right');
              }
            }
          }
        });

        trigger.addEventListener('mouseenter', () => {
          if (this.openMenuId && this.openMenuId !== m.id) {
            this.openMenuId = m.id;
            this.buildMenuBar();
            const openedDrop = this.menubarEl.querySelector('.aim-menu-dropdown.open');
            if (openedDrop) {
              const r = openedDrop.getBoundingClientRect();
              if (r.right > window.innerWidth - 4) {
                openedDrop.classList.add('align-right');
              }
            }
          }
        });

        wrapper.appendChild(trigger);
        wrapper.appendChild(dropdown);
        this.menubarEl.appendChild(wrapper);
      }
    }

    closeMenus() {
      if (!this.openMenuId) return;
      this.openMenuId = null;
      this.buildMenuBar();
    }

    closeContextMenu() {
      if (this.contextMenuEl && this.contextMenuEl.parentNode) {
        this.contextMenuEl.parentNode.removeChild(this.contextMenuEl);
      }
      this.contextMenuEl = null;
    }

    openBuddyContextMenu(x, y, buddy, onlineInfo) {
      this.closeMenus();
      this.closeContextMenu();
      const key = HNAIM.Storage.usernameKey(buddy.username);
      this.selectedKey = 'buddy:' + key;
      this.renderBuddyTree();

      const displayName = (onlineInfo && onlineInfo.username) || buddy.username;
      const isOnline = Boolean(onlineInfo && onlineInfo.comments.length > 0);

      const menu = el('div', { className: 'aim-context-menu', role: 'menu' });

      const addItem = (label, onClick, opts) => {
        const disabled = opts && opts.disabled;
        const item = el('div', {
          className: 'aim-menu-item' + (disabled ? ' disabled' : ''),
          role: 'menuitem'
        }, [el('span', { textContent: label })]);
        if (!disabled) {
          item.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closeContextMenu();
            onClick();
          });
        }
        menu.appendChild(item);
      };

      const addSep = () => menu.appendChild(el('div', { className: 'aim-menu-sep' }));

      addItem('Jump to Next Comment', () => this.jumpBuddyComment(displayName, 1), { disabled: !isOnline });
      addItem('Jump to Previous Comment', () => this.jumpBuddyComment(displayName, -1), { disabled: !isOnline });
      addSep();
      addItem('View Comments (IM Window)...', () => this.dialogs.openIMCommentViewer(displayName));
      addItem('Get Buddy Info...', () => this.dialogs.openBuddyInfo(displayName));
      addItem('Open HN Profile', () => window.open(`https://news.ycombinator.com/user?id=${encodeURIComponent(displayName)}`, '_blank', 'noopener'));
      addSep();

      // Move to group submenu
      if (this.data.groups.length > 1) {
        const moveItem = el('div', { className: 'aim-menu-item' }, [
          el('span', { textContent: 'Move to Group' }),
          el('span', { className: 'aim-menu-arrow', textContent: '▶' })
        ]);
        const sub = el('div', { className: 'aim-submenu' });
        for (const g of this.data.groups) {
          const gBtn = el('div', { className: 'aim-menu-item' }, [
            g.id === buddy.groupId ? el('span', { className: 'aim-menu-check', textContent: '✓' }) : null,
            el('span', { textContent: g.name })
          ]);
          gBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            this.closeContextMenu();
            await this.moveBuddyToGroup(buddy.username, g.id);
          });
          sub.appendChild(gBtn);
        }
        moveItem.appendChild(sub);
        moveItem.addEventListener('mouseenter', () => {
          const r = moveItem.getBoundingClientRect();
          sub.classList.toggle('flip-left', r.right + 185 > window.innerWidth);
        });
        menu.appendChild(moveItem);
      }

      addItem('Remove Buddy', () => this.removeBuddy(buddy.username));

      this.rootEl.appendChild(menu);
      this.contextMenuEl = menu;

      // Clamp context menu inside viewport
      const rect = menu.getBoundingClientRect();
      const left = Math.min(x, window.innerWidth - rect.width - 6);
      const top = Math.min(y, window.innerHeight - rect.height - 6);
      menu.style.left = Math.max(4, left) + 'px';
      menu.style.top = Math.max(4, top) + 'px';
    }

    // Scanning & Online/Offline Computation
    rescanThread(isInitial) {
      this.threadMeta = HNAIM.HNDom.getThreadMeta(document, window.location);
      this.scan = this.threadMeta.isThread
        ? HNAIM.HNDom.scanThreadComments(document)
        : { allComments: [], byUser: new Map(), totalComments: 0, uniqueAuthors: 0 };

      // Clamp cursors if comment counts changed
      for (const [k, idx] of this.buddyCursors.entries()) {
        const entry = this.scan.byUser.get(k);
        if (!entry || entry.comments.length === 0) {
          this.buddyCursors.delete(k);
        } else if (idx >= entry.comments.length) {
          this.buddyCursors.set(k, -1);
        }
      }

      this.applyPageDecorations();
      this.renderAll();
      this.notifyBadgeCount();

      if (isInitial && !this.hasPlayedInitialOnlineSound) {
        this.hasPlayedInitialOnlineSound = true;
      }
    }

    applyPageDecorations() {
      const buddyKeys = new Set(this.data.buddies.map((b) => HNAIM.Storage.usernameKey(b.username)));
      HNAIM.HNDom.applyPageBuddyHighlights(this.scan, buddyKeys, Boolean(this.data.prefs.highlightAllOnPage), document);
      HNAIM.HNDom.applyBlockedUsers(this.scan, this.data.blocked, document);
      HNAIM.HNDom.applyInlineAddButtons(
        this.scan,
        buddyKeys,
        Boolean(this.data.prefs.showInlineAddButton),
        async (username, shouldAdd) => {
          if (shouldAdd) await this.addBuddy(username);
          else await this.removeBuddy(username);
        },
        document
      );
    }

    isBuddyOnline(username) {
      const k = HNAIM.Storage.usernameKey(username);
      const entry = this.scan && this.scan.byUser.get(k);
      return Boolean(entry && entry.comments.length > 0);
    }

    getOnlineBuddies() {
      const res = [];
      for (const b of this.data.buddies) {
        const k = HNAIM.Storage.usernameKey(b.username);
        const entry = this.scan && this.scan.byUser.get(k);
        if (entry && entry.comments.length > 0) {
          res.push({
            buddy: b,
            key: k,
            displayName: entry.username,
            comments: entry.comments
          });
        }
      }
      return res;
    }

    getSelectedBuddy() {
      if (!this.selectedKey || !this.selectedKey.startsWith('buddy:')) return null;
      const k = this.selectedKey.slice(6);
      return this.data.buddies.find((b) => HNAIM.Storage.usernameKey(b.username) === k) || null;
    }

    getSelectedGroupId() {
      if (this.selectedKey && this.selectedKey.startsWith('group:')) {
        return this.selectedKey.slice(6);
      }
      const b = this.getSelectedBuddy();
      return (b && b.groupId) || (this.data.groups[0] && this.data.groups[0].id) || 'buddies';
    }

    renderAll() {
      this.applyThemeClasses();
      const sn = this.getScreenName();
      this.titleTextEl.textContent = `${sn}'s Buddy List`;

      const online = this.getOnlineBuddies();
      const total = this.data.buddies.length;
      if (this.threadMeta && this.threadMeta.isThread) {
        this.bannerSubEl.textContent = `${online.length}/${total} Online in Thread`;
      } else {
        this.bannerSubEl.textContent = `Open a thread • ${total} followed`;
      }

      // Away strip
      if (this.data.away.active) {
        this.awayStripEl.style.display = 'flex';
        this.awayStripEl.innerHTML = '';
        this.awayStripEl.appendChild(el('span', { className: 'aim-away-msg', title: this.data.away.message }, [
          el('span', { innerHTML: HNAIM.ICONS.awayNote }),
          el('span', { textContent: 'Away: ' + this.data.away.message })
        ]));
        this.awayStripEl.appendChild(el('button', {
          type: 'button',
          className: 'aim-btn aim-btn-sm',
          textContent: "I'm Back",
          onClick: () => this.setAway(false)
        }));
      } else {
        this.awayStripEl.style.display = 'none';
      }

      // Tabs active state
      const isSetup = this.winState.activeTab === 'setup';
      this.onlineTabBtn.classList.toggle('active', !isSetup);
      this.setupTabBtn.classList.toggle('active', isSetup);
      this.setupActionsEl.style.display = isSetup ? 'grid' : 'none';

      // Sound button
      this.soundBtnEl.innerHTML = this.data.prefs.soundsEnabled ? HNAIM.ICONS.soundOn : HNAIM.ICONS.soundOff;
      this.soundBtnEl.title = this.data.prefs.soundsEnabled ? 'Sounds On (click to mute)' : 'Sounds Muted (click to enable)';

      // Tray badge
      this.trayBadgeEl.textContent = String(online.length);
      this.trayLabelEl.textContent = this.winState.minimized ? 'Buddy List' : 'HNM Sign On';

      this.renderBuddyTree();
      this.updateToolbarAndStatus();
      this.buildMenuBar();
    }

    sortBuddyList(buddies) {
      const mode = this.data.prefs.sortOrder;
      const copy = buddies.slice();
      if (mode === 'alpha') {
        copy.sort((a, b) => a.username.toLowerCase().localeCompare(b.username.toLowerCase()));
      } else if (mode === 'comments') {
        copy.sort((a, b) => {
          const ca = (this.scan && this.scan.byUser.get(HNAIM.Storage.usernameKey(a.username))?.comments.length) || 0;
          const cb = (this.scan && this.scan.byUser.get(HNAIM.Storage.usernameKey(b.username))?.comments.length) || 0;
          return cb - ca || a.username.toLowerCase().localeCompare(b.username.toLowerCase());
        });
      }
      return copy;
    }

    renderBuddyTree() {
      this.treeBoxEl.innerHTML = '';
      const q = this.inlineFilter.trim().toLowerCase();
      const opKey = this.threadMeta && this.threadMeta.op ? HNAIM.Storage.usernameKey(this.threadMeta.op) : '';
      const isSetup = this.winState.activeTab === 'setup';

      if (this.data.buddies.length === 0 && !isSetup) {
        this.treeBoxEl.appendChild(el('div', { className: 'aim-empty-hint' }, [
          el('div', { textContent: 'Your Buddy List is empty.' }),
          el('div', { style: { marginTop: '6px' } }, [
            el('button', {
              type: 'button',
              className: 'aim-btn primary',
              textContent: '+ Add Buddy',
              onClick: () => this.dialogs.openAddBuddy()
            })
          ])
        ]));
        return;
      }

      if (!isSetup && this.threadMeta && !this.threadMeta.isThread) {
        this.treeBoxEl.appendChild(el('div', {
          className: 'aim-thread-hint',
          textContent: 'Open any HN thread to see online buddies.'
        }));
      }

      const offlineBuddies = [];

      for (const grp of this.data.groups) {
        const grpBuddies = this.data.buddies.filter((b) => b.groupId === grp.id && (!q || b.username.toLowerCase().includes(q)));
        const onlineInGrp = [];
        for (const b of grpBuddies) {
          const k = HNAIM.Storage.usernameKey(b.username);
          const entry = this.scan && this.scan.byUser.get(k);
          if (entry && entry.comments.length > 0) {
            onlineInGrp.push({ buddy: b, entry });
          } else {
            offlineBuddies.push(b);
          }
        }

        const displayList = isSetup
          ? grpBuddies.map((b) => ({ buddy: b, entry: this.scan && this.scan.byUser.get(HNAIM.Storage.usernameKey(b.username)) }))
          : this.sortBuddyList(onlineInGrp.map((x) => x.buddy)).map((b) => ({
              buddy: b,
              entry: this.scan && this.scan.byUser.get(HNAIM.Storage.usernameKey(b.username))
            }));

        const grpKey = 'group:' + grp.id;
        const grpRow = el('div', {
          className: 'aim-group-row' + (this.selectedKey === grpKey ? ' selected' : ''),
          'data-group-id': grp.id,
          role: 'treeitem',
          'aria-expanded': String(!grp.collapsed),
          onClick: () => {
            if (isSetup) {
              this.selectedKey = grpKey;
              this.renderBuddyTree();
              this.updateToolbarAndStatus();
              this.buildMenuBar();
            } else {
              grp.collapsed = !grp.collapsed;
              HNAIM.Storage.saveData(this.data);
              this.renderBuddyTree();
            }
          },
          onDblclick: () => {
            if (isSetup) {
              grp.collapsed = !grp.collapsed;
              HNAIM.Storage.saveData(this.data);
              this.renderBuddyTree();
            }
          }
        }, [
          el('span', { className: 'aim-twisty', textContent: grp.collapsed ? '▸' : '▾' }),
          el('span', { textContent: grp.name }),
          el('span', {
            className: 'aim-group-count',
            textContent: isSetup ? `(${grpBuddies.length})` : `(${onlineInGrp.length}/${grpBuddies.length})`
          })
        ]);
        this.treeBoxEl.appendChild(grpRow);

        if (!grp.collapsed) {
          for (const item of displayList) {
            this.treeBoxEl.appendChild(this.createBuddyRow(item.buddy, item.entry, opKey, isSetup));
          }
        }
      }

      // Offline section (classic AIM Online tab)
      if (!isSetup && this.data.prefs.showOfflineGroup) {
        const totalBuddies = this.data.buddies.filter((b) => !q || b.username.toLowerCase().includes(q)).length;
        const offlineRow = el('div', {
          className: 'aim-group-row offline-group',
          'data-offline-group': '1',
          role: 'treeitem',
          'aria-expanded': String(!this.winState.offlineCollapsed),
          onClick: () => {
            this.winState.offlineCollapsed = !this.winState.offlineCollapsed;
            HNAIM.Storage.saveWindowState(this.winState);
            this.renderBuddyTree();
          }
        }, [
          el('span', { className: 'aim-twisty', textContent: this.winState.offlineCollapsed ? '▸' : '▾' }),
          el('span', { textContent: 'Offline' }),
          el('span', { className: 'aim-group-count', textContent: `(${offlineBuddies.length}/${totalBuddies})` })
        ]);
        this.treeBoxEl.appendChild(offlineRow);

        if (!this.winState.offlineCollapsed) {
          const sortedOffline = this.data.prefs.sortOrder === 'alpha'
            ? offlineBuddies.slice().sort((a, b) => a.username.toLowerCase().localeCompare(b.username.toLowerCase()))
            : offlineBuddies;
          for (const b of sortedOffline) {
            this.treeBoxEl.appendChild(this.createBuddyRow(b, null, opKey, false));
          }
        }
      }
    }

    createBuddyRow(buddy, onlineEntry, opKey, isSetup) {
      const k = HNAIM.Storage.usernameKey(buddy.username);
      const isOnline = Boolean(onlineEntry && onlineEntry.comments.length > 0);
      const displayName = (onlineEntry && onlineEntry.username) || buddy.username;
      const selKey = 'buddy:' + k;
      const cursor = this.buddyCursors.has(k) ? this.buddyCursors.get(k) : -1;
      const count = isOnline ? onlineEntry.comments.length : 0;

      const tooltipParts = [displayName];
      if (isOnline) {
        tooltipParts.push(`${count} comment${count === 1 ? '' : 's'} in thread — double-click to jump to next`);
      } else {
        tooltipParts.push('Offline (no comments in this thread)');
      }
      if (buddy.note) tooltipParts.push(`Note: ${buddy.note}`);

      const rightBadges = [];
      if (this.data.prefs.showOpBadge && opKey && k === opKey) {
        rightBadges.push(el('span', { className: 'aim-op-badge', title: 'Thread Submitter (OP)', textContent: 'OP' }));
      }
      if (isOnline && this.data.prefs.showCommentCounts) {
        const countLabel = cursor >= 0 ? `(${cursor + 1}/${count})` : `(${count})`;
        rightBadges.push(el('span', { className: 'aim-count-pill', textContent: countLabel }));
      }

      const row = el('div', {
        className: 'aim-buddy-row ' + (isOnline ? 'online' : 'offline') + (this.selectedKey === selKey ? ' selected' : ''),
        'data-buddy': k,
        'data-online': isOnline ? '1' : '0',
        role: 'treeitem',
        title: tooltipParts.join(' • '),
        onClick: () => {
          this.selectedKey = selKey;
          this.renderBuddyTree();
          this.updateToolbarAndStatus();
          this.buildMenuBar();
        },
        onDblclick: () => {
          if (isSetup) {
            this.dialogs.openBuddyInfo(displayName);
          } else {
            this.jumpBuddyComment(displayName, 1);
          }
        },
        onContextmenu: (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openBuddyContextMenu(e.clientX, e.clientY, buddy, onlineEntry);
        }
      }, [
        el('span', { className: 'aim-buddy-left' }, [
          el('span', {
            className: 'aim-buddy-icon',
            innerHTML: isOnline ? HNAIM.ICONS.doorOnline : HNAIM.ICONS.doorOffline
          }),
          el('span', { className: 'aim-buddy-name', textContent: displayName })
        ]),
        el('span', { className: 'aim-buddy-right' }, rightBadges)
      ]);

      return row;
    }

    updateToolbarAndStatus() {
      const selectedBuddy = this.getSelectedBuddy();
      const online = this.getOnlineBuddies();
      this.tbImBtn.disabled = !selectedBuddy;
      this.tbInfoBtn.disabled = !selectedBuddy;
      this.tbNextBtn.disabled = online.length === 0;

      if (this.statusMessage) {
        this.statusPaneEl.textContent = this.statusMessage;
      } else if (this.threadMeta && this.threadMeta.isThread) {
        const idTag = this.threadMeta.id ? ` • #${this.threadMeta.id}` : '';
        this.statusPaneEl.textContent = `Online: ${online.length}/${this.data.buddies.length}${idTag}`;
      } else {
        this.statusPaneEl.textContent = `${this.data.buddies.length} buddies • Open a thread`;
      }
    }

    setStatus(msg) {
      this.statusMessage = msg || '';
      this.updateToolbarAndStatus();
    }

    // Core Jump Navigation: double-clicking an online buddy jumps to their next comment!
    jumpBuddyComment(username, delta) {
      const k = HNAIM.Storage.usernameKey(username);
      const entry = this.scan && this.scan.byUser.get(k);
      if (!entry || entry.comments.length === 0) {
        HNAIM.Sounds.play('offline', this.data.prefs, this.data.away.active);
        this.setStatus(`${username} is offline in this thread`);
        return false;
      }

      const total = entry.comments.length;
      const cur = this.buddyCursors.has(k) ? this.buddyCursors.get(k) : -1;
      let nextIdx;
      if (delta < 0) {
        nextIdx = cur <= 0 ? total - 1 : cur - 1;
      } else {
        nextIdx = (cur + 1) % total;
      }

      return this.jumpToCommentIndex(entry.username, nextIdx);
    }

    jumpToCommentIndex(username, index) {
      const k = HNAIM.Storage.usernameKey(username);
      const entry = this.scan && this.scan.byUser.get(k);
      if (!entry || !entry.comments[index]) return false;

      this.buddyCursors.set(k, index);
      this.selectedKey = 'buddy:' + k;

      const comment = entry.comments[index];
      HNAIM.HNDom.highlightAndScrollToComment(
        comment,
        index,
        entry.comments.length,
        this.data.prefs,
        {
          onNext: (u) => this.jumpBuddyComment(u, 1),
          onPrev: (u) => this.jumpBuddyComment(u, -1)
        },
        document
      );

      HNAIM.Sounds.play('imReceive', this.data.prefs, this.data.away.active);
      const age = comment.ageText ? ` (${comment.ageText})` : '';
      this.setStatus(`${entry.username}: ${index + 1}/${entry.comments.length}${age}`);
      this.renderBuddyTree();
      this.buildMenuBar();
      return true;
    }

    cycleNextOnlineBuddyComment(delta) {
      const online = this.getOnlineBuddies();
      if (online.length === 0) {
        this.setStatus('No online buddies in this thread');
        return false;
      }
      const flat = [];
      for (const b of online) {
        b.comments.forEach((c, idx) => {
          flat.push({ username: b.displayName, idx, domOrder: c.domOrder });
        });
      }
      flat.sort((a, b) => a.domOrder - b.domOrder);
      const step = delta && delta < 0 ? -1 : 1;
      if (step < 0) {
        this.globalCycleIndex = this.globalCycleIndex <= 0 ? flat.length - 1 : this.globalCycleIndex - 1;
      } else {
        this.globalCycleIndex = (this.globalCycleIndex + 1) % flat.length;
      }
      const target = flat[this.globalCycleIndex];
      return this.jumpToCommentIndex(target.username, target.idx);
    }

    // Actions invoked from menus, toolbar, List Setup, and keyboard
    actionNextComment() {
      const sel = this.getSelectedBuddy();
      if (sel && this.isBuddyOnline(sel.username)) {
        this.jumpBuddyComment(sel.username, 1);
      } else {
        this.cycleNextOnlineBuddyComment(1);
      }
    }

    actionPrevComment() {
      const sel = this.getSelectedBuddy();
      if (sel && this.isBuddyOnline(sel.username)) {
        this.jumpBuddyComment(sel.username, -1);
      } else {
        this.cycleNextOnlineBuddyComment(-1);
      }
    }

    actionOpenIM() {
      const sel = this.getSelectedBuddy();
      if (!sel) {
        const first = this.getOnlineBuddies()[0];
        if (first) this.dialogs.openIMCommentViewer(first.displayName);
        return;
      }
      this.dialogs.openIMCommentViewer(sel.username);
    }

    actionGetInfo() {
      const sel = this.getSelectedBuddy();
      if (!sel) return;
      this.dialogs.openBuddyInfo(sel.username);
    }

    actionRenameSelected() {
      if (!this.selectedKey) return;
      if (this.selectedKey.startsWith('group:')) {
        const gId = this.selectedKey.slice(6);
        const grp = this.data.groups.find((g) => g.id === gId);
        if (grp) this.dialogs.openGroupDialog('rename', grp);
      } else if (this.selectedKey.startsWith('buddy:')) {
        const b = this.getSelectedBuddy();
        if (b) this.dialogs.openBuddyInfo(b.username);
      }
    }

    actionRemoveSelected() {
      if (!this.selectedKey) return;
      if (this.selectedKey.startsWith('buddy:')) {
        const b = this.getSelectedBuddy();
        if (b) this.removeBuddy(b.username);
      } else if (this.selectedKey.startsWith('group:')) {
        const gId = this.selectedKey.slice(6);
        const grp = this.data.groups.find((g) => g.id === gId);
        if (!grp) return;
        if (this.data.groups.length <= 1) {
          this.setStatus('Cannot delete the only buddy group');
          return;
        }
        this.dialogs.openConfirmDialog(
          'Delete Buddy Group',
          `Delete group "${grp.name}"? Its buddies will be moved to "${this.data.groups[0].id === grp.id ? this.data.groups[1].name : this.data.groups[0].name}".`,
          async () => {
            await this.removeGroup(grp.id, false);
          },
          'Delete Group'
        );
      }
    }

    async actionMoveSelected(delta) {
      if (!this.selectedKey) return;
      if (this.selectedKey.startsWith('buddy:')) {
        const b = this.getSelectedBuddy();
        if (!b) return;
        const res = HNAIM.Storage.reorderBuddy(this.data, b.username, delta);
        if (res.moved) {
          this.data = res.data;
          await HNAIM.Storage.saveData(this.data);
          this.renderAll();
        }
      } else if (this.selectedKey.startsWith('group:')) {
        const gId = this.selectedKey.slice(6);
        const res = HNAIM.Storage.reorderGroup(this.data, gId, delta);
        if (res.moved) {
          this.data = res.data;
          await HNAIM.Storage.saveData(this.data);
          this.renderAll();
        }
      }
    }

    setActiveTab(tab) {
      this.winState.activeTab = tab === 'setup' ? 'setup' : 'online';
      HNAIM.Storage.saveWindowState(this.winState);
      this.renderAll();
    }

    toggleInlineFilter() {
      this.showInlineFilter = !this.showInlineFilter;
      this.filterBarEl.style.display = this.showInlineFilter ? 'flex' : 'none';
      if (this.showInlineFilter) {
        this.filterInputEl.focus();
      } else {
        this.inlineFilter = '';
        this.filterInputEl.value = '';
        this.renderBuddyTree();
      }
      this.buildMenuBar();
    }

    // State Mutators (persisted to chrome.storage)
    async addBuddy(rawUsername, groupId, note) {
      const res = HNAIM.Storage.addBuddy(this.data, rawUsername, groupId, note);
      if (!res.added) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      const isOnline = this.isBuddyOnline(res.buddy.username);
      HNAIM.Sounds.play(isOnline ? 'doorOpen' : 'imSend', this.data.prefs, this.data.away.active);
      this.selectedKey = 'buddy:' + HNAIM.Storage.usernameKey(res.buddy.username);
      this.applyPageDecorations();
      this.setStatus(`Added ${res.buddy.username}${isOnline ? ' (Online!)' : ' (Offline)'}`);
      this.renderAll();
      this.notifyBadgeCount();
      return res;
    }

    async removeBuddy(username) {
      const res = HNAIM.Storage.removeBuddy(this.data, username);
      if (!res.removed) return res;
      this.data = res.data;
      const k = HNAIM.Storage.usernameKey(username);
      this.buddyCursors.delete(k);
      if (this.selectedKey === 'buddy:' + k) this.selectedKey = null;
      await HNAIM.Storage.saveData(this.data);
      HNAIM.Sounds.play('doorSlam', this.data.prefs, this.data.away.active);
      this.applyPageDecorations();
      this.setStatus(`Removed ${username}`);
      this.renderAll();
      this.notifyBadgeCount();
      return res;
    }

    async moveBuddyToGroup(username, targetGroupId) {
      const res = HNAIM.Storage.moveBuddyToGroup(this.data, username, targetGroupId);
      if (!res.moved) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      this.setStatus(`Moved ${username}`);
      this.renderAll();
      return res;
    }

    async updateBuddyNote(username, note) {
      const res = HNAIM.Storage.setBuddyNote(this.data, username, note);
      if (!res.updated) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      this.setStatus(`Saved note for ${username}`);
      this.renderAll();
      return res;
    }

    async addGroup(name) {
      const res = HNAIM.Storage.addGroup(this.data, name);
      if (!res.added) return res;
      this.data = res.data;
      this.selectedKey = 'group:' + res.group.id;
      await HNAIM.Storage.saveData(this.data);
      this.setStatus(`Created group "${res.group.name}"`);
      this.renderAll();
      return res;
    }

    async renameGroup(groupId, name) {
      const res = HNAIM.Storage.renameGroup(this.data, groupId, name);
      if (!res.renamed) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      this.setStatus(`Renamed group to "${res.group.name}"`);
      this.renderAll();
      return res;
    }

    async removeGroup(groupId, deleteBuddies) {
      const res = HNAIM.Storage.removeGroup(this.data, groupId, deleteBuddies);
      if (!res.removed) return res;
      this.data = res.data;
      this.selectedKey = null;
      await HNAIM.Storage.saveData(this.data);
      this.setStatus('Deleted group');
      this.renderAll();
      return res;
    }

    async updatePrefs(patch) {
      this.data.prefs = Object.assign({}, this.data.prefs, patch);
      await HNAIM.Storage.saveData(this.data);
      this.applyPageDecorations();
      this.updateVisibility();
      this.setStatus('Preferences saved');
      this.renderAll();
    }

    async toggleSounds() {
      const next = !this.data.prefs.soundsEnabled;
      this.data.prefs.soundsEnabled = next;
      await HNAIM.Storage.saveData(this.data);
      if (next) HNAIM.Sounds.play('imSend', this.data.prefs, false);
      this.setStatus(next ? 'HNM sounds enabled' : 'HNM sounds muted');
      this.renderAll();
    }

    async setAway(active, presetId, message, updatedPresets) {
      this.closeMenus();
      this.data.away.active = Boolean(active);
      if (presetId) this.data.away.activeId = presetId;
      if (typeof message === 'string') this.data.away.message = message;
      if (Array.isArray(updatedPresets) && updatedPresets.length > 0) {
        this.data.away.presets = updatedPresets;
      }
      await HNAIM.Storage.saveData(this.data);
      this.setStatus(active ? 'Away mode active (sounds muted)' : 'Welcome back!');
      this.renderAll();
    }

    async importBuddies(parsed, replaceAll) {
      const { data, addedCount } = HNAIM.Storage.mergeImportedData(this.data, parsed, replaceAll);
      this.data = data;
      await HNAIM.Storage.saveData(this.data);
      this.applyPageDecorations();
      this.setStatus(`Imported ${addedCount} buddies`);
      this.renderAll();
      this.notifyBadgeCount();
      return addedCount;
    }

    async blockUser(rawUsername) {
      const res = HNAIM.Storage.addBlockedUser(this.data, rawUsername);
      if (!res.added) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      this.applyPageDecorations();
      this.setStatus(`Blocked ${res.username}`);
      return res;
    }

    async unblockUser(username) {
      const res = HNAIM.Storage.removeBlockedUser(this.data, username);
      if (!res.removed) return res;
      this.data = res.data;
      await HNAIM.Storage.saveData(this.data);
      this.applyPageDecorations();
      this.setStatus(`Unblocked ${username}`);
      return res;
    }

    // Window Visibility (Sign Off / Minimize / Sign On)
    updateVisibility() {
      const onlyThreadsHidden = this.data.prefs.onlyOnThreads && this.threadMeta && !this.threadMeta.isThread;
      const showMain = !this.winState.hidden && !this.winState.minimized && !onlyThreadsHidden;
      this.mainWin.style.display = showMain ? 'flex' : 'none';
      this.trayBtn.style.display = showMain ? 'none' : 'inline-flex';
    }

    setMinimized(minimized) {
      this.winState.minimized = Boolean(minimized);
      if (!minimized) this.winState.hidden = false;
      HNAIM.Storage.saveWindowState(this.winState);
      this.closeMenus();
      this.closeContextMenu();
      this.updateVisibility();
      this.renderAll();
    }

    signOff() {
      HNAIM.Sounds.play('doorSlam', this.data.prefs, this.data.away.active);
      this.winState.hidden = true;
      this.winState.minimized = false;
      HNAIM.Storage.saveWindowState(this.winState);
      this.closeMenus();
      this.closeContextMenu();
      this.dialogs.closeAll();
      this.updateVisibility();
      this.renderAll();
    }

    signOn() {
      this.winState.hidden = false;
      this.winState.minimized = false;
      HNAIM.Storage.saveWindowState(this.winState);
      HNAIM.Sounds.play('doorOpen', this.data.prefs, this.data.away.active);
      this.updateVisibility();
      this.applyWindowGeometry();
      this.focusWindow(this.mainWin);
      this.renderAll();
    }

    toggleWindowVisibility() {
      if (this.winState.hidden || this.winState.minimized) {
        this.signOn();
      } else {
        this.signOff();
      }
    }

    notifyBadgeCount() {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          const onlineCount = this.getOnlineBuddies().length;
          chrome.runtime.sendMessage({
            type: 'HNAIM_BADGE_UPDATE',
            onlineCount,
            isThread: Boolean(this.threadMeta && this.threadMeta.isThread)
          }).catch(() => {});
        } catch (_e) {
          // ignore
        }
      }
    }

    handleTreeKeydown(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) this.actionPrevComment();
        else this.actionNextComment();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.winState.activeTab === 'setup') {
          e.preventDefault();
          this.actionRemoveSelected();
        }
      }
    }

    bindGlobalEvents() {
      // Close open menus / context menu on outside click
      document.addEventListener('pointerdown', (e) => {
        const path = e.composedPath ? e.composedPath() : [];
        const inMenu = path.some((n) => n && n.classList && (n.classList.contains('aim-menubar') || n.classList.contains('aim-context-menu')));
        if (!inMenu) {
          this.closeMenus();
          this.closeContextMenu();
        }
      });

      // Global shortcuts (Esc, Alt+A, Alt+N, Alt+P)
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.openMenuId) {
            this.closeMenus();
            return;
          }
          if (this.contextMenuEl) {
            this.closeContextMenu();
            return;
          }
          this.dialogs.closeTopmost();
          return;
        }
        const actualTarget = (e.composedPath && e.composedPath()[0]) || e.target;
        const tag = actualTarget && actualTarget.tagName ? actualTarget.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (actualTarget && actualTarget.isContentEditable)) return;

        if (e.altKey && !e.ctrlKey && !e.metaKey) {
          const k = e.key.toLowerCase();
          if (k === 'm' || k === 'a') {
            e.preventDefault();
            this.toggleWindowVisibility();
          } else if (k === 'n') {
            e.preventDefault();
            this.actionNextComment();
          } else if (k === 'p') {
            e.preventDefault();
            this.actionPrevComment();
          }
        }
      });

      // Keep window safely within viewport on resize
      window.addEventListener('resize', () => {
        this.applyWindowGeometry();
      });
    }

    applyExternalDataUpdate(newData) {
      this.data = HNAIM.Storage.sanitizeData(newData);
      this.applyPageDecorations();
      this.updateVisibility();
      this.renderAll();
      this.notifyBadgeCount();
    }
  }

  HNAIM.BuddyListApp = BuddyListApp;
})(globalThis);
