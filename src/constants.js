(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  HNAIM.VERSION = '1.0.0';
  HNAIM.STORAGE_KEY_DATA = 'hnaim_data_v1';
  HNAIM.STORAGE_KEY_WINDOW = 'hnaim_window_v1';

  HNAIM.DEFAULT_GROUPS = [
    { id: 'buddies', name: 'Buddies', collapsed: false }
  ];

  HNAIM.STARTER_BUDDIES = [
    { username: 'dang', groupId: 'buddies', note: 'Hacker News moderator' },
    { username: 'pg', groupId: 'buddies', note: 'Paul Graham' },
    { username: 'tptacek', groupId: 'buddies', note: 'Security & systems' },
    { username: 'patio11', groupId: 'buddies', note: 'Patrick McKenzie' },
    { username: 'simonw', groupId: 'buddies', note: 'Datasette / Django / AI' }
  ];

  HNAIM.SUGGESTED_BUDDIES = [
    { username: 'dang', note: 'HN Moderator' },
    { username: 'pg', note: 'Paul Graham' },
    { username: 'tptacek', note: 'Thomas Ptacek (Security / Fly.io)' },
    { username: 'patio11', note: 'Patrick McKenzie (Bits About Money)' },
    { username: 'simonw', note: 'Simon Willison (Datasette / AI)' },
    { username: 'jacquesm', note: 'Jacques Mattheij' },
    { username: 'danso', note: 'Dan Nguyen' },
    { username: 'antirez', note: 'Salvatore Sanfilippo (Redis)' },
    { username: 'geohot', note: 'George Hotz' },
    { username: 'nostrademons', note: 'Long-time HN contributor' }
  ];

  HNAIM.DEFAULT_AWAY_PRESETS = [
    { id: 'reading', title: 'Reading HN', message: 'Reading Hacker News — BRB.' },
    { id: 'rabbit', title: 'Rabbit Hole', message: 'Deep in a 500-comment HN thread.' },
    { id: 'coding', title: 'Coding', message: 'Heads down coding — do not disturb.' },
    { id: 'afk', title: 'AFK', message: 'I am away from my computer right now.' }
  ];

  HNAIM.DEFAULT_PREFS = {
    theme: 'classic', // 'classic' | 'xp' | 'dark'
    compact: false,
    soundsEnabled: true,
    soundVolume: 0.35,
    smoothScroll: true,
    autoExpandCollapsed: true,
    highlightAllOnPage: false,
    highlightStyle: 'classic', // 'classic' | 'subtle'
    showInlineAddButton: true,
    showOfflineGroup: true,
    showCommentCounts: true,
    showOpBadge: true,
    sortOrder: 'manual', // 'manual' | 'alpha' | 'comments'
    onlyOnThreads: false,
    screenName: '',
    profileBio: 'Following favorite commenters on Hacker News.'
  };

  HNAIM.DEFAULT_WINDOW_STATE = {
    x: null, // null = dock to right side
    y: 44,
    width: 236,
    height: 492,
    minimized: false,
    hidden: false,
    rolledUp: false,
    offlineCollapsed: false,
    activeTab: 'online' // 'online' | 'setup'
  };

  // Classic crisp inline SVGs (zero external assets required)
  HNAIM.ICONS = {
    hnmLogo: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle cx="9.2" cy="7.2" r="3.4" fill="#ffd800" stroke="#0b2868" stroke-width="1.35"/>
      <path d="M3.2 19.6 C3.2 14.3 5.8 11.8 9.2 11.8 C12.6 11.8 15.2 14.3 15.2 19.6 Z" fill="#ffd800" stroke="#0b2868" stroke-width="1.35" stroke-linejoin="round"/>
      <rect x="13.2" y="3.2" width="8.6" height="6.8" rx="1.8" fill="#ff6600" stroke="#ffffff" stroke-width="1.1"/>
      <polygon points="14.8,9.8 14.2,12.4 17.4,9.8" fill="#ff6600"/>
      <path d="M15.6 5.0 L17.5 6.8 L19.4 5.0 M17.5 6.8 L17.5 8.6" stroke="#ffffff" stroke-width="1.25" stroke-linecap="round" fill="none"/>
    </svg>`,

    hnmLogoLarge: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="4" fill="#18479e" stroke="#0a246a" stroke-width="2"/>
      <rect x="4" y="4" width="40" height="40" rx="2" fill="url(#hnmLogoGrad)"/>
      <defs>
        <linearGradient id="hnmLogoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3c7be0"/>
          <stop offset="100%" stop-color="#0d2c75"/>
        </linearGradient>
      </defs>
      <circle cx="19" cy="17" r="6.2" fill="#ffd800" stroke="#0a1f52" stroke-width="1.8"/>
      <path d="M8.5 39.5 C8.5 29.8 13.0 25.2 19.0 25.2 C25.0 25.2 29.5 29.8 29.5 39.5 Z" fill="#ffd800" stroke="#0a1f52" stroke-width="1.8" stroke-linejoin="round"/>
      <rect x="25.5" y="7.5" width="16.5" height="14" rx="2.5" fill="#ff6600" stroke="#ffffff" stroke-width="1.5"/>
      <polygon points="29,21.5 27,26.2 33.8,21.5" fill="#ff6600" stroke="#ffffff" stroke-width="1.1" stroke-linejoin="round"/>
      <text x="33.8" y="18.2" text-anchor="middle" fill="#ffffff" font-family="Verdana,Arial,sans-serif" font-weight="bold" font-size="11">Y</text>
    </svg>`,

    doorOnline: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <rect x="2" y="1.5" width="9" height="13" fill="#fff7cc" stroke="#8a6d1a" stroke-width="1"/>
      <polygon points="3,2.5 8.5,3.8 8.5,12.2 3,13.5" fill="#ffd800" stroke="#8a6d1a" stroke-width="0.9"/>
      <circle cx="7" cy="8.2" r="0.9" fill="#5c4200"/>
      <circle cx="12.8" cy="11.8" r="2.6" fill="#2db83d" stroke="#145c1d" stroke-width="0.9"/>
    </svg>`,

    doorOffline: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <rect x="3" y="2" width="8.5" height="12" fill="#d8d4cc" stroke="#7f7f7f" stroke-width="1"/>
      <circle cx="9.6" cy="8.2" r="0.9" fill="#6e6e6e"/>
    </svg>`,

    awayNote: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M2 2 H14 V11 L11 14 H2 Z" fill="#fff37a" stroke="#997a00" stroke-width="1"/>
      <path d="M11 11 H14 L11 14 Z" fill="#e6c840" stroke="#997a00" stroke-width="0.8"/>
      <line x1="4" y1="5.5" x2="11.5" y2="5.5" stroke="#8a6d00" stroke-width="1"/>
      <line x1="4" y1="8.2" x2="10" y2="8.2" stroke="#8a6d00" stroke-width="1"/>
    </svg>`,

    imBubble: `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <rect x="2" y="3" width="16" height="11" rx="2" fill="#fff7cc" stroke="#0b2868" stroke-width="1.3"/>
      <polygon points="5,14 5,18 9.5,14" fill="#fff7cc" stroke="#0b2868" stroke-width="1.2" stroke-linejoin="round"/>
      <line x1="5" y1="6.8" x2="15" y2="6.8" stroke="#18479e" stroke-width="1.4"/>
      <line x1="5" y1="10" x2="12.5" y2="10" stroke="#cc2200" stroke-width="1.4"/>
    </svg>`,

    buddyInfo: `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="#2a67d4" stroke="#0a246a" stroke-width="1.3"/>
      <circle cx="10" cy="6.2" r="1.4" fill="#ffffff"/>
      <rect x="8.8" y="9" width="2.4" height="6" rx="0.6" fill="#ffffff"/>
    </svg>`,

    chatRoom: `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <rect x="1.5" y="2.5" width="11.5" height="8" rx="1.5" fill="#d9ecff" stroke="#0b2868" stroke-width="1.2"/>
      <rect x="7" y="8" width="11.5" height="8.5" rx="1.5" fill="#ffe89e" stroke="#7a5400" stroke-width="1.2"/>
      <line x1="9.2" y1="11.2" x2="16.2" y2="11.2" stroke="#7a5400" stroke-width="1.2"/>
      <line x1="9.2" y1="13.8" x2="14.2" y2="13.8" stroke="#7a5400" stroke-width="1.2"/>
    </svg>`,

    addBuddy: `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="8" cy="6.5" r="3.2" fill="#ffd800" stroke="#0b2868" stroke-width="1.2"/>
      <path d="M2.5 16.5 C2.5 12.6 5.2 11 8 11 C10.8 11 13.5 12.6 13.5 16.5 Z" fill="#3a7ae0" stroke="#0b2868" stroke-width="1.2"/>
      <circle cx="15.2" cy="13.8" r="4" fill="#2db83d" stroke="#0f5a18" stroke-width="1.1"/>
      <line x1="15.2" y1="11.6" x2="15.2" y2="16" stroke="#ffffff" stroke-width="1.6"/>
      <line x1="13" y1="13.8" x2="17.4" y2="13.8" stroke="#ffffff" stroke-width="1.6"/>
    </svg>`,

    nextJump: `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="#ff781f" stroke="#7a2c00" stroke-width="1.2"/>
      <polygon points="8,5.8 14.8,10 8,14.2" fill="#ffffff"/>
    </svg>`,

    soundOn: `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <polygon points="2,6 5.5,6 9,3 9,13 5.5,10 2,10" fill="currentColor"/>
      <path d="M11 5.2 C12.4 6.5 12.4 9.5 11 10.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M12.8 3.5 C15 5.8 15 10.2 12.8 12.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`,

    soundOff: `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <polygon points="2,6 5.5,6 9,3 9,13 5.5,10 2,10" fill="currentColor" opacity="0.6"/>
      <line x1="11" y1="5.5" x2="14.5" y2="10.5" stroke="#c00" stroke-width="1.5"/>
      <line x1="14.5" y1="5.5" x2="11" y2="10.5" stroke="#c00" stroke-width="1.5"/>
    </svg>`,

    groupFolder: `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M1.5 3.5 H6 L7.5 5 H14.5 V13 H1.5 Z" fill="#f3d26b" stroke="#8a6c16" stroke-width="1"/>
    </svg>`
  };
})(globalThis);
