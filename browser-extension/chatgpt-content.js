function findComposer() {
  return document.querySelector("#prompt-textarea") ||
    document.querySelector('[contenteditable="true"][data-placeholder]') ||
    document.querySelector('[contenteditable="true"]') ||
    document.querySelector("textarea");
}

function readComposer(element) {
  return element.isContentEditable ? (element.innerText || element.textContent || "") : element.value;
}

function fillEmptyComposer(text) {
  const composer = findComposer();
  if (!composer) return { ok: false, error: "ChatGPT's message box was not found." };
  if (readComposer(composer).trim()) {
    return { ok: false, error: "ChatGPT already has a draft. It was left unchanged." };
  }

  composer.focus();
  if (composer.isContentEditable) {
    const inserted = document.execCommand("insertText", false, text);
    if (!inserted || readComposer(composer).trim() !== text) {
      composer.textContent = text;
      composer.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text
      }));
    }
  } else {
    const prototype = composer instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : composer instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : null;
    const setter = prototype && Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (!setter) return { ok: false, error: "ChatGPT's message box cannot be edited safely." };
    setter.call(composer, text);
    composer.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: text
    }));
  }

  composer.scrollIntoView({ block: "nearest" });
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== "HYDRA_FILL_DRAFT" ||
      typeof message.text !== "string" || !message.text.trim() ||
      message.text.length > 1000) return false;
  sendResponse(fillEmptyComposer(message.text));
  return false;
});
