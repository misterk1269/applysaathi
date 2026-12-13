chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SAVE_AUTOFILL_PAYLOAD") {
    chrome.storage.local.set({ applysaathi_payload: message.payload }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message?.type === "GET_AUTOFILL_PAYLOAD") {
    chrome.storage.local.get(["applysaathi_payload"], (res) => {
      sendResponse({ payload: res.applysaathi_payload || null });
    });
    return true;
  }

  if (message?.type === "CLEAR_AUTOFILL_PAYLOAD") {
    chrome.storage.local.remove(["applysaathi_payload"], () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});
