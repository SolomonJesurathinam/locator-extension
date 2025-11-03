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
  t.textContent = msg;
  t.style.background = error ? "#f33" : "#0f0";
  t.style.color = error ? "#fff" : "#000";
  t.style.opacity = "1";
  setTimeout(() => (t.style.opacity = "0"), 1400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied!");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast("Copied!");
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
  box.appendChild(pre);

  const copyBtn = document.createElement("button");
  copyBtn.className = "copy";
  copyBtn.textContent = "Copy";
  copyBtn.onclick = (e) => {
    e.stopPropagation();
    copyText(pre.textContent);
  };
  box.appendChild(copyBtn);

  if (isPOM) {
    const row = document.createElement("div");
    row.style.marginTop = "8px";

    const add = document.createElement("button");
    add.className = "btn y";
    add.textContent = "Add To List";
    add.style.marginRight = "8px";
    add.onclick = () => {
      window.__locatorList = window.__locatorList || [];
      window.__locatorList.push(pre.textContent);
      showToast("Added to list!");
    };

    const toggle = document.createElement("button");
    toggle.className = "btn y";
    toggle.textContent = "Switch -> List<WebElement>";
    let showingList = false;
    toggle.onclick = () => {
      if (!listContent) return;
      if (!showingList) {
        pre.textContent = listContent;
        toggle.textContent = "Switch -> WebElement";
        showToast("Converted to List<WebElement>");
      } else {
        pre.textContent = content;
        toggle.textContent = "Switch -> List<WebElement>";
        showToast("Converted to WebElement");
      }
      showingList = !showingList;
    };

    row.appendChild(add);
    row.appendChild(toggle);
    box.appendChild(row);
  }

  return box;
}

function renderGroup(group) {
  const container = document.getElementById("list");
  container.innerHTML = "";

  container.appendChild(
    createBox({
      title: "XPath",
      content: group.xpathRaw || ""
    })
  );

  container.appendChild(
    createBox({
      title: "POM (XPath)",
      content: group.xpathSnippet || "",
      isPOM: true,
      listContent: group.listXpathSnippet || ""
    })
  );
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
    showToast("Scripts ready. Click 'Start' to capture.");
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
        showToast("Scripts reinjected after navigation.");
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
  const escaped = asEscapedList(window.__locatorList);
  const win = window.open("", "_blank");
  win.document.write(
    "<pre style='font-family:monospace;font-size:13px;'>" + escaped + "</pre>"
  );
  win.document.title = "Saved Locators";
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