const draftElement = document.getElementById("draft");
const statusElement = document.getElementById("status");
const tabSelect = document.getElementById("targetTab");
const fieldLabel = document.getElementById("fieldLabel");
const fieldSelect = document.getElementById("targetField");
const inspectButton = document.getElementById("inspect");
const fillButton = document.getElementById("fill");
const cancelButton = document.getElementById("cancel");
const actionId = new URLSearchParams(location.search).get("id");
let actionTabs = [];
let actionAvailable = false;

async function loadAction() {
  if (!actionId) {
    statusElement.textContent = "The confirmation link is invalid.";
    return;
  }
  const stored = await chrome.storage.session.get(actionId);
  const action = stored[actionId];
  if (!action || Date.now() - action.createdAt > 5 * 60 * 1000) {
    statusElement.textContent = "This confirmation expired. Request a new draft from HYDRA.";
    return;
  }
  draftElement.textContent = action.text;
  cancelButton.disabled = false;
  const tabs = await chrome.tabs.query({});
  actionTabs = tabs.filter((tab) => {
    try {
      const url = new URL(tab.url || "");
      return Number.isInteger(tab.id) && ["http:", "https:"].includes(url.protocol);
    } catch {
      return false;
    }
  }).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  tabSelect.replaceChildren();
  for (const tab of actionTabs) {
    const url = new URL(tab.url);
    const option = document.createElement("option");
    option.value = String(tab.id);
    option.textContent = `${url.hostname} — ${tab.title || url.pathname}`.slice(0, 180);
    tabSelect.append(option);
  }
  if (!actionTabs.length) {
    statusElement.textContent = "No open HTTP or HTTPS website tabs were found.";
    return;
  }
  tabSelect.disabled = false;
  inspectButton.disabled = false;
  actionAvailable = true;
}

inspectButton.addEventListener("click", async () => {
  if (!actionAvailable) return;
  inspectButton.disabled = true;
  statusElement.textContent = "Requesting access to the selected website…";
  try {
    const tabId = Number(tabSelect.value);
    const tab = actionTabs.find((candidate) => candidate.id === tabId);
    if (!tab) throw new Error("Choose an open website tab.");
    const originPattern = `${new URL(tab.url).origin}/*`;
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    if (!granted) throw new Error("Website access was not granted.");
    const response = await chrome.runtime.sendMessage({
      type: "HYDRA_DISCOVER_FIELDS",
      id: actionId,
      tabId
    });
    if (!response || !response.ok) throw new Error(response && response.error ? response.error : "Could not inspect that website.");
    fieldSelect.replaceChildren();
    for (const field of response.fields) {
      const option = document.createElement("option");
      option.value = String(field.index);
      option.textContent = field.label;
      fieldSelect.append(option);
    }
    if (!response.fields.length) throw new Error("No visible text fields were found on that page.");
    fieldSelect.disabled = false;
    fieldSelect.hidden = false;
    fieldLabel.hidden = false;
    fillButton.disabled = false;
    fillButton.hidden = false;
    statusElement.textContent = "Review the field labels, then choose exactly where to put the draft.";
  } catch (error) {
    statusElement.textContent = String(error.message || error);
    inspectButton.disabled = false;
  }
});

fillButton.addEventListener("click", async () => {
  if (!actionAvailable) return;
  const tabId = Number(tabSelect.value);
  const fieldIndex = Number(fieldSelect.value);
  fillButton.disabled = true;
  inspectButton.disabled = true;
  statusElement.textContent = "Filling the selected empty field…";
  try {
    const response = await chrome.runtime.sendMessage({
      type: "HYDRA_FILL_SELECTED_FIELD",
      id: actionId,
      tabId,
      fieldIndex
    });
    if (!response || !response.ok) throw new Error(response && response.error ? response.error : "The draft could not be filled.");
    actionAvailable = false;
    statusElement.textContent = "Draft filled. The page was not submitted; review it yourself.";
    cancelButton.disabled = true;
  } catch (error) {
    statusElement.textContent = String(error.message || error);
    fillButton.disabled = false;
    inspectButton.disabled = false;
  }
});

cancelButton.addEventListener("click", async () => {
  if (actionId) {
    await chrome.runtime.sendMessage({ type: "HYDRA_CANCEL_BROWSER_DRAFT", id: actionId });
  }
  actionAvailable = false;
  statusElement.textContent = "Cancelled. Nothing was typed or sent.";
  inspectButton.disabled = true;
  fillButton.disabled = true;
  tabSelect.disabled = true;
  fieldSelect.disabled = true;
  cancelButton.disabled = true;
});

loadAction().catch((error) => {
  statusElement.textContent = `Could not load the action: ${String(error.message || error)}`;
});
