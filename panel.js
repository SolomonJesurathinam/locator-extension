try {
  const port = chrome.runtime.connect({ name: "locatorPanel" });
  port.postMessage({ type: "panelOpened" });
} catch (err) {
  console.warn("[Locator] Failed to connect to background:", err);
}

let currentTabId = null;
let capturing = false;
let activeFramework = "all";
let lastCapturedGroup = null;

function showToast(msg, error = false) {
  const t = document.getElementById("toast");
  if (!t) return;

  t.textContent = msg;
  t.style.background = error ? "#ff4c4c" : "#3fff68";
  t.style.color = error ? "#fff" : "#000";
  t.style.opacity = "0";
  t.style.pointerEvents = "none";

  requestAnimationFrame(() => {
    t.style.opacity = "1";
  });

  setTimeout(() => {
    t.style.opacity = "0";
  }, 1600);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied!");
  } catch {
    try {
      const blob = new Blob([text], { type: "text/plain" });
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      showToast("Copied!");
    } catch {
      const manual = prompt("Copy the following text manually:", text);
      if (manual !== null) showToast("Ready to paste!");
    }
  }
}

function createBox({ title, content, isPOM = false }) {
  const box = document.createElement("div");
  box.className = "box";

  const h = document.createElement("h4");
  h.textContent = title;
  if (content && window.LocatorBuilder && typeof window.LocatorBuilder.scoreLocator === "function") {
    const st = window.LocatorBuilder.scoreLocator(content);
    const pill = document.createElement("span");
    pill.className = "score-pill " + (st.score >= 85 ? "score-high" : st.score >= 65 ? "score-mid" : "score-low");
    pill.textContent = `${st.score}/100 · ${st.tier}`;
    h.appendChild(pill);
  }
  box.appendChild(h);

  const pre = document.createElement("pre");
  pre.textContent = content || "";
  pre.style.fontSize = "12px";
  box.appendChild(pre);

  const copyBtn = document.createElement("button");
  copyBtn.className = "copy";
  copyBtn.textContent = "Copy";
  copyBtn.onclick = (e) => {
    e.stopPropagation();
    copyText(pre.textContent);
  };
  box.appendChild(copyBtn);

  if (isPOM && content) {
    const row = document.createElement("div");
    row.style.marginTop = "8px";
    row.style.display = "flex";
    row.style.gap = "8px";

    const add = document.createElement("button");
    add.className = "btn y";
    add.textContent = "Add To List";
    add.onclick = () => {
      window.__locatorList = window.__locatorList || [];
      window.__locatorList.push(pre.textContent);
      showToast(`Added (${window.__locatorList.length} saved)`);
    };
    row.appendChild(add);
    box.appendChild(row);
  }

  return box;
}

function renderGroup(group) {
  if (!group) return;
  lastCapturedGroup = group;
  const container = document.getElementById("list");
  container.innerHTML = "";

  const showAll = activeFramework === "all";

  if (showAll || activeFramework === "playwright") {
    if (group.playwrightLocator) {
      container.appendChild(createBox({ title: "Playwright Locator", content: group.playwrightLocator }));
    }
    if (group.playwrightPomSnippet) {
      container.appendChild(createBox({ title: "Playwright POM Getter", content: group.playwrightPomSnippet, isPOM: true }));
    }
  }

  if (showAll || activeFramework === "cypress") {
    if (group.cypressLocator) {
      container.appendChild(createBox({ title: "Cypress Locator", content: group.cypressLocator }));
    }
    if (group.cypressPomSnippet) {
      container.appendChild(createBox({ title: "Cypress POM Method", content: group.cypressPomSnippet, isPOM: true }));
    }
  }

  if (group.cssSelector) {
    const cssTitle = group.cssMethod ? `Smart CSS (${group.cssMethod})` : "Smart CSS Selector";
    container.appendChild(createBox({ title: cssTitle, content: group.cssSelector }));
  }

  if (showAll || activeFramework === "selenium") {
    container.appendChild(createBox({ title: "Unique XPath", content: group.xpathUnique || "" }));
    container.appendChild(createBox({ title: "Unique XPath (No Text)", content: group.xpathUniqueNoText || "" }));
    container.appendChild(createBox({ title: "Indexed XPath", content: group.xpathIndexed || "" }));
    container.appendChild(createBox({ title: "List XPath", content: group.xpathList || "" }));

    container.appendChild(createBox({ title: "Selenium POM (Unique XPath)", content: group.pomUniqueSnippet || "", isPOM: true }));
    container.appendChild(createBox({ title: "Selenium POM (No Text)", content: group.pomUniqueNoTextSnippet || "", isPOM: true }));
    container.appendChild(createBox({ title: "Selenium POM (Indexed)", content: group.pomIndexedSnippet || "", isPOM: true }));
    container.appendChild(createBox({ title: "Selenium POM (List)", content: group.pomListSnippet || "", isPOM: true }));
  }
}

function asEscapedList(list) {
  return (list || [])
    .map((s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    .join("\n\n");
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab.id;
  return tab;
}

async function syncPageNameToTab(pageName) {
  try {
    const tab = await activeTab();
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (name) => {
        window.__pageNameInput = { value: name };
      },
      args: [pageName || ""],
    });
  } catch {}
}

async function injectAllScripts() {
  const tab = await activeTab();
  const files = [
    "utils.js",
    "SmartCssBuilder.js",
    "locatorBuilder.js",
    "overlay.js",
    "ui.js",
    "locator.js",
    "NameGenerator.js",
    "xpath/constants.js",
    "xpath/helpers.js",
    "xpath/xpath-utils.js",
    "xpath/structural-helpers.js",
    "xpath/xpath-builders.js",
    "xpath/variant-generator.js",
    "xpath/main.js",
  ];

  for (const f of files) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [f],
      });
    } catch (err) {
      console.log(`[Locator] Skipped injection for ${tab.url} (${f}): ${err.message}`);
      break;
    }
  }
  const pageName = document.getElementById("pageName")?.value || "";
  if (pageName) await syncPageNameToTab(pageName);
}

// Wire framework tabs
document.querySelectorAll("#frameworkTabs .tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#frameworkTabs .tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFramework = btn.dataset.fw || "all";
    if (lastCapturedGroup) renderGroup(lastCapturedGroup);
  });
});

document.getElementById("pageName")?.addEventListener("input", (e) => {
  syncPageNameToTab(e.target.value);
});

(async () => {
  window.__locatorList = window.__locatorList || [];
  try {
    await injectAllScripts();
    showToast("Click 'Start' to capture.");
  } catch {}

  chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
    if (tabId === currentTabId && changeInfo.status === "complete") {
      try {
        await injectAllScripts();
        capturing = false;
        const btn = document.getElementById("startBtn");
        btn.textContent = "Start";
        btn.classList.remove("r");
        btn.classList.add("g");
      } catch {}
    }
  });
})();

document.getElementById("startBtn").onclick = async () => {
  const tab = await activeTab();
  capturing = !capturing;

  if (capturing) {
    try {
      await injectAllScripts();
    } catch {}

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.LocatorUIController?.start) {
          window.LocatorUIController.start();
        } else {
          setTimeout(() => window.LocatorUIController?.start?.(), 400);
        }
      },
    });

    const btn = document.getElementById("startBtn");
    btn.textContent = "Stop";
    btn.classList.remove("g");
    btn.classList.add("r");
    showToast("Started locator capture.");
  } else {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        window.LocatorUIController?.stop?.();
        window.__locatorActive = false;
      },
    });

    const btn = document.getElementById("startBtn");
    btn.textContent = "Start";
    btn.classList.remove("r");
    btn.classList.add("g");
    showToast("Stopped locator capture.");
  }
};

document.getElementById("clearBtn").onclick = async () => {
  const tab = await activeTab();
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.LocatorUI?.clearAll?.(),
  });
  lastCapturedGroup = null;
  document.getElementById("list").innerHTML = "";
  showToast("Cleared.");
};

document.getElementById("showListBtn").onclick = () => {
  if (!window.__locatorList || window.__locatorList.length === 0) {
    showToast("No locators saved yet.");
    return;
  }

  const escaped = asEscapedList(window.__locatorList);
  const blob = new Blob(
    [
      `<html><head><title>Saved Locators</title><style>body{font-family:monospace;font-size:13px;line-height:1.4;background:#111;color:#0f0;padding:16px;margin:0;white-space:pre;}h3{margin:0 0 12px;color:#fff;}hr{border:0;border-top:1px solid #333;margin:12px 0;}</style></head><body><h3>Saved Locators (${window.__locatorList.length})</h3><hr />${escaped.trim()}</body></html>`,
    ],
    { type: "text/html" }
  );
  window.open(URL.createObjectURL(blob), "_blank", "width=700,height=600");
};

document.getElementById("exportPomBtn").onclick = () => {
  if (!window.__locatorList || window.__locatorList.length === 0) {
    showToast("Add locators to list first!", true);
    return;
  }
  const fw = activeFramework === "all" ? "playwright" : activeFramework;
  const pageName = document.getElementById("pageName")?.value?.trim() || "GeneratedPage";
  const code = window.LocatorBuilder.formatExportClass(window.__locatorList, fw, pageName);
  const ext = fw === "selenium" ? "java" : fw === "cypress" ? "js" : "ts";
  const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${pageName.replace(/[^a-zA-Z0-9_-]/g, "") || "GeneratedPage"}.${ext}`;
  a.click();
  showToast(`Exported ${a.download}`);
};

document.getElementById("clearListBtn").onclick = () => {
  window.__locatorList = [];
  showToast("List cleared.");
};

// Live CSS / XPath Match Evaluator
document.getElementById("evalBtn")?.addEventListener("click", async () => {
  const expr = document.getElementById("evalInput")?.value?.trim();
  const outEl = document.getElementById("evalResult");
  if (!expr) {
    if (outEl) outEl.textContent = "Enter a CSS selector or //XPath expression.";
    return;
  }
  try {
    const tab = await activeTab();
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (selector) => {
        try {
          let nodes = [];
          if (selector.startsWith("/") || selector.startsWith("(")) {
            const snap = document.evaluate(selector, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
            for (let i = 0; i < snap.snapshotLength; i++) nodes.push(snap.snapshotItem(i));
          } else {
            nodes = Array.from(document.querySelectorAll(selector));
          }
          nodes.slice(0, 15).forEach((el) => {
            if (el && el.style) {
              const prev = el.style.outline;
              el.style.outline = "3px solid #38aaff";
              setTimeout(() => { el.style.outline = prev; }, 1400);
            }
          });
          return { ok: true, count: nodes.length };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      },
      args: [expr],
    });
    if (outEl) {
      if (!result?.ok) outEl.textContent = `Invalid selector: ${result?.error || "error"}`;
      else if (result.count === 1) outEl.textContent = "1 unique match highlighted on page ✓";
      else if (result.count === 0) outEl.textContent = "0 matches found on page";
      else outEl.textContent = `${result.count} matches found (non-unique — refine selector)`;
    }
  } catch (err) {
    if (outEl) outEl.textContent = `Cannot inspect this tab: ${err.message}`;
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "locatorCapturedGroup") {
    renderGroup(msg.group);
  }
});
