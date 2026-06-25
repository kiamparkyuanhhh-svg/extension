/**
 * popup.js
 * --------
 * Execution context: the POPUP document (popup.html). This runs only
 * while the popup is open and has access to the DOM of popup.html plus
 * the chrome.* extension APIs available to extension pages (storage,
 * tabs, runtime). It does NOT have access to the active web page's DOM —
 * that would require a content script, which this extension intentionally
 * doesn't use, since all it needs is the tab's URL (via the "tabs"
 * permission), not the page's contents.
 *
 * Responsibilities:
 *   1. Figure out which tab/page the popup was opened on.
 *   2. Load any note already saved for that page from chrome.storage.local
 *      and show it in the textarea.
 *   3. Save / clear the note on button click, and reflect that back to
 *      the user with a small status message.
 *   4. Tell the background service worker a note changed, so it can
 *      refresh the toolbar badge immediately instead of waiting for the
 *      next tab-switch event.
 */

/**
 * Turns a tab URL into a stable storage key (drops query string/hash so
 * the note follows the page, not the exact link clicked). This same tiny
 * function also lives in background.js — the popup and the service
 * worker are separate JS contexts that don't share code automatically,
 * so rather than add an extra shared file, it's just duplicated here.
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

/** Short, human-readable label for the popup's site tag. */
function getDisplayDomain(url) {
  if (!url) return "this page";
  try {
    return new URL(url).hostname || url;
  } catch (err) {
    return url;
  }
}

const textarea = document.getElementById("note-text");
const saveBtn = document.getElementById("save-btn");
const clearBtn = document.getElementById("clear-btn");
const statusLabel = document.getElementById("status-label");
const charCount = document.getElementById("char-count");
const domainLabel = document.getElementById("site-domain");
const statusDot = document.getElementById("status-dot");

const MAX_LENGTH = 2000;

// Filled in once we know which tab/page this popup belongs to.
let storageKey = null;
let statusTimeoutId = null;

init();

async function init() {
  const tab = await getActiveTab();

  if (!tab || !tab.url) {
    // Happens on some internal browser pages where no usable URL is
    // exposed. Disable the UI instead of pretending notes would work.
    domainLabel.textContent = "unsupported page";
    textarea.placeholder = "Notes aren't available on this page.";
    textarea.disabled = true;
    saveBtn.disabled = true;
    clearBtn.disabled = true;
    return;
  }

  storageKey = normalizeUrlToKey(tab.url);
  domainLabel.textContent = getDisplayDomain(tab.url);

  const existing = await readNote(storageKey);
  if (existing) {
    textarea.value = existing.text;
    setHasNote(true);
  }
  updateCharCount();
  textarea.focus();
}

/** Wraps chrome.tabs.query in a Promise for use with async/await. */
function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs && tabs[0]);
    });
  });
}

/** Reads { text, savedAt } for a given storage key, or null if unset. */
function readNote(key) {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (result) => {
      resolve(result[key] || null);
    });
  });
}

function updateCharCount() {
  charCount.textContent = `${textarea.value.length} / ${MAX_LENGTH}`;
}

function setHasNote(hasNote) {
  statusDot.classList.toggle("has-note", hasNote);
}

function showStatus(message) {
  clearTimeout(statusTimeoutId);
  statusLabel.textContent = message;
  statusLabel.classList.add("visible");
  statusTimeoutId = setTimeout(() => {
    statusLabel.classList.remove("visible");
  }, 1400);
}

/** Tells the background worker "a note changed" so it can recheck the
 * badge for whichever tab this note belongs to, right now, rather than
 * waiting for the next tab-activated/updated event to fire. */
function notifyBackground() {
  chrome.runtime.sendMessage({ type: "note-updated", key: storageKey });
}

textarea.addEventListener("input", updateCharCount);

saveBtn.addEventListener("click", () => {
  if (!storageKey) return;

  const text = textarea.value.trim();

  if (!text) {
    // Saving an empty note is the same as clearing it — keeps storage tidy
    // and avoids confusing "saved" feedback for nothing.
    clearBtn.click();
    return;
  }

  const record = { text, savedAt: Date.now() };
  chrome.storage.local.set({ [storageKey]: record }, () => {
    setHasNote(true);
    showStatus("Saved ✓");
    notifyBackground();
  });
});

clearBtn.addEventListener("click", () => {
  if (!storageKey) return;

  chrome.storage.local.remove(storageKey, () => {
    textarea.value = "";
    updateCharCount();
    setHasNote(false);
    showStatus("Cleared");
    notifyBackground();
  });
});

// Save with Ctrl/Cmd+Enter as a quick keyboard shortcut, in addition to
// the visible Save button (kept as the primary, discoverable action).
textarea.addEventListener("keydown", (event) => {
  const isSaveShortcut = (event.metaKey || event.ctrlKey) && event.key === "Enter";
  if (isSaveShortcut) {
    event.preventDefault();
    saveBtn.click();
  }
});
