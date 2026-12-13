// Safe field mapping between ApplySaathi reviewed draft and mock portal inputs.
// Never fills CAPTCHA, OTP, or password inputs and never clicks Submit.
const FIELD_ALIASES = {
  full_name: ["full_name", "candidate_name"],
  father_name: ["father_name"],
  mother_name: ["mother_name"],
  dob: ["dob"],
  gender: ["gender"],
  category: ["category"],
  mobile_number: ["mobile_number", "mobile"],
  email: ["email"],
  address: ["address"],
  district: ["district"],
  pincode: ["pincode"],
  qualification: ["qualification"],
  board: ["board"],
  passing_year: ["passing_year"],
  percentage: ["percentage"],
};

// Bridge explicit user-staged draft from ApplySaathi web app into extension storage
window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (event.data?.type === "APPLYSAATHI_STAGE_AUTOFILL" && event.data.payload) {
    chrome.runtime.sendMessage({
      type: "SAVE_AUTOFILL_PAYLOAD",
      payload: event.data.payload,
    });
  }
});

// Listen for explicit fill trigger from extension popup
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "FILL_ACTIVE_MOCK_PORTAL") return false;

  const data = message.data || {};
  let filledCount = 0;

  // Notify React-based /mock-portal page if present
  window.postMessage(
    { type: "APPLYSAATHI_EXTENSION_FILL", data },
    window.location.origin,
  );

  // Page khud live (ek-ek field) bharta hai to direct DOM fill na karein
  if (document.documentElement.dataset.applysaathiLive) {
    const count = Object.keys(FIELD_ALIASES).filter((key) => data[key]).length;
    sendResponse({ ok: true, filledCount: count });
    return true;
  }

  // Also fill direct DOM inputs (works on static portal.html or multi-step DOM forms)
  for (const [key, aliases] of Object.entries(FIELD_ALIASES)) {
    const val = data[key];
    if (!val) continue;

    for (const alias of aliases) {
      const el =
        document.getElementById(alias) ||
        document.querySelector(`[name="${alias}"]`);
      if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) {
        continue;
      }
      if (el.type === "password" || /captcha|otp/i.test(el.id + el.name)) {
        continue;
      }
      el.value = String(val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.style.outline = "2px solid #0c8a66";
      filledCount += 1;
      break;
    }
  }

  sendResponse({ ok: true, filledCount });
  return true;
});
