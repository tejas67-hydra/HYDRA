const HYDRA_ORIGIN = "https://tejas67-hydra.github.io";
const HYDRA_PATH = "/HYDRA/";
const REVIEW_TTL_MS = 5 * 60 * 1000;
const CHATGPT_URLS = ["https://chatgpt.com/*", "https://chat.openai.com/*"];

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

function sendDraftToTab(tabId, text) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const send = () => {
      chrome.tabs.sendMessage(tabId, { type: "HYDRA_FILL_DRAFT", text }, (response) => {
        const error = chrome.runtime.lastError;
        if (error && attempts < 30) {
          attempts += 1;
          setTimeout(send, 300);
          return;
        }
        if (error) {
          reject(new Error("Could not connect to the ChatGPT tab. Reload it and try again."));
          return;
        }
        if (!response || !response.ok) {
          reject(new Error(response && response.error ? response.error : "ChatGPT did not accept the draft."));
          return;
        }
        resolve(response);
      });
    };
    send();
  });
}

async function openChatGPTAndFill(text) {
  const tabs = await chrome.tabs.query({ url: CHATGPT_URLS });
  let tab = tabs.find((candidate) => candidate.active) ||
    tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];

  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    tab = await chrome.tabs.create({ url: "https://chatgpt.com/", active: true });
  }

  await sendDraftToTab(tab.id, text);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "HYDRA_REQUEST_CHATGPT_DRAFT") {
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

  if (message && message.type === "HYDRA_CONFIRM_CHATGPT_DRAFT") {
    if (!isReviewSender(sender) || typeof message.id !== "string") {
      sendResponse({ ok: false, error: "Invalid confirmation request." });
      return false;
    }
    chrome.storage.session.get(message.id)
      .then(async (items) => {
        const pending = items[message.id];
        if (!pending || Date.now() - pending.createdAt > REVIEW_TTL_MS) {
          throw new Error("This confirmation expired. Request a new draft from HYDRA.");
        }
        await openChatGPTAndFill(pending.text);
        await chrome.storage.session.remove(message.id);
        sendResponse({ ok: true });
      })
      .catch((error) => sendResponse({ ok: false, error: String(error.message || error) }));
    return true;
  }

  if (message && message.type === "HYDRA_CANCEL_CHATGPT_DRAFT") {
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
