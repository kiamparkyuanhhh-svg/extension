/**
 * background.js
 * -------------
 * Execution context: the SERVICE WORKER (background script). This is the
 * "Extension Capability" requirement for this assignment — it has no DOM,
 * no popup UI, and isn't tied to any single tab. Chrome starts it on
 * relevant browser events and lets it go idle in between, so it must
 * re-derive state from chrome.storage each time rather than keeping
 * anything important only in memory.
 *
 * What it reacts to:
 *   - chrome.tabs.onActivated   → user switched to a different tab
 *   - chrome.tabs.onUpdated     → the active tab finished loading a new URL
 *   - a runtime message from popup.js right after a save/clear
 *
 * What it does in response:
 *   - Looks up whether the relevant page has a saved note in
 *     chrome.storage.local, then sets (or clears) a small badge dot on
 *     the toolbar icon for that specific tab, so the user can tell at a
 *     glance — without opening the popup — whether they left themselves
 *     a note on the page they're looking at.
 *
 * Why "tabs" permission is requested: reading tab.url inside these event
 * listeners (for tabs the user hasn't just clicked the extension icon on)
 * requires the broader "tabs" permission — "activeTab" alone only grants
 * URL access for the specific click that invoked it, not for background
 * listeners reacting automatically to every tab switch.
 */

const BADGE_COLOR = "#4f7965"; // matches --accent in popup.css

/**
 * Turns a tab URL into a stable storage key — same logic as the copy in
 * popup.js. Duplicated rather than shared: the popup and this service
 * worker are separate JS contexts with no shared module system here, so
 * keeping one small pure function in each file is simpler than wiring up
 * importScripts() for a single 6-line helper.
 */
function normalizeUrlToKey(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return `note::${parsed.origin}${parsed.pathname}`;
  } catch (err) {
    return `note::${url}`;
  }
}

chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, (tab) => updateBadgeForTab(tab));
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Only recheck once the tab has settled on its (possibly new) URL,
  // rather than on every intermediate loading event.
  if (changeInfo.status === "complete") {
    updateBadgeForTab(tab);
  }
});

// popup.js sends this right after saving/clearing, so the badge updates
// instantly instead of waiting for the next tab event.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "note-updated" && sender.tab?.id != null) {
    updateBadgeForTab(sender.tab);
  }
});

/**
 * Checks storage for a note matching this tab's URL and sets/clears the
 * badge accordingly, scoped to that one tab via { tabId }.
 */
function updateBadgeForTab(tab) {
  if (!tab || tab.id == null) return;

  const key = normalizeUrlToKey(tab.url);
  if (!key) {
    chrome.action.setBadgeText({ text: "", tabId: tab.id });
    return;
  }

  chrome.storage.local.get(key, (result) => {
    const note = result[key];
    const hasNote = Boolean(note && note.text && note.text.trim());

    chrome.action.setBadgeText({ text: hasNote ? "●" : "", tabId: tab.id });
    if (hasNote) {
      chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR, tabId: tab.id });
    }
  });
}
