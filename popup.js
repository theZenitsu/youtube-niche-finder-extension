function showStatus(msg, type="info") {
  const el = document.getElementById("status");
  el.textContent = msg;
  el.className = `status ${type}`;
}
function setKeyStatus(key) {
  const el = document.getElementById("keyStatus");
  el.textContent = key ? "✓ SAVED" : "✗ MISSING";
  el.className = key ? "key-ok" : "key-no";
}

function renderChannels(list) {
  const container = document.getElementById("savedList");
  const empty = document.getElementById("emptyMsg");
  const copyRow = document.getElementById("copyRow");
  document.getElementById("savedCount").textContent = list.length;
  if (!list.length) { empty.style.display="block"; copyRow.style.display="none"; return; }
  empty.style.display = "none";
  copyRow.style.display = "block";
  container.querySelectorAll(".channel-item").forEach(el => el.remove());
  list.slice().reverse().forEach(ch => {
    const views = ch.viewCount >= 1e6 ? (ch.viewCount/1e6).toFixed(1)+"M" : (ch.viewCount/1e3).toFixed(0)+"K";
    const item = document.createElement("div");
    item.className = "channel-item";
    item.innerHTML = `
      <div class="ch-info">
        <div class="ch-name">${ch.title}</div>
        <div class="ch-meta">📹${ch.videoCount} · 👁${views} · 📅${ch.ageDays}d</div>
      </div>
      <a class="ch-link" href="${ch.url}" target="_blank">↗</a>`;
    container.appendChild(item);
  });
}

// Load all settings
chrome.storage.local.get(["apiKey","skipCount","passCount","savedChannels","robloxWatchTime"], r => {
  if (r.apiKey) document.getElementById("apiKeyInput").value = r.apiKey;
  setKeyStatus(r.apiKey || "");
  document.getElementById("skipCount").textContent = r.skipCount || 0;
  document.getElementById("passCount").textContent = r.passCount || 0;
  renderChannels(r.savedChannels || []);
  const rval = r.robloxWatchTime || 8;
  document.getElementById("robloxSlider").value = rval;
  document.getElementById("robloxVal").textContent = rval;
});

// Live stats refresh
setInterval(() => {
  chrome.storage.local.get(["skipCount","passCount","savedChannels"], r => {
    document.getElementById("skipCount").textContent = r.skipCount || 0;
    document.getElementById("passCount").textContent = r.passCount || 0;
    renderChannels(r.savedChannels || []);
  });
}, 1500);

// Roblox slider
document.getElementById("robloxSlider").addEventListener("input", function() {
  document.getElementById("robloxVal").textContent = this.value;
  chrome.storage.local.set({ robloxWatchTime: parseInt(this.value) });
  showStatus(`🎮 Roblox watch time set to ${this.value}s`, "info");
});

// Saved channels accordion
let listOpen = false;
document.getElementById("savedHeader").addEventListener("click", () => {
  listOpen = !listOpen;
  document.getElementById("savedList").classList.toggle("open", listOpen);
  document.getElementById("savedArrow").textContent = listOpen ? "▲" : "▼";
});

// Copy all
document.getElementById("btnCopyAll").addEventListener("click", () => {
  chrome.storage.local.get("savedChannels", r => {
    const list = r.savedChannels || [];
    if (!list.length) return;
    const text = list.map(c => `${c.title}\n${c.url}`).join("\n\n");
    navigator.clipboard.writeText(text).then(() =>
      showStatus(`✓ Copied ${list.length} channels!`, "success")
    );
  });
});

// API key
document.getElementById("btnSaveKey").addEventListener("click", () => {
  const key = document.getElementById("apiKeyInput").value.trim();
  if (!key) { showStatus("✗ Enter an API key first.", "error"); return; }
  chrome.runtime.sendMessage({ action: "saveApiKey", apiKey: key }, () => {
    setKeyStatus(key);
    showStatus("✓ Key saved!", "success");
  });
});

// Auto-scroll toggle
document.getElementById("autoToggle").addEventListener("change", function() {
  chrome.tabs.query({ url: "*://www.youtube.com/shorts*" }, tabs => {
    if (!tabs[0]) { showStatus("✗ Open YouTube Shorts first.", "error"); return; }
    chrome.tabs.sendMessage(tabs[0].id, { action: this.checked ? "startAuto" : "stopAuto" });
    showStatus(this.checked ? "▶ Auto-scroll ON" : "⏸ Auto-scroll paused", "info");
  });
});

// Buttons
document.getElementById("btnRefresh").addEventListener("click", () => {
  showStatus("⏳ Opening Shorts...", "info");
  chrome.runtime.sendMessage({ action: "refreshAndFilter" }, res => {
    if (res?.success) showStatus("✓ Shorts opened!", "success");
    else showStatus("✗ " + (res?.error || "error"), "error");
  });
});
document.getElementById("btnClear").addEventListener("click", () => {
  showStatus("⏳ Clearing & reloading...", "info");
  chrome.runtime.sendMessage({ action: "clearCookies" }, res => {
    if (res?.success) showStatus("✓ Done!", "success");
    else showStatus("✗ " + (res?.error || "error"), "error");
  });
});
