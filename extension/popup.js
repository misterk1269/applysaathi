const summaryEl = document.getElementById("summary");
const fillBtn = document.getElementById("fillBtn");
const clearBtn = document.getElementById("clearBtn");
const statusEl = document.getElementById("status");

let currentPayload = null;

chrome.runtime.sendMessage({ type: "GET_AUTOFILL_PAYLOAD" }, (res) => {
  currentPayload = res?.payload || null;
  if (!currentPayload?.data) {
    summaryEl.textContent =
      "No draft staged yet. Save a draft in ApplySaathi (/apply/[jobId]) first.";
    fillBtn.disabled = true;
    return;
  }

  const name = currentPayload.data.full_name || "Candidate";
  const jobTitle = currentPayload.jobTitle || "Mock Portal Form";
  summaryEl.textContent = `Ready: ${name} · ${jobTitle}`;
  fillBtn.disabled = false;
});

fillBtn.addEventListener("click", async () => {
  if (!currentPayload?.data) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  chrome.tabs.sendMessage(
    tab.id,
    { type: "FILL_ACTIVE_MOCK_PORTAL", data: currentPayload.data },
    (resp) => {
      if (chrome.runtime.lastError) {
        statusEl.style.color = "#b3261e";
        statusEl.textContent =
          "Open the Mock Portal (localhost:3000/mock-portal) first.";
        return;
      }
      statusEl.style.color = "#0c8a66";
      statusEl.textContent = `Sent ${resp?.filledCount ?? 0} field(s). Please review and submit manually.`;
    },
  );
});

clearBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "CLEAR_AUTOFILL_PAYLOAD" }, () => {
    currentPayload = null;
    summaryEl.textContent = "Staged draft cleared.";
    fillBtn.disabled = true;
    statusEl.textContent = "";
  });
});
