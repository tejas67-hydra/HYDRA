const HYDRA_ORIGIN = "https://tejas67-hydra.github.io";
const HYDRA_PATH = "/HYDRA/";
const REVIEW_TTL_MS = 5 * 60 * 1000;

function isHydraSender(sender) {
  try {
    const url = new URL(sender.url || "");
    return url.origin === HYDRA_ORIGIN && url.pathname.startsWith(HYDRA_PATH);
  } catch {
    return false;
  }
}

function isReviewSender(sender) {
  try {
    const url = new URL(sender.url || "");
    return url.protocol === "chrome-extension:" &&
      url.host === chrome.runtime.id &&
      url.pathname === "/review.html";
  } catch {
    return false;
  }
}

async function getPendingAction(id) {
  if (typeof id !== "string") throw new Error("Invalid browser-action request.");
  const stored = await chrome.storage.session.get(id);
  const action = stored[id];
  if (!action || Date.now() - action.createdAt > REVIEW_TTL_MS) {
    throw new Error("This confirmation expired. Request a new draft from HYDRA.");
  }
  return action;
}

async function getAuthorizedTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const url = new URL(tab.url || "");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Only an already-open HTTP or HTTPS website can be edited.");
  }
  const originPattern = `${url.origin}/*`;
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) throw new Error("Grant access to this website in the confirmation page first.");
  return tab;
}

async function sendToTab(tabId, message) {
  return chrome.tabs.sendMessage(tabId, message);
}

async function discoverFields(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["page-agent.js"] });
  const response = await sendToTab(tabId, { type: "HYDRA_DISCOVER_FIELDS" });
  if (!response || !response.ok) throw new Error("Could not inspect text fields on that page.");
  return response.fields;
}

async function fillField(tabId, index, text) {
  const tab = await getAuthorizedTab(tabId);
  await chrome.tabs.update(tab.id, { active: true });
  if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
  await chrome.scripting.executeScript({ target: { tabId }, files: ["page-agent.js"] });
  const response = await sendToTab(tabId, { type: "HYDRA_FILL_FIELD", index, text });
  if (!response || !response.ok) throw new Error(response && response.error ? response.error : "Could not fill that field.");
  return response;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "HYDRA_REQUEST_BROWSER_DRAFT") {
    if (!isHydraSender(sender) || !sender.tab ||
        typeof message.requestId !== "string" ||
        typeof message.text !== "string" ||
        !message.text.trim() || message.text.length > 1000) {
      sendResponse({ ok: false, error: "This request is not from a valid HYDRA page." });
      return false;
    }
    const id = crypto.randomUUID();
    const pending = { text: message.text.trim(), createdAt: Date.now() };
    chrome.storage.session.set({ [id]: pending })
      .then(() => chrome.tabs.create({ url: chrome.runtime.getURL(`review.html?id=${encodeURIComponent(id)}`), active: true }))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false, error: "Could not open the confirmation page." }));
    return true;
  }

  if (message && message.type === "HYDRA_DISCOVER_FIELDS") {
    if (!isReviewSender(sender) || !Number.isInteger(message.tabId)) {
      sendResponse({ ok: false, error: "Invalid page-inspection request." });
      return false;
    }
    getPendingAction(message.id)
      .then(() => getAuthorizedTab(message.tabId))
      .then(() => discoverFields(message.tabId))
      .then((fields) => sendResponse({ ok: true, fields }))
      .catch((error) => sendResponse({ ok: false, error: String(error.message || error) }));
    return true;
  }

  if (message && message.type === "HYDRA_FILL_SELECTED_FIELD") {
    if (!isReviewSender(sender) || !Number.isInteger(message.tabId) ||
        !Number.isInteger(message.fieldIndex)) {
      sendResponse({ ok: false, error: "Invalid field confirmation." });
      return false;
    }
    getPendingAction(message.id)
      .then((action) => getAuthorizedTab(message.tabId).then(() => fillField(message.tabId, message.fieldIndex, action.text)))
      .then(async () => {
        await chrome.storage.session.remove(message.id);
        sendResponse({ ok: true });
      })
      .catch((error) => sendResponse({ ok: false, error: String(error.message || error) }));
    return true;
  }

  if (message && message.type === "HYDRA_CANCEL_BROWSER_DRAFT") {
    if (!isReviewSender(sender) || typeof message.id !== "string") {
      sendResponse({ ok: false });
      return false;
    }
    chrome.storage.session.remove(message.id)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});
