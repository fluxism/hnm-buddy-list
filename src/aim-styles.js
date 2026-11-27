(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  // Minimal CSS injected into the HN host page strictly for highlighting, blocking, and inline follow links
  HNAIM.PAGE_CSS = `
    tr.comtr.hnaim-active-comment td.default {
      background-color: #fff9d6 !important;
      outline: 2px solid #0a246a !important;
      outline-offset: -1px;
      border-radius: 2px;
      position: relative;
    }
    tr.comtr.hnaim-active-comment.hnaim-style-subtle td.default {
      background-color: #f4f7fc !important;
      outline: 1px solid #3a70c4 !important;
    }
    @keyframes hnaimFlashPulse {
      0% { background-color: #ffe269; }
      45% { background-color: #fff3b0; }
      100% { background-color: #fff9d6; }
    }
    tr.comtr.hnaim-active-comment.hnaim-flash:not(.hnaim-style-subtle) td.default {
      animation: hnaimFlashPulse 0.85s ease-out;
    }
    .hnaim-jump-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      background: linear-gradient(90deg, #0a246a 0%, #2b62bd 100%);
      color: #ffffff;
      font-family: Tahoma, Verdana, Arial, sans-serif;
      font-size: 11px;
      padding: 2px 6px;
      margin: 0 0 4px 0;
      border: 1px solid #061742;
      box-shadow: inset 1px 1px 0 rgba(255,255,255,0.3);
      line-height: 1.4;
    }
    .hnaim-jump-label {
      font-weight: bold;
      letter-spacing: 0.1px;
    }
    .hnaim-jump-controls {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .hnaim-jump-btn {
      background: #d4d0c8;
      color: #000000;
      border-top: 1px solid #ffffff;
      border-left: 1px solid #ffffff;
      border-right: 1px solid #404040;
      border-bottom: 1px solid #404040;
      font-family: Tahoma, Verdana, Arial, sans-serif;
      font-size: 10px;
      padding: 1px 5px;
      cursor: pointer;
      line-height: 1.2;
    }
    .hnaim-jump-btn:hover {
      background: #e4e0d8;
    }
    .hnaim-jump-btn:active {
      border-top: 1px solid #404040;
      border-left: 1px solid #404040;
      border-right: 1px solid #ffffff;
      border-bottom: 1px solid #ffffff;
    }
    tr.comtr.hnaim-buddy-row td.default {
      border-left: 3px solid #ffd800 !important;
      padding-left: 5px !important;
    }
    .hnaim-buddy-tag {
      display: inline-block;
      margin-left: 4px;
      padding: 0 4px;
      font-size: 9px;
      font-family: Tahoma, Verdana, sans-serif;
      font-weight: bold;
      color: #0a246a;
      background: #ffd800;
      border: 1px solid #8a6d00;
      border-radius: 2px;
      vertical-align: middle;
      line-height: 13px;
    }
    .hnaim-inline-follow {
      margin-left: 4px;
      font-size: 9px !important;
      font-family: Tahoma, Verdana, sans-serif !important;
      color: #2052a8 !important;
      text-decoration: none !important;
      opacity: 0.22;
      transition: opacity 0.12s ease;
    }
    .hnaim-inline-follow.is-buddy {
      color: #b56500 !important;
      opacity: 0.72;
    }
    .comhead:hover .hnaim-inline-follow,
    .hnaim-inline-follow:hover,
    .hnaim-inline-follow:focus {
      opacity: 1 !important;
      text-decoration: underline !important;
    }
    tr.comtr.hnaim-blocked-row:not(.hnaim-blocked-revealed) .comment,
    tr.comtr.hnaim-blocked-row:not(.hnaim-blocked-revealed) td.default > div:not(.hnaim-blocked-bar) {
      display: none !important;
    }
    .hnaim-blocked-bar {
      font-family: Tahoma, Verdana, sans-serif;
      font-size: 11px;
      color: #666;
      background: #eeeae2;
      border: 1px dashed #a8a296;
      padding: 2px 6px;
      margin: 2px 0;
      display: inline-block;
    }
    .hnaim-blocked-bar a {
      color: #0a246a !important;
      text-decoration: underline !important;
    }
  `;

  // Complete Shadow DOM CSS for authentic classic AIM 4.8 / Windows 98 (+ XP & Dark themes)
  HNAIM.SHADOW_CSS = `
    :host {
      all: initial;
      font-family: Tahoma, "MS Sans Serif", "Segoe UI", Verdana, Arial, sans-serif;
      font-size: 11px;
      color: #000000;
      -webkit-font-smoothing: antialiased;
    }

    * {
      box-sizing: border-box;
    }

    .aim-root {
      --aim-face: #d4d0c8;
      --aim-face-alt: #e4e0d8;
      --aim-light: #ffffff;
      --aim-mid-light: #ece9d8;
      --aim-shadow: #808080;
      --aim-dark: #404040;
      --aim-text: #000000;
      --aim-text-muted: #5a5a5a;
      --aim-offline: #787878;
      --aim-list-bg: #ffffff;
      --aim-list-hover: #edf4ff;
      --aim-sel-bg: #0a246a;
      --aim-sel-text: #ffffff;
      --aim-title-active: linear-gradient(90deg, #0a246a 0%, #2457b3 58%, #a6caf0 100%);
      --aim-title-inactive: linear-gradient(90deg, #7f7f7f 0%, #b5b5b5 100%);
      --aim-title-text: #ffffff;
      --aim-title-inactive-text: #d8d8d8;
      --aim-banner-bg: linear-gradient(180deg, #1d57be 0%, #0e307c 100%);
      --aim-banner-border: #092059;
      --aim-link: #003399;
      --aim-menu-hover-bg: #0a246a;
      --aim-menu-hover-text: #ffffff;
      --aim-win-radius: 0px;
      --aim-title-radius: 0px;
      --aim-input-bg: #ffffff;
      --aim-im-buddy: #cc0000;
      --aim-im-me: #0000cc;
      --aim-away-bg: #fff9c4;
      --aim-away-border: #c9a71c;
      --aim-away-text: #4a3b00;
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 0;
      z-index: 2147483000;
      pointer-events: none;
    }

    .aim-root.theme-xp {
      --aim-face: #ece9d8;
      --aim-face-alt: #f5f3ea;
      --aim-title-active: linear-gradient(180deg, #3c8eff 0%, #0058e6 42%, #0046c4 100%);
      --aim-title-inactive: linear-gradient(180deg, #8aa6d4 0%, #7692c4 100%);
      --aim-banner-bg: linear-gradient(180deg, #2773e8 0%, #10429e 100%);
      --aim-sel-bg: #316ac5;
      --aim-menu-hover-bg: #316ac5;
      --aim-win-radius: 6px 6px 2px 2px;
      --aim-title-radius: 5px 5px 0 0;
    }

    .aim-root.theme-dark {
      --aim-face: #252933;
      --aim-face-alt: #2f3442;
      --aim-light: #4a5163;
      --aim-mid-light: #353b4a;
      --aim-shadow: #12151b;
      --aim-dark: #090b0f;
      --aim-text: #e6ebf5;
      --aim-text-muted: #9aa5bc;
      --aim-offline: #737e96;
      --aim-list-bg: #171a21;
      --aim-list-hover: #232a3a;
      --aim-sel-bg: #2654a8;
      --aim-sel-text: #ffffff;
      --aim-title-active: linear-gradient(90deg, #102a60 0%, #2457b3 65%, #386bc2 100%);
      --aim-title-inactive: linear-gradient(90deg, #343947 0%, #495062 100%);
      --aim-banner-bg: linear-gradient(180deg, #173a82 0%, #0d2252 100%);
      --aim-banner-border: #071433;
      --aim-link: #7db4ff;
      --aim-menu-hover-bg: #2654a8;
      --aim-input-bg: #14171e;
      --aim-im-buddy: #ff7b7b;
      --aim-im-me: #7cb3ff;
      --aim-away-bg: #3a341b;
      --aim-away-border: #8a7426;
      --aim-away-text: #ffe98a;
    }

    /* Classic 3D Window Chrome */
    .aim-window {
      pointer-events: auto;
      position: fixed;
      display: flex;
      flex-direction: column;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 2px solid var(--aim-light);
      border-left: 2px solid var(--aim-light);
      border-right: 2px solid var(--aim-dark);
      border-bottom: 2px solid var(--aim-dark);
      box-shadow: inset 1px 1px 0 var(--aim-mid-light), inset -1px -1px 0 var(--aim-shadow), 3px 4px 14px rgba(0, 0, 0, 0.38);
      border-radius: var(--aim-win-radius);
      user-select: none;
      overflow: visible;
    }

    .aim-root.theme-xp .aim-window {
      border: 2px solid #0046c4;
      box-shadow: 3px 4px 16px rgba(0, 0, 0, 0.38);
    }

    .aim-window.rolled-up {
      height: auto !important;
      min-height: 0 !important;
    }

    .aim-window.rolled-up .aim-window-body {
      display: none;
    }

    .aim-titlebar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      height: 22px;
      padding: 2px 3px 2px 4px;
      background: var(--aim-title-active);
      color: var(--aim-title-text);
      border-radius: var(--aim-title-radius);
      cursor: move;
      flex-shrink: 0;
    }

    .aim-window.inactive .aim-titlebar {
      background: var(--aim-title-inactive);
      color: var(--aim-title-inactive-text);
    }

    .aim-titlebar-left {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      overflow: hidden;
    }

    .aim-titlebar-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }

    .aim-titlebar-text {
      font-weight: bold;
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-shadow: 0 1px 0 rgba(0, 0, 0, 0.25);
    }

    .aim-win-controls {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }

    .aim-win-btn {
      width: 16px;
      height: 15px;
      padding: 0;
      margin: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--aim-face);
      color: var(--aim-text);
      font-family: Tahoma, Arial, sans-serif;
      font-size: 10px;
      font-weight: bold;
      line-height: 1;
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset -1px -1px 0 var(--aim-shadow);
      cursor: pointer;
    }

    .aim-win-btn:hover {
      background: var(--aim-face-alt);
    }

    .aim-win-btn:active {
      border-top: 1px solid var(--aim-dark);
      border-left: 1px solid var(--aim-dark);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      padding-top: 1px;
      padding-left: 1px;
    }

    .aim-window-body {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      position: relative;
    }

    /* Classic Win98 Menu Bar */
    .aim-menubar {
      display: flex;
      align-items: center;
      gap: 1px;
      padding: 1px 3px;
      background: var(--aim-face);
      border-bottom: 1px solid var(--aim-shadow);
      box-shadow: 0 1px 0 var(--aim-light);
      position: relative;
      flex-shrink: 0;
      z-index: 40;
    }

    .aim-menu-trigger {
      position: relative;
      padding: 2px 6px;
      font-size: 11px;
      background: transparent;
      color: var(--aim-text);
      border: 1px solid transparent;
      cursor: default;
      font-family: inherit;
    }

    .aim-menu-trigger:hover {
      border-top-color: var(--aim-light);
      border-left-color: var(--aim-light);
      border-right-color: var(--aim-shadow);
      border-bottom-color: var(--aim-shadow);
    }

    .aim-menu-trigger.open {
      background: var(--aim-menu-hover-bg);
      color: var(--aim-menu-hover-text);
      border-color: transparent;
    }

    .aim-menu-dropdown {
      position: absolute;
      top: 100%;
      left: 0;
      min-width: 192px;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset 1px 1px 0 var(--aim-mid-light), inset -1px -1px 0 var(--aim-shadow), 2px 3px 8px rgba(0, 0, 0, 0.32);
      padding: 2px;
      z-index: 60;
      display: none;
    }

    .aim-menu-dropdown.open {
      display: block;
    }

    .aim-menu-dropdown.align-right {
      left: auto;
      right: 0;
    }

    .aim-menu-item {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 3px 8px 3px 20px;
      font-size: 11px;
      text-align: left;
      background: transparent;
      color: var(--aim-text);
      border: none;
      cursor: default;
      font-family: inherit;
      white-space: nowrap;
    }

    .aim-menu-item:hover:not(.disabled),
    .aim-menu-item.submenu-open:not(.disabled) {
      background: var(--aim-menu-hover-bg);
      color: var(--aim-menu-hover-text);
    }

    .aim-menu-item.disabled {
      color: var(--aim-shadow);
      pointer-events: none;
    }

    .aim-menu-check {
      position: absolute;
      left: 5px;
      font-size: 10px;
      font-weight: bold;
    }

    .aim-menu-shortcut {
      font-size: 10px;
      opacity: 0.72;
      margin-left: 8px;
    }

    .aim-menu-arrow {
      font-size: 9px;
      margin-left: 8px;
    }

    .aim-menu-sep {
      height: 1px;
      margin: 3px 2px;
      background: var(--aim-shadow);
      border-bottom: 1px solid var(--aim-light);
    }

    .aim-submenu {
      position: absolute;
      top: -2px;
      left: calc(100% - 2px);
      min-width: 184px;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset 1px 1px 0 var(--aim-mid-light), inset -1px -1px 0 var(--aim-shadow), 2px 3px 8px rgba(0, 0, 0, 0.32);
      padding: 2px;
      display: none;
      z-index: 70;
    }

    .aim-submenu.flip-left {
      left: auto;
      right: calc(100% - 2px);
    }

    .aim-menu-item:hover > .aim-submenu,
    .aim-menu-item.submenu-open > .aim-submenu {
      display: block;
    }

    /* Classic AIM Brand Header Banner */
    .aim-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin: 4px 5px 3px 5px;
      padding: 4px 7px;
      background: var(--aim-banner-bg);
      border: 1px solid var(--aim-banner-border);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
      color: #ffffff;
      flex-shrink: 0;
    }

    .aim-banner-brand {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .aim-banner-logo {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }

    .aim-banner-wordmark {
      display: flex;
      flex-direction: column;
      line-height: 1.08;
      min-width: 0;
    }

    .aim-banner-title {
      font-weight: 900;
      font-size: 13px;
      letter-spacing: 0.5px;
      color: #ffd800;
      text-shadow: 1px 1px 0 #071947;
    }

    .aim-banner-sub {
      font-size: 9px;
      color: #d6e6ff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .aim-banner-hn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #ff6600;
      color: #ffffff;
      font-weight: bold;
      font-size: 10px;
      padding: 1px 5px;
      border: 1px solid #ffffff;
      flex-shrink: 0;
      letter-spacing: 0.2px;
    }

    /* Away Banner */
    .aim-away-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 5px;
      margin: 0 5px 3px 5px;
      padding: 3px 5px;
      background: var(--aim-away-bg);
      border: 1px solid var(--aim-away-border);
      color: var(--aim-away-text);
      font-size: 10px;
      flex-shrink: 0;
    }

    .aim-away-msg {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Classic AIM Tabs (Online / List Setup) */
    .aim-tabs-wrap {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      padding: 2px 5px 0 5px;
    }

    .aim-tabs {
      display: flex;
      align-items: flex-end;
      gap: 2px;
      padding-left: 2px;
      position: relative;
      z-index: 2;
      margin-bottom: -1px;
      flex-shrink: 0;
    }

    .aim-tab {
      padding: 3px 9px 2px 9px;
      font-size: 11px;
      font-family: inherit;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-shadow);
      border-radius: 2px 2px 0 0;
      cursor: pointer;
    }

    .aim-tab.active {
      font-weight: bold;
      padding-top: 4px;
      padding-bottom: 3px;
      border-bottom: 1px solid var(--aim-face);
      position: relative;
      z-index: 3;
    }

    .aim-tab-panel {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      background: var(--aim-face);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset -1px -1px 0 var(--aim-shadow);
      padding: 4px;
    }

    /* Quick Filter Row (optional inline filter) */
    .aim-filter-bar {
      display: flex;
      align-items: center;
      gap: 3px;
      margin-bottom: 4px;
      flex-shrink: 0;
    }

    /* Sunken White Buddy Tree Box */
    .aim-tree-box {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overflow-x: hidden;
      background: var(--aim-list-bg);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: inset 1px 1px 0 var(--aim-dark), inset -1px -1px 0 var(--aim-face);
      padding: 3px 2px;
      outline: none;
    }

    .aim-group-row {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 2px 4px;
      font-weight: bold;
      font-size: 11px;
      color: var(--aim-text);
      cursor: pointer;
    }

    .aim-group-row:hover {
      background: var(--aim-list-hover);
    }

    .aim-group-row.selected {
      background: var(--aim-sel-bg);
      color: var(--aim-sel-text);
    }

    .aim-group-row.offline-group {
      color: var(--aim-offline);
      margin-top: 3px;
      border-top: 1px dotted rgba(128, 128, 128, 0.35);
      padding-top: 4px;
    }

    .aim-group-row.offline-group.selected {
      color: var(--aim-sel-text);
    }

    .aim-twisty {
      display: inline-block;
      width: 10px;
      text-align: center;
      font-size: 9px;
      flex-shrink: 0;
    }

    .aim-group-count {
      font-weight: normal;
      opacity: 0.78;
      margin-left: 2px;
      font-size: 10px;
    }

    .aim-buddy-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 2px 5px 2px 16px;
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
    }

    .aim-root.compact .aim-buddy-row {
      padding-top: 1px;
      padding-bottom: 1px;
      font-size: 10.5px;
    }

    .aim-buddy-row:hover {
      background: var(--aim-list-hover);
    }

    .aim-buddy-row.selected {
      background: var(--aim-sel-bg);
      color: var(--aim-sel-text);
    }

    .aim-buddy-row.offline {
      color: var(--aim-offline);
    }

    .aim-buddy-row.offline.selected {
      color: var(--aim-sel-text);
    }

    .aim-buddy-left {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      overflow: hidden;
    }

    .aim-buddy-icon {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }

    .aim-buddy-name {
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: normal;
    }

    .aim-buddy-row.online .aim-buddy-name {
      font-weight: bold;
    }

    .aim-buddy-right {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      flex-shrink: 0;
      font-size: 10px;
    }

    .aim-op-badge {
      background: #ff6600;
      color: #ffffff;
      font-size: 8.5px;
      font-weight: bold;
      padding: 0 3px;
      border-radius: 2px;
      line-height: 13px;
    }

    .aim-count-pill {
      color: var(--aim-text-muted);
      font-size: 10px;
      font-variant-numeric: tabular-nums;
    }

    .aim-buddy-row.selected .aim-count-pill {
      color: #dce8ff;
    }

    .aim-empty-hint {
      padding: 12px 8px;
      text-align: center;
      color: var(--aim-text-muted);
      font-size: 10.5px;
      line-height: 1.45;
    }

    .aim-thread-hint {
      padding: 4px 6px;
      margin-bottom: 3px;
      background: var(--aim-list-hover);
      border-bottom: 1px solid rgba(128, 128, 128, 0.25);
      font-size: 10px;
      color: var(--aim-text-muted);
      text-align: center;
    }

    /* List Setup Buttons Row */
    .aim-setup-actions {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 3px;
      margin-top: 4px;
      flex-shrink: 0;
    }

    /* Classic AIM Bottom Icon Action Toolbar */
    .aim-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2px;
      padding: 4px 5px 3px 5px;
      flex-shrink: 0;
    }

    .aim-tool-btn {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      padding: 3px 2px;
      min-width: 0;
      background: var(--aim-face);
      color: var(--aim-text);
      border: 1px solid transparent;
      font-family: inherit;
      font-size: 9.5px;
      cursor: pointer;
    }

    .aim-tool-btn:hover:not(:disabled) {
      border-top-color: var(--aim-light);
      border-left-color: var(--aim-light);
      border-right-color: var(--aim-shadow);
      border-bottom-color: var(--aim-shadow);
      background: var(--aim-face-alt);
    }

    .aim-tool-btn:active:not(:disabled) {
      border-top-color: var(--aim-shadow);
      border-left-color: var(--aim-shadow);
      border-right-color: var(--aim-light);
      border-bottom-color: var(--aim-light);
      padding-top: 4px;
      padding-bottom: 2px;
    }

    .aim-tool-btn:disabled {
      opacity: 0.45;
      cursor: default;
    }

    /* Classic Win98 Status Bar */
    .aim-statusbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 2px 15px 3px 4px;
      flex-shrink: 0;
    }

    .aim-status-pane {
      flex: 1;
      min-width: 0;
      padding: 1px 4px;
      font-size: 10px;
      color: var(--aim-text);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 15px;
    }

    .aim-sound-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 19px;
      padding: 0;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      cursor: pointer;
      flex-shrink: 0;
    }

    .aim-resize-grip {
      position: absolute;
      right: 1px;
      bottom: 1px;
      width: 12px;
      height: 12px;
      cursor: nwse-resize;
      background:
        linear-gradient(135deg, transparent 45%, var(--aim-shadow) 45%, var(--aim-shadow) 55%, transparent 55%),
        linear-gradient(135deg, transparent 67%, var(--aim-shadow) 67%, var(--aim-shadow) 77%, transparent 77%),
        linear-gradient(135deg, transparent 88%, var(--aim-shadow) 88%, var(--aim-shadow) 96%, transparent 96%);
      z-index: 25;
    }

    /* Classic Win98 Buttons & Form Inputs */
    .aim-btn {
      padding: 3px 9px;
      font-size: 11px;
      font-family: inherit;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset -1px -1px 0 var(--aim-shadow);
      cursor: pointer;
      white-space: nowrap;
    }

    .aim-btn:hover:not(:disabled) {
      background: var(--aim-face-alt);
    }

    .aim-btn:active:not(:disabled) {
      border-top: 1px solid var(--aim-dark);
      border-left: 1px solid var(--aim-dark);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: none;
    }

    .aim-btn:disabled {
      opacity: 0.5;
      cursor: default;
    }

    .aim-btn.primary {
      font-weight: bold;
      outline: 1px solid var(--aim-dark);
    }

    .aim-btn-sm {
      padding: 1px 6px;
      font-size: 10px;
    }

    .aim-input,
    .aim-select,
    .aim-textarea {
      width: 100%;
      padding: 3px 5px;
      font-family: inherit;
      font-size: 11px;
      background: var(--aim-input-bg);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: inset 1px 1px 0 var(--aim-dark);
      outline: none;
    }

    .aim-textarea {
      resize: vertical;
      min-height: 70px;
      font-family: Consolas, "Courier New", monospace;
      font-size: 11px;
    }

    .aim-field {
      margin-bottom: 8px;
    }

    .aim-field label {
      display: block;
      margin-bottom: 3px;
      font-weight: bold;
      font-size: 11px;
    }

    .aim-check-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0;
      cursor: pointer;
    }

    .aim-fieldset {
      border: 1px solid var(--aim-shadow);
      box-shadow: 1px 1px 0 var(--aim-light);
      padding: 6px 8px;
      margin: 0 0 8px 0;
    }

    .aim-fieldset legend {
      padding: 0 4px;
      font-weight: bold;
      font-size: 11px;
    }

    /* Context Menu */
    .aim-context-menu {
      pointer-events: auto;
      position: fixed;
      min-width: 185px;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 1px solid var(--aim-light);
      border-left: 1px solid var(--aim-light);
      border-right: 1px solid var(--aim-dark);
      border-bottom: 1px solid var(--aim-dark);
      box-shadow: inset 1px 1px 0 var(--aim-mid-light), inset -1px -1px 0 var(--aim-shadow), 2px 3px 10px rgba(0, 0, 0, 0.35);
      padding: 2px;
      z-index: 2147483500;
    }

    /* Floating Tray / Minimized Dock */
    .aim-tray-btn {
      pointer-events: auto;
      position: fixed;
      right: 14px;
      bottom: 14px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px 4px 7px;
      background: var(--aim-face);
      color: var(--aim-text);
      border-top: 2px solid var(--aim-light);
      border-left: 2px solid var(--aim-light);
      border-right: 2px solid var(--aim-dark);
      border-bottom: 2px solid var(--aim-dark);
      box-shadow: 2px 3px 10px rgba(0, 0, 0, 0.35);
      font-family: inherit;
      font-size: 11px;
      font-weight: bold;
      cursor: pointer;
      z-index: 2147483100;
    }

    .aim-tray-btn:hover {
      background: var(--aim-face-alt);
    }

    .aim-tray-badge {
      background: #1d7f2a;
      color: #ffffff;
      border-radius: 8px;
      padding: 0 5px;
      font-size: 10px;
      line-height: 15px;
    }

    /* Dialogs & Child Windows (IM Comment Viewer, Thread Chat, Info, Prefs, etc.) */
    .aim-dialog-content {
      padding: 8px 10px;
      overflow-y: auto;
      flex: 1;
      min-height: 0;
      user-select: text;
    }

    .aim-dialog-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      padding: 6px 10px 8px 10px;
      border-top: 1px solid var(--aim-shadow);
      box-shadow: inset 0 1px 0 var(--aim-light);
      flex-shrink: 0;
    }

    .aim-dialog-error {
      color: #b00020;
      font-size: 10.5px;
      margin-top: 4px;
      min-height: 14px;
    }

    .aim-root.theme-dark .aim-dialog-error {
      color: #ff8a8a;
    }

    /* IM Comment Viewer & Thread Chat */
    .aim-im-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 8px;
      background: var(--aim-face-alt);
      border-bottom: 1px solid var(--aim-shadow);
      font-size: 10.5px;
      flex-shrink: 0;
    }

    .aim-im-log {
      flex: 1;
      min-height: 180px;
      overflow-y: auto;
      background: var(--aim-list-bg);
      color: var(--aim-text);
      margin: 6px 8px;
      padding: 8px;
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: inset 1px 1px 0 var(--aim-dark);
      user-select: text;
      font-family: "Times New Roman", Georgia, Tahoma, serif;
      font-size: 13px;
      line-height: 1.42;
    }

    .aim-im-msg {
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px dotted rgba(128, 128, 128, 0.35);
    }

    .aim-im-msg:last-child {
      border-bottom: none;
      margin-bottom: 0;
    }

    .aim-im-meta {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 3px;
      font-family: Tahoma, Verdana, sans-serif;
      font-size: 11px;
    }

    .aim-im-sender {
      font-weight: bold;
      color: var(--aim-im-buddy);
    }

    .aim-im-time {
      color: var(--aim-text-muted);
      font-size: 10px;
    }

    .aim-im-body p {
      margin: 4px 0;
    }

    .aim-im-body pre,
    .aim-im-body code {
      font-family: Consolas, "Courier New", monospace;
      font-size: 11px;
      background: rgba(128, 128, 128, 0.14);
      padding: 1px 3px;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .aim-im-body a {
      color: var(--aim-link);
    }

    .aim-im-msg-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 5px;
      font-family: Tahoma, Verdana, sans-serif;
      font-size: 10px;
    }

    .aim-link-btn {
      background: none;
      border: none;
      padding: 0;
      color: var(--aim-link);
      text-decoration: underline;
      cursor: pointer;
      font-family: inherit;
      font-size: inherit;
    }

    /* Thread Chat Split Layout */
    .aim-chat-split {
      display: flex;
      flex: 1;
      min-height: 0;
      gap: 6px;
      padding: 6px 8px;
    }

    .aim-chat-split .aim-im-log {
      margin: 0;
    }

    .aim-chat-roster {
      width: 132px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      background: var(--aim-list-bg);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: inset 1px 1px 0 var(--aim-dark);
      overflow-y: auto;
      padding: 3px;
    }

    .aim-chat-roster-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 4px;
      font-size: 11px;
      cursor: pointer;
    }

    .aim-chat-roster-item:hover {
      background: var(--aim-list-hover);
    }

    .aim-chat-roster-item.active {
      background: var(--aim-sel-bg);
      color: var(--aim-sel-text);
    }

    .aim-chat-composer {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 0 8px 6px 8px;
      flex-shrink: 0;
    }

    .aim-chat-note {
      padding: 0 8px 4px 8px;
      font-size: 10px;
      color: var(--aim-text-muted);
      flex-shrink: 0;
    }

    /* Listboxes inside dialogs (Thread Commenters, Find Buddy, Block List, Thread Stats) */
    .aim-listbox {
      max-height: 170px;
      overflow-y: auto;
      background: var(--aim-list-bg);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      box-shadow: inset 1px 1px 0 var(--aim-dark);
      padding: 2px;
    }

    .aim-list-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 3px 5px;
      font-size: 11px;
      border-bottom: 1px dotted rgba(128, 128, 128, 0.22);
    }

    .aim-list-item:last-child {
      border-bottom: none;
    }

    .aim-list-item:hover {
      background: var(--aim-list-hover);
    }

    /* Buddy Info Table */
    .aim-info-grid {
      display: grid;
      grid-template-columns: 88px 1fr;
      gap: 4px 8px;
      font-size: 11px;
      margin-bottom: 8px;
    }

    .aim-info-k {
      font-weight: bold;
      color: var(--aim-text-muted);
    }

    .aim-info-bio {
      background: var(--aim-list-bg);
      border-top: 1px solid var(--aim-shadow);
      border-left: 1px solid var(--aim-shadow);
      border-right: 1px solid var(--aim-light);
      border-bottom: 1px solid var(--aim-light);
      padding: 5px 6px;
      max-height: 92px;
      overflow-y: auto;
      font-size: 11px;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .aim-kbd {
      display: inline-block;
      padding: 0 4px;
      font-family: Consolas, monospace;
      font-size: 10px;
      background: var(--aim-face-alt);
      border: 1px solid var(--aim-shadow);
      border-radius: 2px;
    }

    .aim-about-hero {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px;
      background: var(--aim-banner-bg);
      color: #ffffff;
      border: 1px solid var(--aim-banner-border);
      margin-bottom: 10px;
    }

    .aim-about-logo-btn {
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      transition: transform 0.12s ease;
    }

    .aim-about-logo-btn:hover {
      transform: scale(1.06);
    }
  `;
})(globalThis);
