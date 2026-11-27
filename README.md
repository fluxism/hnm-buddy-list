# HNM — Hacker News Buddy List

A classic 90s desktop-messenger-styled **Buddy List** overlay Chrome Extension (Manifest V3) for [Hacker News](https://news.ycombinator.com).

- **Offline buddies** are the Hacker News usernames you follow.
- **Online buddies** are followed users who have comments on the currently open HN thread.
- **Double-click** an online buddy to smoothly jump to and highlight their next comment (cycling `1 → 2 → … → N → 1` and automatically expanding collapsed comment subtrees).

---

## Screenshots

### Classic 98 Buddy List Overlay & Double-Click Comment Highlight
Docked on the side of Hacker News in an isolated Shadow DOM (draggable anywhere on screen, resizable, roll-up shade, minimize to dock). Double-clicking `dang` jumps straight to their comment with an inline `◀ Prev / Next ▶` jump banner.

![HNM Classic 98 Buddy List Overlay on Hacker News](docs/screenshots/01-hnm-classic-overlay.png)

### Functional Menus (`My HNM`, `People`, `Help`) & Away Mode
Every menu item and cascading submenu is functional — including Profile, Preferences, Themes, Away Messages (mutes chimes with an `"I'm Back"` strip), `.blt` / JSON Import & Export, and Thread Refresh.

![HNM Menus and Away Mode on Hacker News](docs/screenshots/02-hnm-menus-and-away.png)

### Thread Buddy Chat & IM-Style Comment Viewer
Read all comments from a single buddy in an IM-style transcript window, or open **HNM Thread Chat** to read all online followed buddies' comments interleaved with a buddy filter roster and a **Draft on HN** bar that feeds directly into Hacker News's comment box.

![HNM Thread Chat and Comment Viewer Windows](docs/screenshots/03-hnm-thread-chat.png)

### Midnight Dark Mode, Page Highlights & Blocked Users
Switch between **Classic 98**, **Luna Express (XP)**, and **Midnight HNM (Dark)** themes, toggle page-wide `HNM` badges + gold left borders on followed buddies' comments, and collapse muted users behind a reversible `[HNM Blocked]` bar.

![HNM Midnight Dark Mode with Page Highlights and Blocked User Bar](docs/screenshots/04-hnm-dark-mode.png)

---

## How "Chat" Works

**HNM Thread Chat** is a local, Hacker-News-native comment stream (there is **no** third-party chat server or real-time P2P backend — the extension runs 100% locally in your browser on `news.ycombinator.com`).

- **Reading**: It gathers every comment made by your currently online followed buddies in the open HN thread, displays them in a color-coded chat-room log (sortable by *Thread order* or *Chronological*), and gives you a right-hand **Buddy Roster** to filter by person.
- **Navigating & Replying**: Every message includes a one-click **Jump to comment** button and a **Reply on HN** link.
- **Drafting to HN**: The bottom **Draft on HN** input inserts your text directly into Hacker News's own top-level comment box on the page and focuses it so you can review and post natively via HN.

---

## Complete Feature & Menu Breakdown

### `My HNM` Menu
- **Edit Profile / Screen Name…**: Customize the title-bar screen name (auto-detects your logged-in HN username from `#me` by default) and bio.
- **Edit Options ▶**
  - **Edit Preferences…**: Smooth scrolling, auto-expand collapsed threads, highlight styles, inline `[+HNM]` hover buttons, sort order (*Manual*, *Most Comments*, *A–Z*), show/hide Offline group, show/hide `(OP)` badges, thread-only mode.
  - **Sound Settings…**: Synthesized Web Audio chimes (*Door Open*, *IM Chime*, *Door Slam* — zero external audio files) with volume slider and live test buttons.
  - **Appearance & Theme…**: *Classic 98*, *Luna Express (XP)*, *Midnight HNM (Dark)*, and Compact row density.
  - **Reset Window Position & Size**: Snaps the Buddy List back to its default right-side overlay position.
- **Away Message ▶**: Toggle Focus/DND mute mode, pick a preset, or create/edit/delete custom Away Messages.
- **Import / Export Buddy List ▶**: Export or import your groups & buddies in classic plain-text `.blt` Buddy List format, full `.json` backup, or newline/comma-separated HN usernames.
- **Scan / Refresh Thread**: Immediately re-scans the HN comment tree.
- **Sign Off (Hide Window)**: Hides the Buddy List behind a compact floating dock button (click to sign back on).

### `People` Menu
- **Add Buddy…**: Add HN usernames or profile URLs manually, or pick from a live searchable list of **Active Commenters in the Open Thread** sorted by comment count.
- **Add Group… / Remove Selected**: Organize buddies into custom groups (also editable with `↑` / `↓` reordering in the **List Setup** tab).
- **Jump to Next / Previous Comment & Cycle All Online Buddies**: Step through a single buddy's comments or walk across every online buddy's comments in thread order.
- **View Buddy Comments (IM)…**: Single-buddy IM-style comment transcript window with sanitized formatting, permalinks, jump links, and HN reply links.
- **Open Thread Buddy Chat…**: All online buddies' comments in one room view with roster filtering and a **Draft on HN** bar.
- **Get Buddy Info…**: Fetches live same-origin Hacker News profile info (karma, join date, bio) plus an editable personal note for that buddy.
- **Find a Buddy in Thread… / Filter Buddy List**: Search across followed buddies and everyone commenting in the thread.
- **Highlight Online Buddies on Page**: Adds gold left borders and `HNM` badges next to every followed buddy's comments.
- **Block / Mute HN Users…**: Collapses comments by blocked usernames into a clean `[HNM Blocked: username] show comment` placeholder.

### `Help` Menu
- **HNM Help & Shortcuts…**: Quick guide and keyboard shortcut reference.
- **Suggested HN Buddies…**: Optional picker to follow well-known HN contributors.
- **HN Thread Statistics…**: Total comments, unique authors, online buddy counts, and top 15 commenters in the thread with one-click `+ Buddy` and `Jump`.
- **About HNM…**: Version info and interactive HNM logo chime.

---

## Install in Chrome (Unpacked)

1. Open `chrome://extensions/` in Google Chrome.
2. Enable **Developer mode** (top-right switch).
3. Click **Load unpacked** and select the cloned repository folder.
4. Visit any thread on `https://news.ycombinator.com/item?id=...`!

Buddy lists sync automatically across open HN tabs via `chrome.storage.sync`, and the extension toolbar icon shows a live badge count of online buddies in the active thread alongside a quick-add popup.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Double-click` online buddy | Jump to their next comment |
| `Enter` / `Shift+Enter` (on list) | Next / previous comment for selected buddy |
| `Alt+M` | Show / hide the HNM Buddy List window |
| `Alt+N` / `Alt+P` | Jump to next / previous buddy comment |
| `Esc` | Close open menu or topmost dialog |

---

## Testing

```bash
# Unit tests (manifest, syntax, state mutations, .blt/JSON import/export)
node tests/unit.test.mjs

# End-to-end Playwright Chromium suite + unpacked MV3 extension verification
node tests/e2e-playwright.mjs
```
