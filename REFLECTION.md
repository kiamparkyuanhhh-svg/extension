# Reflection

My extension, Quick Notes, solves a small but real problem: bookmarks tell
you a page mattered, but not why, so I built a way to leave myself a short
note tied directly to a specific URL, which reappears automatically the
next time I visit that page. It uses `chrome.storage.local` to persist
notes across browser sessions, keyed by a normalized version of the page
URL, and a background service worker (listening for `chrome.tabs.onActivated`
and `onUpdated`) to keep a small badge on the toolbar icon in sync with
whether the current page has a saved note — the privileged, event-driven
capability the assignment asked for beyond the popup itself. The extension
only requests the `storage` and `tabs` permissions, since reading a tab's
URL from a background listener (rather than only on the gesture that opens
the popup) requires `tabs` rather than the narrower `activeTab`. The part
I learned the most from was realizing the popup and the service worker are
genuinely separate JavaScript contexts that don't share memory or state,
which is why URL-normalization logic had to be duplicated as a small,
pure function inside both `popup.js` and `background.js` rather than
written once and assumed to be available everywhere, and why anything
that matters has to be written to `chrome.storage` instead of kept as
an in-memory variable, since the popup is destroyed every time it
closes.
