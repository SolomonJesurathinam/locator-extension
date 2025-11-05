try {
  const port = chrome.runtime.connect({ name: "locatorPanel" });
  console.log("[Locator] Connected to background via port.");

  // optional: ping message to confirm connection
  port.postMessage({ type: "panelOpened" });
} catch (err) {
  console.warn("[Locator] Failed to connect to background:", err);
} 

let currentTabId = null;
let capturing = false;

// ===== helpers (matching your old UI behaviours) =====
function showToast(msg, error = false) {
  const t = document.getElementById("toast");
  if (!t) return;

  t.textContent = msg;
  t.style.background = error ? "#ff4c4c" : "#3fff68";
  t.style.color = error ? "#fff" : "#000";
  t.style.padding = "9px 18px";
  t.style.borderRadius = "10px";
  t.style.fontFamily = "'JetBrains Mono', Consolas, monospace";
  t.style.fontSize = "13px";
  t.style.fontWeight = "500";
  t.style.letterSpacing = "0.3px";
  t.style.bottom = "22px";
  t.style.left = "50%";
  t.style.transform = "translateX(-50%) translateY(10px)";
  t.style.position = "fixed";
  t.style.boxShadow = "0 6px 16px rgba(0,0,0,0.45)";
  t.style.transition = "opacity 0.35s ease, transform 0.25s ease";
  t.style.opacity = "0";
  t.style.pointerEvents = "none";
  t.style.zIndex = "2147483647";

  // Animate in
  requestAnimationFrame(() => {
    t.style.opacity = "1";
    t.style.transform = "translateX(-50%) translateY(0)";
  });

  // Animate out after 1.6s
  setTimeout(() => {
    t.style.opacity = "0";
    t.style.transform = "translateX(-50%) translateY(10px)";
  }, 1600);
}


async function copyText(text) {
  try {
    // Modern async clipboard API (requires "clipboardWrite" permission)
    await navigator.clipboard.writeText(text);
    showToast("Copied!");
  } catch (err) {
    console.warn("[Locator] Clipboard API failed:", err.message);

    try {
      // Fallback: use ClipboardItem API (Chrome 66+, safer)
      const blob = new Blob([text], { type: "text/plain" });
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      showToast("Copied!");
    } catch (fallbackErr) {
      console.warn("[Locator] ClipboardItem fallback failed:", fallbackErr.message);

      // Final graceful fallback: prompt (non-deprecated, user-safe)
      const manual = prompt("Copy the following text manually:", text);
      if (manual !== null) showToast("Ready to paste!");
    }
  }
}


// ===== create box sections (same as your original UI) =====
function createBox({ title, content, isPOM = false, listContent = null }) {
  const box = document.createElement("div");
  box.className = "box";

  const h = document.createElement("h4");
  h.textContent = title;
  box.appendChild(h);

  const pre = document.createElement("pre");
  pre.textContent = content || "";
  pre.style.fontSize = "12px"; // 🔹 reduced font size for compact layout
  pre.style.lineHeight = "1.3";
  pre.style.whiteSpace = "pre-wrap";
  pre.style.wordBreak = "break-word";
  box.appendChild(pre);

  // === Copy Button ===
  const copyBtn = document.createElement("button");
  copyBtn.className = "copy";
  copyBtn.textContent = "Copy";
  copyBtn.onclick = (e) => {
    e.stopPropagation();
    copyText(pre.textContent);
  };
  box.appendChild(copyBtn);

  // === Optional POM controls ===
  if (isPOM) {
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
      showToast("Added to list!");
    };
    row.appendChild(add);

    box.appendChild(row);
  }

  return box;
}

function renderGroup(group) {
  const container = document.getElementById("list");
  container.innerHTML = "";

  // ====== XPath Section ======
  container.appendChild(createBox({
    title: "Unique XPath",
    content: group.xpathUnique || ""
  }));

  container.appendChild(createBox({
    title: "Unique XPath (No Text)",
    content: group.xpathUniqueNoText || ""
  }));

  container.appendChild(createBox({
    title: "Indexed XPath",
    content: group.xpathIndexed || ""
  }));

  container.appendChild(createBox({
    title: "List XPath",
    content: group.xpathList || ""
  }));

  // ====== POM Section ======
  container.appendChild(createBox({
    title: "POM (Unique XPath)",
    content: group.pomUniqueSnippet || "",
    isPOM: true
  }));

  container.appendChild(createBox({
    title: "POM (Unique XPath - No Text)",
    content: group.pomUniqueNoTextSnippet || "",
    isPOM: true
  }));

  container.appendChild(createBox({
    title: "POM (Indexed XPath)",
    content: group.pomIndexedSnippet || "",
    isPOM: true
  }));

  container.appendChild(createBox({
    title: "POM (List XPath)",
    content: group.pomListSnippet || "",
    isPOM: true
  }));
}


function asEscapedList(list) {
  return (list || [])
    .map((s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    .join("\n\n");
}

// ===== side-panel <-> page wiring =====
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab.id;
  return tab;
}

async function injectAllScripts() {
  const tab = await activeTab();
  const files = [
    "utils.js",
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
    "xpath/main.js"
  ];

  for (const f of files) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [f]
      });
    } catch (err) {
      // log only; no toast, no crash
      console.log(
        `[Locator] Skipped script injection for ${tab.url} (${f}): ${err.message}`
      );
      break;
    }
  }
}


(async () => {
  window.__locatorList = window.__locatorList || [];
  try {
    await injectAllScripts();
    showToast("Click 'Start' to capture.");
  } catch (err) {
    console.log("[Locator] Initial injection skipped:", err.message);
  }

  // Re-inject when the page reloads or navigates within same tab
  chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
    if (tabId === currentTabId && changeInfo.status === "complete") {
      try {
        await injectAllScripts();
        capturing = false;
        const btn = document.getElementById("startBtn");
        btn.textContent = "Start";
        btn.classList.remove("r");
        btn.classList.add("g");
        showToast("Click 'Start' to capture.");
      } catch (err) {
        console.log("[Locator] Reinjection skipped:", err.message);
      }
    }
  });
})();

// ===== Buttons =====

// ✅ Unified Start/Stop toggle
document.getElementById("startBtn").onclick = async () => {
  const tab = await activeTab();
  capturing = !capturing;

  if (capturing) {
    // --- Ensure all scripts are injected for this tab ---
    try {
    await injectAllScripts();
  } catch (err) {
    console.log("[Locator] Initial injection skipped:", err.message);
  }

    // --- START CAPTURE ---
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.LocatorUIController && window.LocatorUIController.start) {
          window.LocatorUIController.start();
        } else {
          console.warn("[Locator] LocatorUIController not ready yet, retrying...");
          setTimeout(() => {
            window.LocatorUIController?.start?.();
          }, 500);
        }
      },
    });

    const btn = document.getElementById("startBtn");
    btn.textContent = "Stop";
    btn.classList.remove("g");
    btn.classList.add("r");

    showToast("Started locator capture.");
  } else {
    // --- STOP CAPTURE ---
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.LocatorUIController && window.LocatorUIController.stop) {
          window.LocatorUIController.stop();
        } else {
          console.warn("[Locator] LocatorUIController not found during stop.");
        }
        window.__locatorActive = false;
      }
    });

    const btn = document.getElementById("startBtn");
    btn.textContent = "Start";
    btn.classList.remove("r");
    btn.classList.add("g");

    showToast("Stopped locator capture.");
  }
};

// ✅ Clear
document.getElementById("clearBtn").onclick = async () => {
  const tab = await activeTab();
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.LocatorUI?.clearAll?.()
  });
  document.getElementById("list").innerHTML = "";
  showToast("Cleared.");
};

// ✅ Show List
document.getElementById("showListBtn").onclick = () => {
  if (!window.__locatorList || window.__locatorList.length === 0) {
    showToast("No locators saved yet.");
    return;
  }

  const escaped = asEscapedList(window.__locatorList);

  const blob = new Blob(
    [
      `<html>
        <head>
          <title>Saved Locators</title>
          <style>
            body {
              font-family: monospace;
              font-size: 13px;
              line-height: 1.4;
              background: #111;
              color: #0f0;
              padding: 16px;
              margin: 0;
              white-space: pre; /* 🧠 preserves code formatting without extra spaces */
            }
            h3 {
              margin: 0 0 12px 0;
              color: #fff;
              font-weight: 600;
              font-size: 15px;
            }
            hr {
              border: 0;
              border-top: 1px solid #333;
              margin: 12px 0;
            }
          </style>
        </head>
        <body>
          <h3>Saved Locators</h3>
          <hr />
${escaped.trim()}
        </body>
      </html>`
    ],
    { type: "text/html" }
  );

  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "width=700,height=600");
};

// ✅ Clear List
document.getElementById("clearListBtn").onclick = () => {
  window.__locatorList = [];
  showToast("List cleared.");
};

// ===== Handle incoming messages =====
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "locatorCapturedGroup") {
    renderGroup(msg.group);
  }
});