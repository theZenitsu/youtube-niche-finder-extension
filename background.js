// background.js v4

async function clearYouTubeCookies() {
  const stores = await chrome.cookies.getAllCookieStores();
  for (const store of stores) {
    const cookies = await chrome.cookies.getAll({ domain: ".youtube.com", storeId: store.id });
    for (const c of cookies) {
      await chrome.cookies.remove({
        url: `https://${c.domain.replace(/^\./, "")}${c.path}`,
        name: c.name, storeId: store.id
      });
    }
    for (const name of ["PREF","NID","CONSENT","SOCS"]) {
      try { await chrome.cookies.remove({ url:"https://www.google.com", name, storeId: store.id }); } catch(e){}
    }
  }
}

async function setRegionCookies() {
  const stores = await chrome.cookies.getAllCookieStores();
  for (const store of stores) {
    await chrome.cookies.set({
      url: "https://www.youtube.com", name: "PREF",
      value: "hl=en&gl=US&f6=40000000",
      domain: ".youtube.com", path: "/", storeId: store.id
    });
  }
}

// Check channel via YouTube Data API — supports both channel ID (UC...) and handle (@name)
async function checkChannel(channelId, apiKey) {
  let url;
  if (channelId.startsWith("UC")) {
    url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`;
  } else {
    // handle like @username
    const handle = channelId.replace(/^@/, "");
    url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${handle}&key=${apiKey}`;
  }

  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`API ${res.status}: ${errText}`);
  }
  const data = await res.json();

  if (!data.items || data.items.length === 0) return null;

  const item = data.items[0];
  const created = new Date(item.snippet.publishedAt);
  const ageDays = (Date.now() - created.getTime()) / 86400000;
  const videoCount = parseInt(item.statistics.videoCount || "9999");
  const viewCount = parseInt(item.statistics.viewCount || "0");

  const pass = videoCount < 30 && viewCount > 10_000_000 && ageDays <= 60;

  let reason = "";
  if (videoCount >= 30)          reason = `${videoCount} videos (need <30)`;
  else if (viewCount <= 10_000_000) reason = `${(viewCount/1e6).toFixed(1)}M views (need >10M)`;
  else if (ageDays > 60)         reason = `${Math.round(ageDays)} days old (need <60)`;

  return {
    id: item.id,
    title: item.snippet.title,
    videoCount,
    viewCount,
    ageDays: Math.round(ageDays),
    pass,
    reason
  };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.action === "checkChannel") {
    (async () => {
      try {
        const { apiKey } = await chrome.storage.local.get("apiKey");
        if (!apiKey) { sendResponse({ success: false, error: "NO_API_KEY" }); return; }
        const result = await checkChannel(msg.channelId, apiKey);
        sendResponse({ success: true, result });
      } catch(e) {
        sendResponse({ success: false, error: e.message });
      }
    })();
    return true;
  }

  if (msg.action === "refreshAndFilter") {
    (async () => {
      try {
        await clearYouTubeCookies();
        await setRegionCookies();
        const tabs = await chrome.tabs.query({ url: "*://www.youtube.com/*" });
        if (tabs.length > 0) {
          await chrome.tabs.update(tabs[0].id, { url: "https://www.youtube.com/shorts/?hl=en&gl=US" });
        } else {
          await chrome.tabs.create({ url: "https://www.youtube.com/shorts/?hl=en&gl=US" });
        }
        sendResponse({ success: true });
      } catch(e) { sendResponse({ success: false, error: e.message }); }
    })();
    return true;
  }

  if (msg.action === "clearCookies") {
    (async () => {
      try {
        await clearYouTubeCookies();
        await setRegionCookies();
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs[0]?.url?.includes("youtube.com")) await chrome.tabs.reload(tabs[0].id);
        sendResponse({ success: true });
      } catch(e) { sendResponse({ success: false, error: e.message }); }
    })();
    return true;
  }

  if (msg.action === "saveApiKey") {
    chrome.storage.local.set({ apiKey: msg.apiKey }, () => sendResponse({ success: true }));
    return true;
  }

  if (msg.action === "getApiKey") {
    chrome.storage.local.get("apiKey", r => sendResponse({ apiKey: r.apiKey || "" }));
    return true;
  }
});

// Stats persistence
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "updateStats") {
    chrome.storage.local.set({ skipCount: msg.skipCount, passCount: msg.passCount });
  }
});
