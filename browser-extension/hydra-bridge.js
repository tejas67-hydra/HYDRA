(() => {
  const MAX_DRAFT_LENGTH = 1000;

  window.addEventListener("message", (event) => {
    const request = event.data;
    if (event.source !== window || event.origin !== location.origin ||
        !request || request.source !== "hydra-ai" ||
        request.type !== "HYDRA_BROWSER_DRAFT_REQUEST" ||
        typeof request.requestId !== "string" ||
        typeof request.text !== "string" ||
        !request.text.trim() || request.text.length > MAX_DRAFT_LENGTH) return;

    chrome.runtime.sendMessage({
      type: "HYDRA_REQUEST_BROWSER_DRAFT",
      requestId: request.requestId,
      text: request.text.trim()
    }, (response) => {
      const error = chrome.runtime.lastError;
      window.postMessage({
        source: "hydra-browser-helper",
        type: "HYDRA_BROWSER_DRAFT_REPLY",
        requestId: request.requestId,
        ok: Boolean(response && response.ok && !error),
        error: error ? "The HYDRA browser helper could not start." : (response && response.error)
      }, location.origin);
    });
  });
})();
