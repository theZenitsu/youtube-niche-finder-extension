// content.js v6.1 — pauses on viral, watches Roblox longer for algorithm

(function () {
  if (!location.pathname.startsWith("/shorts")) return;

  const cache = {};
  let checking = false;
  let lastUrl = "";
  let autoRunning = true;
  let pausedOnViral = false;

  // Roblox keywords to detect in title/description/channel name
  const ROBLOX_KEYWORDS = ["roblox","roblx","blox fruits","adopt me","brookhaven","arsenal","mm2","murder mystery","da hood","pet simulator","jailbreak","doors roblox"];

  function isRoblox(result) {
    const text = (result.title || "").toLowerCase();
    return ROBLOX_KEYWORDS.some(k => text.includes(k));
  }

  function getRobloxFromPage() {
    // Also check video title and description on screen
    const pageText = (document.body.innerText || "").toLowerCase();
    return ROBLOX_KEYWORDS.some(k => pageText.includes(k));
  }

  // ── Get channel ID ──────────────────────────────────────────────────────
  function getChannelFromPage() {
    const selectors = [
      'a[href^="/@"]','a[href*="/channel/UC"]',
      '#channel-name a','yt-formatted-string#channel-name a',
      '.ytd-channel-name a','ytd-channel-name a'
    ];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const href = el.getAttribute("href") || "";
        const m1 = href.match(/\/channel\/(UC[\w-]{10,})/);
        if (m1) return m1[1];
        const m2 = href.match(/\/@([\w.-]{2,})/);
        if (m2) return "@" + m2[1];
      }
    }
    for (const a of document.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") || "";
      const m1 = href.match(/\/channel\/(UC[\w-]{10,})/);
      if (m1) return m1[1];
      const m2 = href.match(/\/@([\w.-]{3,})(?:\/|$)/);
      if (m2 && !href.includes("/watch") && !href.includes("/shorts/")) return "@" + m2[1];
    }
    try {
      for (const s of document.querySelectorAll("script")) {
        const t = s.textContent;
        if (!t.includes("channelId") && !t.includes("browseId")) continue;
        const m = t.match(/"channelId"\s*:\s*"(UC[\w-]{10,})"/);
        if (m) return m[1];
        const m2 = t.match(/"canonicalBaseUrl"\s*:\s*"\/@([\w.-]+)"/);
        if (m2) return "@" + m2[1];
      }
    } catch(e) {}
    return null;
  }

  // ── Skip ────────────────────────────────────────────────────────────────
  function skipToNext() {
    const btns = document.querySelectorAll(
      '#navigation-button-down button, button[aria-label*="ext"], ytd-button-renderer button'
    );
    for (const btn of btns) {
      const label = (btn.getAttribute("aria-label") || "").toLowerCase();
      if (label.includes("next") || label.includes("down")) { btn.click(); return; }
    }
    ["keydown","keyup"].forEach(type =>
      document.dispatchEvent(new KeyboardEvent(type, { key:"ArrowDown", keyCode:40, bubbles:true }))
    );
  }

  // ── Styles ──────────────────────────────────────────────────────────────
  if (!document.getElementById("yvf-style")) {
    const st = document.createElement("style");
    st.id = "yvf-style";
    st.textContent = `
      @keyframes yvfIn {
        from { opacity:0; transform:translateX(-50%) translateY(-8px); }
        to   { opacity:1; transform:translateX(-50%) translateY(0); }
      }
      @keyframes yvfPulse {
        0%,100% { box-shadow:0 4px 24px rgba(0,200,80,.4); }
        50%      { box-shadow:0 4px 40px rgba(0,200,80,.9); }
      }
      @keyframes yvfRoblox {
        0%,100% { box-shadow:0 4px 24px rgba(255,60,60,.5); }
        50%      { box-shadow:0 4px 40px rgba(255,60,60,1); }
      }
      @keyframes yvfCountdown {
        from { width:100%; } to { width:0%; }
      }
      #yvf-overlay { animation:yvfIn .2s ease; }
      #yvf-overlay.viral { animation:yvfIn .2s ease, yvfPulse 1.8s ease infinite; }
      #yvf-overlay.roblox { animation:yvfIn .2s ease, yvfRoblox 1.4s ease infinite; }
      #yvf-continue {
        margin-top:10px; padding:8px 22px;
        background:#fff; color:#000; border:none; border-radius:6px;
        font-family:monospace; font-size:12px; font-weight:800;
        cursor:pointer; letter-spacing:.5px; display:block; width:100%;
        transition:transform .1s, background .1s;
      }
      #yvf-continue:hover { background:#e0e0e0; transform:scale(1.03); }
      #yvf-progress-bar {
        height:4px; background:rgba(255,255,255,.25);
        border-radius:2px; margin-top:10px; overflow:hidden;
      }
      #yvf-progress-fill {
        height:100%; background:#fff; border-radius:2px;
        animation: yvfCountdown linear forwards;
      }
    `;
    document.head.appendChild(st);
  }

  function removeOverlay() {
    document.getElementById("yvf-overlay")?.remove();
  }

  function showOverlay(html, color, cls = "") {
    removeOverlay();
    const d = document.createElement("div");
    d.id = "yvf-overlay";
    if (cls) d.classList.add(cls);
    d.style.cssText = `
      position:fixed; top:16px; left:50%; transform:translateX(-50%);
      z-index:99999; background:${color}; color:#fff;
      padding:12px 22px; border-radius:12px;
      font-family:monospace; font-size:13px; font-weight:700;
      box-shadow:0 4px 24px rgba(0,0,0,.7);
      pointer-events:${cls === "viral" || cls === "roblox" ? "auto" : "none"};
      white-space:nowrap; max-width:94vw; text-align:center; line-height:1.6;
    `;
    d.innerHTML = html;
    document.body.appendChild(d);
    return d;
  }

  // ── Viral overlay — pause + continue button ─────────────────────────────
  function showViralOverlay(result) {
    pausedOnViral = true;
    const d = showOverlay(
      `✅ VIRAL CHANNEL FOUND!<br>
       <span style="font-size:12px;font-weight:600">${result.title}</span><br>
       <span style="font-size:10px;font-weight:400;opacity:.85">
         📹 ${result.videoCount} vids &nbsp;·&nbsp;
         👁 ${(result.viewCount/1e6).toFixed(1)}M views &nbsp;·&nbsp;
         📅 ${result.ageDays}d old
       </span>`,
      "#00a84fee", "viral"
    );
    const btn = document.createElement("button");
    btn.id = "yvf-continue";
    btn.textContent = "▶ Continue scanning";
    btn.addEventListener("click", () => {
      pausedOnViral = false;
      removeOverlay();
      if (autoRunning) setTimeout(skipToNext, 200);
    });
    d.appendChild(btn);
  }

  // ── Roblox overlay — watch for N seconds then auto-continue ────────────
  function showRobloxOverlay(seconds, isViral) {
    const label = isViral ? "✅ VIRAL ROBLOX CHANNEL!" : "🎮 ROBLOX VIDEO";
    const d = showOverlay(
      `${label}<br>
       <span style="font-size:10px;font-weight:400;opacity:.85">
         Watching for ${seconds}s to train the algorithm…
       </span>`,
      "#cc2200ee", "roblox"
    );

    // Progress bar
    const bar = document.createElement("div");
    bar.id = "yvf-progress-bar";
    const fill = document.createElement("div");
    fill.id = "yvf-progress-fill";
    fill.style.animationDuration = seconds + "s";
    bar.appendChild(fill);
    d.appendChild(bar);

    // Skip button
    const btn = document.createElement("button");
    btn.id = "yvf-continue";
    btn.textContent = isViral ? "▶ Continue scanning" : "⏭ Skip now";
    btn.addEventListener("click", () => {
      pausedOnViral = false;
      removeOverlay();
      if (autoRunning && !isViral) skipToNext();
    });
    d.appendChild(btn);

    // Auto-continue after N seconds
    setTimeout(() => {
      if (document.getElementById("yvf-overlay") === d) {
        pausedOnViral = false;
        removeOverlay();
        if (autoRunning) setTimeout(skipToNext, 200);
      }
    }, seconds * 1000);
  }

  // ── Save channel ────────────────────────────────────────────────────────
  function saveChannel(result) {
    chrome.storage.local.get(["savedChannels"], r => {
      const list = r.savedChannels || [];
      if (list.find(c => c.id === result.id)) return;
      list.push({
        id: result.id,
        title: result.title,
        videoCount: result.videoCount,
        viewCount: result.viewCount,
        ageDays: result.ageDays,
        url: `https://www.youtube.com/channel/${result.id}`,
        savedAt: new Date().toISOString()
      });
      chrome.storage.local.set({ savedChannels: list });
    });
  }

  // ── Handle result ───────────────────────────────────────────────────────
  function handleResult(result) {
    checking = false;

    chrome.storage.local.get(["skipCount","passCount","robloxWatchTime"], r => {
      let skip = r.skipCount || 0, pass = r.passCount || 0;
      if (result.pass) pass++; else skip++;
      chrome.storage.local.set({ skipCount: skip, passCount: pass });
      chrome.runtime.sendMessage({ action: "updateStats", skipCount: skip, passCount: pass });

      const robloxSeconds = r.robloxWatchTime || 8; // default 8s
      const roblox = isRoblox(result) || getRobloxFromPage();

      if (result.pass) {
        saveChannel(result);
        pausedOnViral = true;
        if (roblox) {
          // Viral + Roblox: watch for configured time, then show continue
          showRobloxOverlay(robloxSeconds, true);
        } else {
          // Viral non-Roblox: pause indefinitely
          showViralOverlay(result);
        }
      } else if (roblox) {
        // Not viral but IS Roblox: watch for N seconds to feed algorithm
        pausedOnViral = true;
        showRobloxOverlay(robloxSeconds, false);
      } else {
        // Not viral, not Roblox: skip fast
        showOverlay(`⏭ <b>${result.title}</b> — ✗ ${result.reason}`, "#cc0000cc");
        if (autoRunning) setTimeout(() => { removeOverlay(); skipToNext(); }, 900);
      }
    });
  }

  // ── Check current Short ─────────────────────────────────────────────────
  function checkCurrentShort() {
    if (!location.pathname.startsWith("/shorts")) return;
    if (checking || pausedOnViral) return;
    const url = location.href;
    if (url === lastUrl) return;
    lastUrl = url;
    checking = true;

    setTimeout(() => {
      const channelId = getChannelFromPage();
      if (!channelId) {
        setTimeout(() => {
          const cid2 = getChannelFromPage();
          if (cid2) doCheck(cid2);
          else { checking = false; if (autoRunning) setTimeout(skipToNext, 1000); }
        }, 1500);
        return;
      }
      doCheck(channelId);
    }, 700);
  }

  function doCheck(channelId) {
    if (cache[channelId] !== undefined) {
      handleResult(cache[channelId]);
      return;
    }
    showOverlay(`⏳ Checking <b>${channelId}</b>…`, "#111827dd");
    chrome.runtime.sendMessage({ action: "checkChannel", channelId }, res => {
      checking = false;
      if (!res?.success) {
        if (res?.error === "NO_API_KEY") {
          showOverlay("⚠️ No API key! Click extension icon.", "#b45309ee");
          autoRunning = false;
        } else {
          removeOverlay();
          if (autoRunning) setTimeout(skipToNext, 800);
        }
        return;
      }
      const result = res.result;
      if (!result) { if (autoRunning) setTimeout(skipToNext, 800); return; }
      cache[channelId] = result;
      handleResult(result);
    });
  }

  // ── URL watcher ─────────────────────────────────────────────────────────
  setInterval(() => {
    if (location.href !== lastUrl && location.pathname.startsWith("/shorts") && !pausedOnViral) {
      checking = false; checkCurrentShort();
    }
  }, 300);

  new MutationObserver(() => {
    if (location.href !== lastUrl && location.pathname.startsWith("/shorts") && !pausedOnViral) {
      checking = false; checkCurrentShort();
    }
  }).observe(document.querySelector("title") || document.head, {
    childList: true, subtree: true, characterData: true
  });

  // ── Messages from popup ──────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === "startAuto") { autoRunning = true; pausedOnViral = false; lastUrl = ""; checkCurrentShort(); }
    if (msg.action === "stopAuto")  { autoRunning = false; pausedOnViral = false; removeOverlay(); }
  });

  autoRunning = true;
  checkCurrentShort();
})();
