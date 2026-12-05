(() => {
  if (globalThis.__hydraPageAgentReady) return;
  globalThis.__hydraPageAgentReady = true;
  let candidates = [];

  function isVisible(element) {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
  }

  function describe(element) {
    const label = element.getAttribute("aria-label") ||
      element.getAttribute("placeholder") ||
      element.getAttribute("data-placeholder") ||
      element.getAttribute("name") ||
      element.id ||
      element.tagName.toLowerCase();
    const detail = element.getAttribute("role") || element.getAttribute("type") || element.tagName.toLowerCase();
    return `${label} (${detail})`.slice(0, 180);
  }

  function listFields() {
    const selectors = [
      "textarea",
      'input[type="text"]',
      'input[type="search"]',
      "input:not([type])",
      '[contenteditable="true"]',
      '[role="textbox"]'
    ];
    const elements = [...new Set(selectors.flatMap((selector) => [...document.querySelectorAll(selector)]))];
    candidates = elements.filter((element) =>
      isVisible(element) && !element.disabled && !element.readOnly &&
      element.getAttribute("aria-hidden") !== "true"
    ).slice(0, 50);
    return candidates.map((element, index) => ({ index, label: describe(element) }));
  }

  function readField(element) {
    if (element.isContentEditable || !("value" in element)) return element.innerText || element.textContent || "";
    return element.value;
  }

  function fillField(index, text) {
    const element = candidates[index];
    if (!element || !element.isConnected || !isVisible(element) || element.disabled || element.readOnly) {
      return { ok: false, error: "That field is no longer available. Scan the page again." };
    }
    if (readField(element).trim()) {
      return { ok: false, error: "That field already contains text. It was left unchanged." };
    }

    element.focus();
    if (element.isContentEditable) {
      const inserted = document.execCommand("insertText", false, text);
      if (!inserted || readField(element).trim() !== text) {
        element.textContent = text;
        element.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          inputType: "insertText",
          data: text
        }));
      }
    } else {
      const prototype = element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : element instanceof HTMLInputElement
          ? HTMLInputElement.prototype
          : null;
      const setter = prototype && Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (!setter) return { ok: false, error: "That field cannot be edited safely." };
      setter.call(element, text);
      element.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text
      }));
    }

    element.scrollIntoView({ block: "nearest" });
    return { ok: true };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "HYDRA_DISCOVER_FIELDS") return false;
    sendResponse({ ok: true, fields: listFields() });
    return false;
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "HYDRA_FILL_FIELD" ||
        !Number.isInteger(message.index) ||
        typeof message.text !== "string" || !message.text.trim() ||
        message.text.length > 1000) return false;
    sendResponse(fillField(message.index, message.text));
    return false;
  });
})();
