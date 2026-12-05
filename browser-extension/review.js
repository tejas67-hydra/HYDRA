const draftElement = document.getElementById("draft");
const statusElement = document.getElementById("status");
const confirmButton = document.getElementById("confirm");
const cancelButton = document.getElementById("cancel");
const actionId = new URLSearchParams(location.search).get("id");
let actionAvailable = false;

async function loadDraft() {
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
  confirmButton.disabled = false;
  actionAvailable = true;
}

confirmButton.addEventListener("click", async () => {
  if (!actionAvailable) return;
  confirmButton.disabled = true;
  cancelButton.disabled = true;
  statusElement.textContent = "Opening ChatGPT and preparing the draft…";
  try {
    const response = await chrome.runtime.sendMessage({
      type: "HYDRA_CONFIRM_CHATGPT_DRAFT",
      id: actionId
    });
    if (!response || !response.ok) throw new Error(response && response.error ? response.error : "The draft could not be prepared.");
    actionAvailable = false;
    statusElement.textContent = "Draft prepared in ChatGPT. Review it there; send it yourself only if you choose.";
  } catch (error) {
    statusElement.textContent = String(error.message || error);
    cancelButton.disabled = false;
    confirmButton.disabled = false;
  }
});

cancelButton.addEventListener("click", async () => {
  if (actionId) {
    await chrome.runtime.sendMessage({ type: "HYDRA_CANCEL_CHATGPT_DRAFT", id: actionId });
  }
  actionAvailable = false;
  statusElement.textContent = "Cancelled. Nothing was typed or sent.";
  confirmButton.disabled = true;
  cancelButton.disabled = true;
});

loadDraft().catch((error) => {
  statusElement.textContent = `Could not load the draft: ${String(error.message || error)}`;
});
