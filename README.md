# Quick Notes — Per-Page Notepad

A Manifest V3 browser extension for Chrome/Edge. Click the toolbar icon on
any page to jot a short note. The note is saved against that page's URL and
reappears automatically the next time you visit it — handy for leaving
yourself reminders on a job listing, a recipe, a half-read article, or a
product page you're comparing.

A small green dot on the toolbar icon tells you, without even opening the
popup, whether the page you're currently looking at already has a note.

## Why this extension

Browser bookmarks save *that* a page mattered; they don't save *why*. This
fixes that — the note lives with the page, not in a separate list you have
to maintain.

## Features (mapped to assignment requirements)

| Requirement | How it's met |
|---|---|
| **Manifest V3 file** | `manifest.json` — declares name, version, an `action` popup, and a `background` service worker |
| **Popup interface** | `popup.html` + `popup.css` — a styled "sticky note" card |
| **Storage API** | `popup.js` reads/writes `chrome.storage.local`, keyed by normalized page URL |
| **Extension capability** | `background.js` — a service worker that listens for `chrome.tabs.onActivated` / `onUpdated` and updates a per-tab toolbar badge |

## File structure

```
quick-notes-extension/
├── manifest.json     # Extension configuration (MV3)
├── popup.html         # Popup markup
├── popup.css           # Popup styling (sticky-note visual design)
├── popup.js            # Popup logic: load/save/clear the active page's note
├── background.js      # Service worker: keeps the toolbar badge in sync
└── icons/              # Toolbar icon, 16/48/128px
```

## How it works

1. **Popup (`popup.html` / `popup.js`)** — runs only while the popup is
   open. On open, it asks `chrome.tabs` for the active tab's URL, normalizes
   it to a storage key (dropping query strings/hashes so the note follows
   the page, not the exact link clicked), and loads any existing note from
   `chrome.storage.local`. Save/Clear write straight back to storage.
2. **Background service worker (`background.js`)** — runs independently of
   any open popup. It listens for tab-switch and tab-navigation events,
   checks storage for a note matching the new active URL, and sets a
   per-tab badge (●) on the toolbar icon if one exists. This is the part
   that demonstrates a privileged, persistent execution context distinct
   from the popup.
3. **Shared logic, duplicated on purpose** — both files need a tiny
   helper that turns a tab URL into a storage key (dropping query
   strings/hashes so the note follows the page, not the exact link
   clicked). Since the popup and the service worker are separate JS
   contexts that don't share memory or modules, that ~6-line function is
   simply copied into both `popup.js` and `background.js` rather than
   pulled from a shared file.

## Permissions requested, and why

| Permission | Why it's needed |
|---|---|
| `storage` | To persist notes across browser sessions via `chrome.storage.local` |
| `tabs` | To read the active tab's URL from the **background service worker** when it reacts automatically to tab-switch/navigation events. `activeTab` alone wasn't enough here because it only grants URL access for the specific gesture that invoked it (e.g. clicking the icon) — not for a background listener reacting to every tab change on its own. |

No host permissions, no content-script injection, and no access to page
content are requested — the extension only ever needs to know *which URL*
a tab is on, never what's inside the page.

## Installing / testing locally

1. Clone or download this repository.
2. Open `chrome://extensions` (or `edge://extensions`) in your browser.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `quick-notes-extension` folder.
5. Visit any page, click the toolbar icon, and write a note.
6. Navigate away and back — the note (and the toolbar badge) should
   reappear.

## Known limitations / possible next steps

- Notes are stored in `chrome.storage.local`, so they stay on the device
  they were written on. Switching to `chrome.storage.sync` would sync
  small notes across a signed-in user's browsers, at the cost of a much
  smaller storage quota.
- The badge only reflects the *active* tab, by design — checking every
  open tab on every storage write would be unnecessary overhead for a
  feature whose only job is "tell me about the page I'm looking at right
  now."
