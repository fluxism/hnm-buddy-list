(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  const CHAT_COLORS = ['#cc0000', '#0033cc', '#007a33', '#7a1fa2', '#b85c00', '#00708a', '#99004d'];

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

  class DialogManager {
    constructor(app) {
      this.app = app;
      this.dialogs = new Map(); // id -> { winEl, close }
    }

    close(id) {
      const entry = this.dialogs.get(id);
      if (!entry) return;
      if (entry.winEl && entry.winEl.parentNode) {
        entry.winEl.parentNode.removeChild(entry.winEl);
      }
      this.dialogs.delete(id);
    }

    closeTopmost() {
      let bestId = null;
      let bestZ = -1;
      for (const [id, entry] of this.dialogs.entries()) {
        const z = parseInt(entry.winEl.style.zIndex || '0', 10);
        if (z >= bestZ) {
          bestZ = z;
          bestId = id;
        }
      }
      if (bestId) {
        this.close(bestId);
        return true;
      }
      return false;
    }

    closeAll() {
      for (const id of Array.from(this.dialogs.keys())) {
        this.close(id);
      }
    }

    createWindow(id, opts) {
      // Reuse / focus if already open
      if (this.dialogs.has(id) && !opts.replace) {
        const existing = this.dialogs.get(id);
        this.app.focusWindow(existing.winEl);
        return existing;
      }
      if (this.dialogs.has(id)) {
        this.close(id);
      }

      const width = opts.width || 360;
      const height = opts.height || null;
      const maxH = Math.min(window.innerHeight - 40, opts.maxHeight || 560);
      const offsetCount = this.dialogs.size;
      const left = Math.max(12, Math.min(window.innerWidth - width - 16, Math.round((window.innerWidth - width) / 2) + offsetCount * 18));
      const top = Math.max(18, Math.min(window.innerHeight - 240, 68 + offsetCount * 22));

      const winEl = el('div', {
        className: 'aim-window aim-dialog',
        'data-dialog-id': id,
        role: 'dialog',
        'aria-label': opts.title || 'HNM',
        style: {
          left: left + 'px',
          top: top + 'px',
          width: width + 'px',
          height: height ? height + 'px' : 'auto',
          maxHeight: maxH + 'px'
        }
      });

      const closeFn = () => this.close(id);

      const titlebar = el('div', { className: 'aim-titlebar' }, [
        el('div', { className: 'aim-titlebar-left' }, [
          el('span', { className: 'aim-titlebar-icon', innerHTML: opts.icon || HNAIM.ICONS.hnmLogo }),
          el('span', { className: 'aim-titlebar-text', textContent: opts.title || 'HNM' })
        ]),
        el('div', { className: 'aim-win-controls' }, [
          el('button', {
            type: 'button',
            className: 'aim-win-btn',
            title: 'Close',
            textContent: '×',
            onClick: (e) => {
              e.stopPropagation();
              closeFn();
            }
          })
        ])
      ]);

      const bodyWrap = el('div', { className: 'aim-window-body' });
      winEl.appendChild(titlebar);
      winEl.appendChild(bodyWrap);

      this.app.attachDrag(winEl, titlebar);
      winEl.addEventListener('pointerdown', () => this.app.focusWindow(winEl));

      this.app.rootEl.appendChild(winEl);
      this.app.focusWindow(winEl);

      const handle = { winEl, bodyWrap, close: closeFn };
      this.dialogs.set(id, handle);
      return handle;
    }

    // 1. Classic AIM IM-style Comment Viewer for a single buddy in the open thread
    openIMCommentViewer(username) {
      const key = HNAIM.Storage.usernameKey(username);
      const userData = this.app.scan && this.app.scan.byUser.get(key);
      const displayName = (userData && userData.username) || username;
      const comments = (userData && userData.comments) || [];

      const dlg = this.createWindow('im_' + key, {
        title: `${displayName} — Instant Message (Thread Comments)`,
        icon: HNAIM.ICONS.imBubble,
        width: 430,
        height: 410,
        replace: true
      });

      const header = el('div', { className: 'aim-im-header' }, [
        el('span', {
          textContent: comments.length > 0
            ? `${displayName} has ${comments.length} comment${comments.length === 1 ? '' : 's'} in this thread`
            : `${displayName} has no comments in this thread`
        }),
        el('span', {}, [
          el('button', {
            type: 'button',
            className: 'aim-btn aim-btn-sm',
            textContent: 'Info',
            onClick: () => this.openBuddyInfo(displayName)
          })
        ])
      ]);

      const log = el('div', { className: 'aim-im-log' });

      if (comments.length === 0) {
        log.appendChild(el('div', {
          className: 'aim-empty-hint',
          textContent: `${displayName} is currently offline in this thread (0 comments found). Open an HN thread where they have commented, or click "HN Comments" below to view their recent Hacker News history.`
        }));
      } else {
        comments.forEach((c, idx) => {
          const bodyDiv = el('div', { className: 'aim-im-body' });
          if (c.commEl) {
            bodyDiv.appendChild(HNAIM.HNDom.sanitizeCommentNode(c.commEl, document));
          } else {
            bodyDiv.textContent = c.snippet || '(empty comment)';
          }

          const actions = el('div', { className: 'aim-im-msg-actions' }, [
            el('button', {
              type: 'button',
              className: 'aim-link-btn',
              textContent: `Jump to Comment #${idx + 1}`,
              onClick: () => this.app.jumpToCommentIndex(displayName, idx)
            }),
            c.permalink ? el('a', {
              href: c.permalink,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { color: 'var(--aim-link)' },
              textContent: 'Permalink'
            }) : null,
            c.replyHref ? el('a', {
              href: c.replyHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { color: 'var(--aim-link)' },
              textContent: 'Reply on HN'
            }) : null
          ]);

          const msgEl = el('div', { className: 'aim-im-msg' }, [
            el('div', { className: 'aim-im-meta' }, [
              el('span', { className: 'aim-im-sender', textContent: `${displayName} (${idx + 1}/${comments.length}):` }),
              el('span', { className: 'aim-im-time', textContent: c.ageText || '' })
            ]),
            bodyDiv,
            actions
          ]);
          log.appendChild(msgEl);
        });
      }

      const footer = el('div', { className: 'aim-dialog-footer' }, [
        comments.length > 0 ? el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Jump Next',
          onClick: () => this.app.jumpBuddyComment(displayName, 1)
        }) : null,
        el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: 'HN Comments',
          onClick: () => window.open(`https://news.ycombinator.com/threads?id=${encodeURIComponent(displayName)}`, '_blank', 'noopener')
        }),
        el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: 'Close',
          onClick: dlg.close
        })
      ]);

      dlg.bodyWrap.appendChild(header);
      dlg.bodyWrap.appendChild(log);
      dlg.bodyWrap.appendChild(footer);
    }

    // 2. HNM Thread Chat — streams all online followed buddies' comments from the open HN thread
    openThreadBuddyChat() {
      const dlg = this.createWindow('thread_chat', {
        title: 'HNM Thread Chat — Online Buddies',
        icon: HNAIM.ICONS.chatRoom,
        width: 540,
        height: 465,
        replace: true
      });

      let selectedFilter = '__all__';
      let sortMode = 'thread'; // 'thread' | 'chrono'

      const onlineBuddies = this.app.getOnlineBuddies();
      const colorMap = new Map();
      onlineBuddies.forEach((b, i) => {
        colorMap.set(b.key, CHAT_COLORS[i % CHAT_COLORS.length]);
      });

      const sortSelect = el('select', { className: 'aim-select', style: { width: 'auto' } }, [
        el('option', { value: 'thread', textContent: 'Thread order' }),
        el('option', { value: 'chrono', textContent: 'Chronological (oldest first)' })
      ]);

      const header = el('div', { className: 'aim-im-header' }, [
        el('span', { textContent: `${onlineBuddies.length} online budd${onlineBuddies.length === 1 ? 'y' : 'ies'} in this HN thread` }),
        sortSelect
      ]);

      const log = el('div', { className: 'aim-im-log' });
      const roster = el('div', { className: 'aim-chat-roster' });

      const renderChat = () => {
        log.innerHTML = '';
        roster.innerHTML = '';

        const allItem = el('div', {
          className: 'aim-chat-roster-item' + (selectedFilter === '__all__' ? ' active' : ''),
          onClick: () => {
            selectedFilter = '__all__';
            renderChat();
          }
        }, [
          el('span', { textContent: 'All Buddies' }),
          el('span', { textContent: String(onlineBuddies.reduce((s, b) => s + b.comments.length, 0)) })
        ]);
        roster.appendChild(allItem);

        for (const b of onlineBuddies) {
          roster.appendChild(el('div', {
            className: 'aim-chat-roster-item' + (selectedFilter === b.key ? ' active' : ''),
            onClick: () => {
              selectedFilter = b.key;
              renderChat();
            }
          }, [
            el('span', {
              textContent: b.displayName,
              style: selectedFilter === b.key ? {} : { color: colorMap.get(b.key), fontWeight: 'bold' }
            }),
            el('span', { textContent: String(b.comments.length) })
          ]));
        }

        let msgs = [];
        for (const b of onlineBuddies) {
          if (selectedFilter !== '__all__' && selectedFilter !== b.key) continue;
          b.comments.forEach((c, idx) => {
            msgs.push({ buddy: b, comment: c, buddyIdx: idx });
          });
        }

        if (sortMode === 'chrono') {
          msgs.sort((a, b) => (a.comment.epochSec || a.comment.domOrder) - (b.comment.epochSec || b.comment.domOrder));
        } else {
          msgs.sort((a, b) => a.comment.domOrder - b.comment.domOrder);
        }

        if (msgs.length === 0) {
          log.appendChild(el('div', {
            className: 'aim-empty-hint',
            textContent: 'No followed buddies have commented in this thread yet. Use People -> Add Buddy... to follow commenters on this thread!'
          }));
          return;
        }

        for (const item of msgs) {
          const bodyDiv = el('div', { className: 'aim-im-body' });
          if (item.comment.commEl) {
            bodyDiv.appendChild(HNAIM.HNDom.sanitizeCommentNode(item.comment.commEl, document));
          } else {
            bodyDiv.textContent = item.comment.snippet || '';
          }
          log.appendChild(el('div', { className: 'aim-im-msg' }, [
            el('div', { className: 'aim-im-meta' }, [
              el('span', {
                className: 'aim-im-sender',
                style: { color: colorMap.get(item.buddy.key) },
                textContent: `${item.buddy.displayName}:`
              }),
              el('span', { className: 'aim-im-time', textContent: item.comment.ageText || '' })
            ]),
            bodyDiv,
            el('div', { className: 'aim-im-msg-actions' }, [
              el('button', {
                type: 'button',
                className: 'aim-link-btn',
                textContent: `Jump to comment (${item.buddyIdx + 1}/${item.buddy.comments.length})`,
                onClick: () => this.app.jumpToCommentIndex(item.buddy.displayName, item.buddyIdx)
              }),
              item.comment.replyHref ? el('a', {
                href: item.comment.replyHref,
                target: '_blank',
                rel: 'noopener noreferrer',
                style: { color: 'var(--aim-link)' },
                textContent: 'Reply on HN'
              }) : null
            ])
          ]));
        }
      };

      sortSelect.addEventListener('change', () => {
        sortMode = sortSelect.value;
        renderChat();
      });

      const split = el('div', { className: 'aim-chat-split' }, [log, roster]);

      // Thread comment draft bar (prefills HN's real comment box on the page)
      const composerInp = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'Draft a top-level comment into HN’s comment box...'
      });
      const composerNote = el('div', {
        className: 'aim-chat-note',
        textContent: 'Live feed of followed buddies’ comments in this thread. Use "Reply on HN" or draft below to post on HN.'
      });

      const sendToHNForm = () => {
        const text = composerInp.value.trim();
        const hnTextarea = document.querySelector('form[action="comment"] textarea[name="text"], table.fatitem textarea[name="text"]');
        if (!hnTextarea) {
          composerNote.textContent = 'Sign in on Hacker News on an open thread to draft into HN’s comment box, or click "Reply on HN" on a message.';
          return;
        }
        if (text) {
          hnTextarea.value = hnTextarea.value ? `${hnTextarea.value}\n${text}` : text;
          composerInp.value = '';
        }
        if (typeof hnTextarea.scrollIntoView === 'function') {
          hnTextarea.scrollIntoView({ behavior: this.app.data.prefs.smoothScroll ? 'smooth' : 'auto', block: 'center' });
        }
        hnTextarea.focus();
        HNAIM.Sounds.play('imSend', this.app.data.prefs, this.app.data.away.active);
        composerNote.textContent = 'Draft inserted into HN’s comment box — review & click "add comment" on HN to post.';
      };

      composerInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          sendToHNForm();
        }
      });

      const composerBar = el('div', { className: 'aim-chat-composer' }, [
        composerInp,
        el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Draft on HN',
          onClick: sendToHNForm
        })
      ]);

      const footer = el('div', { className: 'aim-dialog-footer' }, [
        el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: 'Refresh',
          onClick: () => {
            this.app.rescanThread();
            this.openThreadBuddyChat();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]);

      dlg.bodyWrap.appendChild(header);
      dlg.bodyWrap.appendChild(split);
      dlg.bodyWrap.appendChild(composerBar);
      dlg.bodyWrap.appendChild(composerNote);
      dlg.bodyWrap.appendChild(footer);
      renderChat();
    }

    // 3. Classic AIM Buddy Info Dialog (with live same-origin HN profile lookup + editable note)
    openBuddyInfo(username) {
      const key = HNAIM.Storage.usernameKey(username);
      const buddyObj = this.app.data.buddies.find((b) => HNAIM.Storage.usernameKey(b.username) === key);
      const userData = this.app.scan && this.app.scan.byUser.get(key);
      const displayName = (userData && userData.username) || (buddyObj && buddyObj.username) || username;
      const commentCount = userData ? userData.comments.length : 0;

      const dlg = this.createWindow('info_' + key, {
        title: `Buddy Info — ${displayName}`,
        icon: HNAIM.ICONS.buddyInfo,
        width: 350,
        replace: true
      });

      const statusVal = el('div', {
        textContent: commentCount > 0 ? `Online (${commentCount} comment${commentCount === 1 ? '' : 's'} in thread)` : 'Offline (no comments in this thread)'
      });
      const karmaVal = el('div', { textContent: 'Loading from HN...' });
      const createdVal = el('div', { textContent: 'Loading...' });
      const bioBox = el('div', { className: 'aim-info-bio', textContent: 'Fetching Hacker News profile...' });

      const noteInput = el('input', {
        type: 'text',
        className: 'aim-input',
        value: buddyObj ? buddyObj.note || '' : '',
        placeholder: 'Personal note for this buddy (e.g. Postgres expert)'
      });

      const content = el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-info-grid' }, [
          el('div', { className: 'aim-info-k', textContent: 'Screen Name:' }),
          el('div', { style: { fontWeight: 'bold' }, textContent: displayName }),
          el('div', { className: 'aim-info-k', textContent: 'Thread Status:' }),
          statusVal,
          el('div', { className: 'aim-info-k', textContent: 'HN Karma:' }),
          karmaVal,
          el('div', { className: 'aim-info-k', textContent: 'Member Since:' }),
          createdVal
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Hacker News About:' }),
          bioBox
        ]),
        buddyObj ? el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Your HNM Buddy Note:' }),
          noteInput
        ]) : null
      ]);

      const footer = el('div', { className: 'aim-dialog-footer' }, [
        commentCount > 0 ? el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: 'View Comments',
          onClick: () => this.openIMCommentViewer(displayName)
        }) : null,
        el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: 'HN Profile',
          onClick: () => window.open(`https://news.ycombinator.com/user?id=${encodeURIComponent(displayName)}`, '_blank', 'noopener')
        }),
        buddyObj ? el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Save Note',
          onClick: async () => {
            await this.app.updateBuddyNote(displayName, noteInput.value);
            dlg.close();
          }
        }) : el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: '+ Add Buddy',
          onClick: async () => {
            await this.app.addBuddy(displayName);
            dlg.close();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]);

      dlg.bodyWrap.appendChild(content);
      dlg.bodyWrap.appendChild(footer);

      HNAIM.HNDom.fetchHNUserProfile(displayName).then((res) => {
        if (res.ok) {
          karmaVal.textContent = res.karma;
          createdVal.textContent = res.created;
          bioBox.textContent = res.about;
        } else {
          karmaVal.textContent = 'Unavailable';
          createdVal.textContent = 'Unavailable';
          bioBox.textContent = res.error || 'Could not load profile.';
        }
      });
    }

    // 4. Add Buddy Dialog (manual input + live Thread Commenters picker!)
    openAddBuddy(defaultGroupId) {
      const dlg = this.createWindow('add_buddy', {
        title: 'Add a Buddy',
        icon: HNAIM.ICONS.addBuddy,
        width: 360,
        replace: true
      });

      const userInput = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'e.g. pg, tptacek, or HN profile URL'
      });

      const groupSelect = el('select', { className: 'aim-select' });
      for (const g of this.app.data.groups) {
        groupSelect.appendChild(el('option', {
          value: g.id,
          textContent: g.name,
          selected: g.id === (defaultGroupId || this.app.data.groups[0].id)
        }));
      }

      const noteInput = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'Optional note (e.g. Security researcher)'
      });

      const errEl = el('div', { className: 'aim-dialog-error' });

      // Live picker of commenters in the currently open HN thread
      const filterInput = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'Filter commenters in this thread...',
        style: { marginBottom: '4px' }
      });
      const commentersBox = el('div', { className: 'aim-listbox' });

      const renderCommenters = () => {
        commentersBox.innerHTML = '';
        const q = filterInput.value.trim().toLowerCase();
        const buddyKeys = new Set(this.app.data.buddies.map((b) => HNAIM.Storage.usernameKey(b.username)));
        const entries = this.app.scan ? Array.from(this.app.scan.byUser.values()) : [];
        entries.sort((a, b) => b.comments.length - a.comments.length || a.username.localeCompare(b.username));
        const filtered = entries.filter((e) => !q || e.username.toLowerCase().includes(q));

        if (filtered.length === 0) {
          commentersBox.appendChild(el('div', {
            className: 'aim-empty-hint',
            textContent: entries.length === 0 ? 'No comments on this page.' : 'No matching commenters.'
          }));
          return;
        }

        for (const entry of filtered.slice(0, 80)) {
          const already = buddyKeys.has(HNAIM.Storage.usernameKey(entry.username));
          const addBtn = el('button', {
            type: 'button',
            className: 'aim-btn aim-btn-sm',
            textContent: already ? 'Added ✓' : '+ Add',
            disabled: already,
            onClick: async () => {
              await this.app.addBuddy(entry.username, groupSelect.value, '');
              renderCommenters();
            }
          });
          commentersBox.appendChild(el('div', { className: 'aim-list-item' }, [
            el('span', { textContent: `${entry.username} (${entry.comments.length})` }),
            addBtn
          ]));
        }
      };

      filterInput.addEventListener('input', renderCommenters);

      const handleSubmit = async () => {
        const raw = userInput.value.trim();
        if (!raw) {
          errEl.textContent = 'Enter one or more Hacker News usernames.';
          userInput.focus();
          return;
        }
        const parts = raw.split(/[\s,;]+/).filter(Boolean);
        let added = 0;
        let lastErr = '';
        for (const p of parts) {
          const res = await this.app.addBuddy(p, groupSelect.value, parts.length === 1 ? noteInput.value : '');
          if (res.added) added++;
          else lastErr = res.error || 'Could not add buddy.';
        }
        if (added > 0) {
          userInput.value = '';
          noteInput.value = '';
          errEl.textContent = '';
          renderCommenters();
          if (parts.length === 1) dlg.close();
        } else {
          errEl.textContent = lastErr;
        }
      };

      userInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSubmit();
        }
      });

      const content = el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'HN Username(s):' }),
          userInput
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Buddy Group:' }),
          groupSelect
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Note (optional):' }),
          noteInput,
          errEl
        ]),
        el('fieldset', { className: 'aim-fieldset' }, [
          el('legend', { textContent: 'Active Commenters in Open Thread' }),
          filterInput,
          commentersBox
        ])
      ]);

      const footer = el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn primary', textContent: 'Add Buddy', onClick: handleSubmit }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]);

      dlg.bodyWrap.appendChild(content);
      dlg.bodyWrap.appendChild(footer);
      renderCommenters();
      setTimeout(() => userInput.focus(), 10);
    }

    // 5. Add / Rename Group Dialog
    openGroupDialog(mode, existingGroup) {
      const isRename = mode === 'rename' && existingGroup;
      const dlg = this.createWindow('group_dialog', {
        title: isRename ? 'Rename Buddy Group' : 'Add Buddy Group',
        icon: HNAIM.ICONS.groupFolder,
        width: 300,
        replace: true
      });

      const input = el('input', {
        type: 'text',
        className: 'aim-input',
        value: isRename ? existingGroup.name : '',
        placeholder: 'e.g. Founders, Security, Friends'
      });
      const errEl = el('div', { className: 'aim-dialog-error' });

      const submit = async () => {
        const res = isRename
          ? await this.app.renameGroup(existingGroup.id, input.value)
          : await this.app.addGroup(input.value);
        if (res.added || res.renamed) {
          dlg.close();
        } else {
          errEl.textContent = res.error || 'Invalid group name.';
        }
      };

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      });

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Group Name:' }),
          input,
          errEl
        ])
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn primary', textContent: isRename ? 'Rename' : 'Create', onClick: submit }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Cancel', onClick: dlg.close })
      ]));
      setTimeout(() => { input.focus(); input.select(); }, 10);
    }

    // 6. Classic Win98 Confirmation Dialog
    openConfirmDialog(title, message, onConfirm, confirmLabel) {
      const dlg = this.createWindow('confirm_dialog', {
        title: title || 'HNM',
        width: 310,
        replace: true
      });
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('p', { style: { margin: '4px 0' }, textContent: message })
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: confirmLabel || 'OK',
          onClick: async () => {
            dlg.close();
            if (onConfirm) await onConfirm();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Cancel', onClick: dlg.close })
      ]));
    }

    // 7. Full Tabbed HNM Preferences Dialog
    openPreferences(initialTab) {
      const dlg = this.createWindow('preferences', {
        title: 'HNM Preferences',
        width: 410,
        replace: true
      });

      const draft = HNAIM.Storage.deepClone(this.app.data.prefs);
      let activeTab = initialTab || 'general';

      const tabsRow = el('div', { className: 'aim-tabs', style: { padding: '6px 8px 0 8px' } });
      const panelWrap = el('div', { className: 'aim-dialog-content', style: { paddingTop: '8px' } });

      const tabs = [
        { id: 'general', label: 'General' },
        { id: 'buddylist', label: 'Buddy List' },
        { id: 'sounds', label: 'Sounds' },
        { id: 'appearance', label: 'Appearance' }
      ];

      const checkbox = (key, labelText) => {
        const inp = el('input', { type: 'checkbox', checked: Boolean(draft[key]) });
        inp.addEventListener('change', () => { draft[key] = inp.checked; });
        return el('label', { className: 'aim-check-row' }, [inp, el('span', { textContent: labelText })]);
      };

      const renderTabs = () => {
        tabsRow.innerHTML = '';
        for (const t of tabs) {
          tabsRow.appendChild(el('button', {
            type: 'button',
            className: 'aim-tab' + (activeTab === t.id ? ' active' : ''),
            textContent: t.label,
            onClick: () => {
              activeTab = t.id;
              renderTabs();
            }
          }));
        }

        panelWrap.innerHTML = '';
        if (activeTab === 'general') {
          const hlStyle = el('select', { className: 'aim-select' }, [
            el('option', { value: 'classic', textContent: 'Classic Yellow & Blue Flash', selected: draft.highlightStyle === 'classic' }),
            el('option', { value: 'subtle', textContent: 'Subtle Blue Outline', selected: draft.highlightStyle === 'subtle' })
          ]);
          hlStyle.addEventListener('change', () => { draft.highlightStyle = hlStyle.value; });

          panelWrap.appendChild(el('fieldset', { className: 'aim-fieldset' }, [
            el('legend', { textContent: 'Thread Navigation' }),
            checkbox('smoothScroll', 'Smooth scroll when jumping to buddy comments'),
            checkbox('autoExpandCollapsed', 'Automatically expand collapsed threads when jumping'),
            checkbox('highlightAllOnPage', 'Highlight all online buddies on the page'),
            checkbox('showInlineAddButton', 'Show subtle [+HNM] follow button next to HN usernames'),
            checkbox('onlyOnThreads', 'Only show Buddy List automatically on thread pages (/item)')
          ]));
          panelWrap.appendChild(el('div', { className: 'aim-field' }, [
            el('label', { textContent: 'Comment Highlight Style:' }),
            hlStyle
          ]));
        } else if (activeTab === 'buddylist') {
          const sortSel = el('select', { className: 'aim-select' }, [
            el('option', { value: 'manual', textContent: 'Manual Order (List Setup order)', selected: draft.sortOrder === 'manual' }),
            el('option', { value: 'comments', textContent: 'Most Comments in Thread First', selected: draft.sortOrder === 'comments' }),
            el('option', { value: 'alpha', textContent: 'Alphabetical (A-Z)', selected: draft.sortOrder === 'alpha' })
          ]);
          sortSel.addEventListener('change', () => { draft.sortOrder = sortSel.value; });

          panelWrap.appendChild(el('fieldset', { className: 'aim-fieldset' }, [
            el('legend', { textContent: 'Display Options' }),
            checkbox('showCommentCounts', 'Show thread comment count next to online buddies'),
            checkbox('showOpBadge', 'Show orange [OP] badge if buddy submitted the story'),
            checkbox('showOfflineGroup', 'Show Offline buddies group in Online tab')
          ]));
          panelWrap.appendChild(el('div', { className: 'aim-field' }, [
            el('label', { textContent: 'Online Buddy Sort Order:' }),
            sortSel
          ]));
        } else if (activeTab === 'sounds') {
          const volVal = el('span', { textContent: Math.round(draft.soundVolume * 100) + '%' });
          const volRange = el('input', {
            type: 'range',
            min: '0',
            max: '100',
            value: String(Math.round(draft.soundVolume * 100)),
            style: { width: '100%' }
          });
          volRange.addEventListener('input', () => {
            draft.soundVolume = Number(volRange.value) / 100;
            volVal.textContent = volRange.value + '%';
          });

          panelWrap.appendChild(el('fieldset', { className: 'aim-fieldset' }, [
            el('legend', { textContent: 'Classic Messenger Sound Effects (Synthesized)' }),
            checkbox('soundsEnabled', 'Enable HNM sound effects (Door Open, IM Chime, Door Slam)'),
            el('div', { className: 'aim-field', style: { marginTop: '6px' } }, [
              el('label', {}, ['Volume: ', volVal]),
              volRange
            ]),
            el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' } }, [
              el('button', {
                type: 'button',
                className: 'aim-btn',
                textContent: 'Test Door Open',
                onClick: () => HNAIM.Sounds.play('doorOpen', Object.assign({}, draft, { soundsEnabled: true }), false)
              }),
              el('button', {
                type: 'button',
                className: 'aim-btn',
                textContent: 'Test IM Chime',
                onClick: () => HNAIM.Sounds.play('imReceive', Object.assign({}, draft, { soundsEnabled: true }), false)
              }),
              el('button', {
                type: 'button',
                className: 'aim-btn',
                textContent: 'Test Door Slam',
                onClick: () => HNAIM.Sounds.play('doorSlam', Object.assign({}, draft, { soundsEnabled: true }), false)
              })
            ])
          ]));
        } else if (activeTab === 'appearance') {
          const themeSel = el('select', { className: 'aim-select' }, [
            el('option', { value: 'classic', textContent: 'Classic 98 (Windows 98 Gray & Blue)', selected: draft.theme === 'classic' }),
            el('option', { value: 'xp', textContent: 'Luna Express (Windows XP Blue)', selected: draft.theme === 'xp' }),
            el('option', { value: 'dark', textContent: 'Midnight HNM (Classic Dark Mode)', selected: draft.theme === 'dark' })
          ]);
          themeSel.addEventListener('change', () => { draft.theme = themeSel.value; });

          panelWrap.appendChild(el('fieldset', { className: 'aim-fieldset' }, [
            el('legend', { textContent: 'Theme & Density' }),
            el('div', { className: 'aim-field' }, [
              el('label', { textContent: 'Window Theme:' }),
              themeSel
            ]),
            checkbox('compact', 'Compact buddy rows (tighter spacing)')
          ]));
        }
      };

      const footer = el('div', { className: 'aim-dialog-footer' }, [
        el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Save',
          onClick: async () => {
            await this.app.updatePrefs(draft);
            dlg.close();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Cancel', onClick: dlg.close })
      ]);

      dlg.bodyWrap.appendChild(tabsRow);
      dlg.bodyWrap.appendChild(panelWrap);
      dlg.bodyWrap.appendChild(footer);
      renderTabs();
    }

    // 8. Edit Profile / Screen Name Dialog
    openEditProfile() {
      const dlg = this.createWindow('edit_profile', {
        title: 'Edit My HNM Profile',
        width: 340,
        replace: true
      });

      const detected = HNAIM.HNDom.getLoggedInUser(document);
      const snInput = el('input', {
        type: 'text',
        className: 'aim-input',
        value: this.app.data.prefs.screenName || '',
        placeholder: detected ? `Auto-detected HN user: ${detected}` : 'Leave blank for default (HN_Buddy)'
      });
      const bioInput = el('textarea', {
        className: 'aim-textarea',
        textContent: this.app.data.prefs.profileBio || ''
      });
      bioInput.value = this.app.data.prefs.profileBio || '';

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Display Screen Name:' }),
          snInput
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'HNM Profile Bio:' }),
          bioInput
        ])
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Save Profile',
          onClick: async () => {
            await this.app.updatePrefs({
              screenName: snInput.value.trim().slice(0, 40),
              profileBio: bioInput.value.trim().slice(0, 280)
            });
            dlg.close();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Cancel', onClick: dlg.close })
      ]));
    }

    // 9. Away Message Manager Dialog
    openAwayManager() {
      const dlg = this.createWindow('away_manager', {
        title: 'Away Message Manager',
        icon: HNAIM.ICONS.awayNote,
        width: 370,
        replace: true
      });

      const presets = HNAIM.Storage.deepClone(this.app.data.away.presets);
      const listEl = el('div', { className: 'aim-listbox', style: { marginBottom: '8px' } });
      const titleInp = el('input', { type: 'text', className: 'aim-input', placeholder: 'Preset name (e.g. Lunch)' });
      const msgInp = el('textarea', { className: 'aim-textarea', placeholder: 'Away message text...', style: { minHeight: '54px' } });
      const errEl = el('div', { className: 'aim-dialog-error' });

      const renderList = () => {
        listEl.innerHTML = '';
        for (const p of presets) {
          listEl.appendChild(el('div', { className: 'aim-list-item' }, [
            el('div', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, [
              el('strong', { textContent: p.title + ': ' }),
              el('span', { textContent: p.message })
            ]),
            el('span', { style: { display: 'inline-flex', gap: '4px', flexShrink: 0 } }, [
              el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: 'Use',
                onClick: async () => {
                  await this.app.setAway(true, p.id, p.message, presets);
                  dlg.close();
                }
              }),
              presets.length > 1 ? el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: '×',
                title: 'Delete preset',
                onClick: () => {
                  const idx = presets.findIndex((x) => x.id === p.id);
                  if (idx !== -1) presets.splice(idx, 1);
                  renderList();
                }
              }) : null
            ])
          ]));
        }
      };

      const addPresetBtn = el('button', {
        type: 'button',
        className: 'aim-btn',
        textContent: 'Save & Activate',
        onClick: async () => {
          const title = titleInp.value.trim();
          const msg = msgInp.value.trim();
          if (!title || !msg) {
            errEl.textContent = 'Enter both a title and away message.';
            return;
          }
          const newPreset = { id: 'away_' + Date.now().toString(36), title: title.slice(0, 40), message: msg.slice(0, 240) };
          presets.push(newPreset);
          await this.app.setAway(true, newPreset.id, newPreset.message, presets);
          dlg.close();
        }
      });

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Saved Away Messages:' }),
          listEl
        ]),
        el('fieldset', { className: 'aim-fieldset' }, [
          el('legend', { textContent: 'New Away Message' }),
          el('div', { className: 'aim-field' }, [el('label', { textContent: 'Label:' }), titleInp]),
          el('div', { className: 'aim-field' }, [el('label', { textContent: 'Message:' }), msgInp, errEl])
        ])
      ]));

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        this.app.data.away.active ? el('button', {
          type: 'button',
          className: 'aim-btn',
          textContent: "I'm Back",
          onClick: async () => {
            await this.app.setAway(false, null, null, presets);
            dlg.close();
          }
        }) : null,
        addPresetBtn,
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
      renderList();
    }

    // 10. Import / Export Buddy List (.blt classic AIM format & JSON)
    openImportExport(initialTab) {
      const dlg = this.createWindow('import_export', {
        title: 'Import / Export Buddy List',
        width: 420,
        replace: true
      });

      let tab = initialTab === 'import' ? 'import' : 'export';
      let exportFmt = 'blt';
      const tabsRow = el('div', { className: 'aim-tabs', style: { padding: '6px 8px 0 8px' } });
      const content = el('div', { className: 'aim-dialog-content' });
      const statusMsg = el('div', { style: { fontSize: '10.5px', color: 'var(--aim-text-muted)', marginTop: '4px', minHeight: '14px' } });

      const render = () => {
        tabsRow.innerHTML = '';
        ['export', 'import'].forEach((t) => {
          tabsRow.appendChild(el('button', {
            type: 'button',
            className: 'aim-tab' + (tab === t ? ' active' : ''),
            textContent: t === 'export' ? 'Export (.blt / JSON)' : 'Import',
            onClick: () => { tab = t; statusMsg.textContent = ''; render(); }
          }));
        });

        content.innerHTML = '';
        if (tab === 'export') {
          const fmtSel = el('select', { className: 'aim-select', style: { marginBottom: '6px' } }, [
            el('option', { value: 'blt', textContent: 'Classic Buddy List (.blt)', selected: exportFmt === 'blt' }),
            el('option', { value: 'json', textContent: 'Full Backup JSON (.json)', selected: exportFmt === 'json' })
          ]);
          const getOut = () => exportFmt === 'blt'
            ? HNAIM.Storage.exportAsBLT(this.app.data, this.app.getScreenName())
            : HNAIM.Storage.exportAsJSON(this.app.data);

          const preview = el('textarea', { className: 'aim-textarea', readonly: true, style: { minHeight: '150px' } });
          preview.value = getOut();

          fmtSel.addEventListener('change', () => {
            exportFmt = fmtSel.value;
            preview.value = getOut();
          });

          content.appendChild(el('div', { className: 'aim-field' }, [
            el('label', { textContent: 'Export Format:' }),
            fmtSel,
            preview
          ]));
          content.appendChild(el('div', { style: { display: 'flex', gap: '6px' } }, [
            el('button', {
              type: 'button',
              className: 'aim-btn primary',
              textContent: 'Download File',
              onClick: () => {
                const text = getOut();
                const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = exportFmt === 'blt' ? 'hnm-buddies.blt' : 'hnm-backup.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                statusMsg.textContent = `Downloaded ${a.download}!`;
              }
            }),
            el('button', {
              type: 'button',
              className: 'aim-btn',
              textContent: 'Copy to Clipboard',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(getOut());
                  statusMsg.textContent = 'Copied to clipboard!';
                } catch (_e) {
                  preview.select();
                  statusMsg.textContent = 'Selected text — press Ctrl+C to copy.';
                }
              }
            })
          ]));
          content.appendChild(statusMsg);
        } else {
          const fileInp = el('input', { type: 'file', accept: '.blt,.json,.txt', style: { marginBottom: '6px', fontSize: '11px' } });
          const textInp = el('textarea', {
            className: 'aim-textarea',
            placeholder: 'Paste a classic .blt buddy list file, JSON backup, or plain list of HN usernames (one per line or comma-separated)...',
            style: { minHeight: '130px' }
          });
          const replaceChk = el('input', { type: 'checkbox' });

          fileInp.addEventListener('change', () => {
            const file = fileInp.files && fileInp.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => { textInp.value = String(reader.result || ''); };
            reader.readAsText(file);
          });

          content.appendChild(el('div', { className: 'aim-field' }, [
            el('label', { textContent: 'Load from File (.blt, .json, .txt):' }),
            fileInp
          ]));
          content.appendChild(el('div', { className: 'aim-field' }, [
            el('label', { textContent: 'Or Paste Content:' }),
            textInp
          ]));
          content.appendChild(el('label', { className: 'aim-check-row' }, [
            replaceChk,
            el('span', { textContent: 'Replace existing Buddy List (unchecked = merge)' })
          ]));
          content.appendChild(el('div', { style: { marginTop: '6px' } }, [
            el('button', {
              type: 'button',
              className: 'aim-btn primary',
              textContent: 'Import Buddies',
              onClick: async () => {
                const parsed = HNAIM.Storage.parseImportText(textInp.value);
                if (!parsed.ok) {
                  statusMsg.textContent = parsed.error || 'Import failed.';
                  return;
                }
                const count = await this.app.importBuddies(parsed, replaceChk.checked);
                statusMsg.textContent = `Imported ${count} bud${count === 1 ? 'dy' : 'dies'} (${parsed.format.toUpperCase()}).`;
              }
            })
          ]));
          content.appendChild(statusMsg);
        }
      };

      dlg.bodyWrap.appendChild(tabsRow);
      dlg.bodyWrap.appendChild(content);
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
      render();
    }

    // 11. Find a Buddy (searches both followed buddies AND everyone in the current thread)
    openFindBuddy() {
      const dlg = this.createWindow('find_buddy', {
        title: 'Find a Buddy in Thread',
        width: 360,
        replace: true
      });

      const searchInp = el('input', {
        type: 'text',
        className: 'aim-input',
        placeholder: 'Type HN username to search buddies & thread...'
      });
      const resultsEl = el('div', { className: 'aim-listbox', style: { maxHeight: '220px' } });

      const render = () => {
        resultsEl.innerHTML = '';
        const q = searchInp.value.trim().toLowerCase();
        const buddyMap = new Map(this.app.data.buddies.map((b) => [HNAIM.Storage.usernameKey(b.username), b]));
        const items = new Map();

        // Followed buddies
        for (const b of this.app.data.buddies) {
          const k = HNAIM.Storage.usernameKey(b.username);
          const scanEntry = this.app.scan && this.app.scan.byUser.get(k);
          items.set(k, {
            username: (scanEntry && scanEntry.username) || b.username,
            isBuddy: true,
            count: scanEntry ? scanEntry.comments.length : 0
          });
        }
        // Thread commenters
        if (this.app.scan) {
          for (const [k, entry] of this.app.scan.byUser.entries()) {
            if (!items.has(k)) {
              items.set(k, {
                username: entry.username,
                isBuddy: buddyMap.has(k),
                count: entry.comments.length
              });
            }
          }
        }

        const list = Array.from(items.values())
          .filter((it) => !q || it.username.toLowerCase().includes(q))
          .sort((a, b) => Number(b.isBuddy) - Number(a.isBuddy) || b.count - a.count || a.username.localeCompare(b.username));

        if (list.length === 0) {
          resultsEl.appendChild(el('div', { className: 'aim-empty-hint', textContent: 'No matching users found.' }));
          return;
        }

        for (const item of list.slice(0, 80)) {
          resultsEl.appendChild(el('div', { className: 'aim-list-item' }, [
            el('span', {
              textContent: `${item.username}${item.isBuddy ? ' ★' : ''} — ${item.count > 0 ? item.count + ' comment' + (item.count === 1 ? '' : 's') : 'Offline'}`
            }),
            el('span', { style: { display: 'inline-flex', gap: '4px', flexShrink: 0 } }, [
              item.count > 0 ? el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: 'Jump',
                onClick: () => this.app.jumpBuddyComment(item.username, 1)
              }) : null,
              !item.isBuddy ? el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: '+ Buddy',
                onClick: async () => {
                  await this.app.addBuddy(item.username);
                  render();
                }
              }) : null
            ])
          ]));
        }
      };

      searchInp.addEventListener('input', render);

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Search Screen Name:' }),
          searchInp
        ]),
        resultsEl
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
      render();
      setTimeout(() => searchInp.focus(), 10);
    }

    // 12. Block / Ignore User Dialog
    openBlockedUsers() {
      const dlg = this.createWindow('blocked_users', {
        title: 'Block / Mute HN Users',
        width: 350,
        replace: true
      });

      const inp = el('input', { type: 'text', className: 'aim-input', placeholder: 'HN username to collapse on pages' });
      const errEl = el('div', { className: 'aim-dialog-error' });
      const listEl = el('div', { className: 'aim-listbox' });

      const render = () => {
        listEl.innerHTML = '';
        if (this.app.data.blocked.length === 0) {
          listEl.appendChild(el('div', {
            className: 'aim-empty-hint',
            textContent: 'No blocked users. Blocked users have their comments collapsed with a click-to-reveal bar.'
          }));
          return;
        }
        for (const u of this.app.data.blocked) {
          listEl.appendChild(el('div', { className: 'aim-list-item' }, [
            el('span', { textContent: u }),
            el('button', {
              type: 'button',
              className: 'aim-btn aim-btn-sm',
              textContent: 'Unblock',
              onClick: async () => {
                await this.app.unblockUser(u);
                render();
              }
            })
          ]));
        }
      };

      const doBlock = async () => {
        const res = await this.app.blockUser(inp.value);
        if (res.added) {
          inp.value = '';
          errEl.textContent = '';
          render();
        } else {
          errEl.textContent = res.error || 'Could not block user.';
        }
      };

      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); doBlock(); }
      });

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Block HN Username:' }),
          el('div', { style: { display: 'flex', gap: '4px' } }, [
            inp,
            el('button', { type: 'button', className: 'aim-btn primary', textContent: 'Block', onClick: doBlock })
          ]),
          errEl
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Blocked Users List:' }),
          listEl
        ])
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
      render();
      setTimeout(() => inp.focus(), 10);
    }

    // 13. Suggested HN Buddies Starter Picker
    openSuggestedBuddies() {
      const dlg = this.createWindow('suggested_buddies', {
        title: 'Suggested HN Buddies',
        icon: HNAIM.ICONS.addBuddy,
        width: 360,
        replace: true
      });

      const buddyKeys = new Set(this.app.data.buddies.map((b) => HNAIM.Storage.usernameKey(b.username)));
      const checked = new Set();
      const listEl = el('div', { className: 'aim-listbox', style: { maxHeight: '230px' } });

      for (const s of HNAIM.SUGGESTED_BUDDIES) {
        const already = buddyKeys.has(HNAIM.Storage.usernameKey(s.username));
        const cb = el('input', { type: 'checkbox', checked: already, disabled: already });
        cb.addEventListener('change', () => {
          if (cb.checked) checked.add(s);
          else checked.delete(s);
        });
        listEl.appendChild(el('label', { className: 'aim-list-item', style: { cursor: already ? 'default' : 'pointer' } }, [
          el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, [
            cb,
            el('strong', { textContent: s.username }),
            el('span', { style: { color: 'var(--aim-text-muted)' }, textContent: '— ' + s.note })
          ]),
          already ? el('span', { style: { fontSize: '10px', color: 'var(--aim-text-muted)' }, textContent: 'Added' }) : null
        ]));
      }

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('p', { style: { margin: '0 0 6px 0' }, textContent: 'Select well-known Hacker News contributors to add to your Buddy List:' }),
        listEl
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', {
          type: 'button',
          className: 'aim-btn primary',
          textContent: 'Add Selected',
          onClick: async () => {
            for (const s of checked) {
              await this.app.addBuddy(s.username, this.app.data.groups[0].id, s.note);
            }
            dlg.close();
          }
        }),
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
    }

    // 14. Thread Stats Dialog
    openThreadStats() {
      const dlg = this.createWindow('thread_stats', {
        title: 'HN Thread Statistics',
        width: 380,
        replace: true
      });

      const meta = this.app.threadMeta || {};
      const scan = this.app.scan || { totalComments: 0, uniqueAuthors: 0, byUser: new Map() };
      const online = this.app.getOnlineBuddies();
      const buddyKeys = new Set(this.app.data.buddies.map((b) => HNAIM.Storage.usernameKey(b.username)));

      const topList = el('div', { className: 'aim-listbox', style: { maxHeight: '185px' } });
      const renderTop = () => {
        topList.innerHTML = '';
        const bKeys = new Set(this.app.data.buddies.map((b) => HNAIM.Storage.usernameKey(b.username)));
        const sorted = Array.from(scan.byUser.values())
          .sort((a, b) => b.comments.length - a.comments.length)
          .slice(0, 15);
        if (sorted.length === 0) {
          topList.appendChild(el('div', { className: 'aim-empty-hint', textContent: 'Open an HN comment thread to view stats.' }));
          return;
        }
        sorted.forEach((entry, i) => {
          const isBuddy = bKeys.has(HNAIM.Storage.usernameKey(entry.username));
          topList.appendChild(el('div', { className: 'aim-list-item' }, [
            el('span', { textContent: `${i + 1}. ${entry.username}${isBuddy ? ' ★' : ''} (${entry.comments.length})` }),
            el('span', { style: { display: 'inline-flex', gap: '4px' } }, [
              el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: 'Jump',
                onClick: () => this.app.jumpBuddyComment(entry.username, 1)
              }),
              !isBuddy ? el('button', {
                type: 'button',
                className: 'aim-btn aim-btn-sm',
                textContent: '+ Buddy',
                onClick: async () => {
                  await this.app.addBuddy(entry.username);
                  renderTop();
                }
              }) : null
            ])
          ]));
        });
      };

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-info-grid' }, [
          el('div', { className: 'aim-info-k', textContent: 'Thread:' }),
          el('div', { textContent: meta.title || 'Hacker News' }),
          el('div', { className: 'aim-info-k', textContent: 'Submitted By:' }),
          el('div', { textContent: meta.op || '—' }),
          el('div', { className: 'aim-info-k', textContent: 'Total Comments:' }),
          el('div', { textContent: String(scan.totalComments) }),
          el('div', { className: 'aim-info-k', textContent: 'Unique Authors:' }),
          el('div', { textContent: String(scan.uniqueAuthors) }),
          el('div', { className: 'aim-info-k', textContent: 'Buddies Online:' }),
          el('div', { textContent: `${online.length} of ${buddyKeys.size}` })
        ]),
        el('div', { className: 'aim-field' }, [
          el('label', { textContent: 'Top Commenters in This Thread:' }),
          topList
        ])
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn', textContent: 'Close', onClick: dlg.close })
      ]));
      renderTop();
    }

    // 15. HNM Help & Keyboard Shortcuts
    openHelp() {
      const dlg = this.createWindow('help', {
        title: 'HNM Help & Shortcuts',
        width: 390,
        replace: true
      });

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('fieldset', { className: 'aim-fieldset' }, [
          el('legend', { textContent: 'How HNM Buddy List Works' }),
          el('p', { style: { margin: '2px 0 6px 0' }, textContent: '• Offline buddies are the Hacker News usernames you follow.' }),
          el('p', { style: { margin: '2px 0 6px 0' }, textContent: '• Online buddies are followed users who have commented in the currently open HN thread.' }),
          el('p', { style: { margin: '2px 0 6px 0' }, textContent: '• Double-click an online buddy to jump directly to their next comment (cycles through all their comments and auto-expands collapsed threads!).' }),
          el('p', { style: { margin: '2px 0' }, textContent: '• Right-click any buddy for IM Comment Viewer, live HN Buddy Info, Move Group, or Remove.' })
        ]),
        el('fieldset', { className: 'aim-fieldset' }, [
          el('legend', { textContent: 'Keyboard Shortcuts' }),
          el('div', { className: 'aim-info-grid', style: { gridTemplateColumns: '115px 1fr' } }, [
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Double-Click' })]),
            el('div', { textContent: 'Jump to online buddy’s next comment' }),
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Enter' })]),
            el('div', { textContent: 'Next comment for selected buddy' }),
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Shift + Enter' })]),
            el('div', { textContent: 'Previous comment for selected buddy' }),
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Alt + M' })]),
            el('div', { textContent: 'Show / Hide HNM Buddy List window' }),
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Alt + N / P' })]),
            el('div', { textContent: 'Jump to next / previous buddy comment' }),
            el('div', {}, [el('span', { className: 'aim-kbd', textContent: 'Esc' })]),
            el('div', { textContent: 'Close open menu or topmost dialog' })
          ])
        ])
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn primary', textContent: 'OK', onClick: dlg.close })
      ]));
    }

    // 16. Classic About HNM Modal (with HNM logo click chime!)
    openAbout() {
      const dlg = this.createWindow('about', {
        title: 'About HNM (Hacker News Messenger)',
        width: 350,
        replace: true
      });

      const logoBtn = el('button', {
        type: 'button',
        className: 'aim-about-logo-btn',
        title: 'Click the HNM logo for classic sign-on chime!',
        innerHTML: HNAIM.ICONS.hnmLogoLarge,
        onClick: () => HNAIM.Sounds.play('doorOpen', Object.assign({}, this.app.data.prefs, { soundsEnabled: true }), false)
      });

      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-content' }, [
        el('div', { className: 'aim-about-hero' }, [
          logoBtn,
          el('div', {}, [
            el('div', { style: { fontWeight: 'bold', fontSize: '14px', color: '#ffd800' }, textContent: 'HNM Buddy List' }),
            el('div', { style: { fontSize: '11px', marginTop: '2px' }, textContent: `Version ${HNAIM.VERSION} • Hacker News Messenger` }),
            el('div', { style: { fontSize: '10px', opacity: '0.85', marginTop: '4px' }, textContent: 'Retro 90s desktop messenger overlay for news.ycombinator.com' })
          ])
        ]),
        el('p', {
          style: { margin: '4px 0', lineHeight: '1.45' },
          textContent: 'Track your favorite Hacker News voices right alongside any thread. Supports movable/resizable chrome, .blt buddy list import/export, live HN profile lookup, IM-style comment transcripts, Thread Buddy Chat, and synthesized classic chimes.'
        }),
        el('p', {
          style: { margin: '6px 0 0 0', fontSize: '10px', color: 'var(--aim-text-muted)' },
          textContent: 'Tip: Click the HNM icon above to hear the classic sign-on chime.'
        })
      ]));
      dlg.bodyWrap.appendChild(el('div', { className: 'aim-dialog-footer' }, [
        el('button', { type: 'button', className: 'aim-btn primary', textContent: 'OK', onClick: dlg.close })
      ]));
    }
  }

  HNAIM.DialogManager = DialogManager;
})(globalThis);
