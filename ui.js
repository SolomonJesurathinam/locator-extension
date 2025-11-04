window.__locatorList = window.__locatorList || [];

window.LocatorUI = (function () {
  function init() {
    if (window.__locatorActive) return;
    window.__locatorActive = true;

    document.addEventListener("click", onClick, true);
    document.addEventListener("mouseover", highlightElement, true);
    document.addEventListener("mouseout", unhighlightElement, true);

    showToast("Started locator capture.");
  }

  function stop() {
    window.__locatorActive = false;
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("mouseover", highlightElement, true);
    document.removeEventListener("mouseout", unhighlightElement, true);
    showToast("Stopped.");
  }

  function clearAll() {
    window.__locatorList = [];
    showToast("Cleared all locators.");
  }

  function close() {
    stop();
    showToast("Locator Helper closed.");
  }

  async function onClick(e) {
    if (!window.__locatorActive) return;
    if (e.altKey) return; // let real clicks pass through

    e.preventDefault();
    e.stopPropagation();

    try {
      const el = e.target;
      const pageName = window.__pageNameInput ? window.__pageNameInput.value.trim() : null;

      // ✅ Use your real LocatorBuilder
      const group = window.LocatorBuilder?.buildPOM
        ? window.LocatorBuilder.buildPOM(el, pageName)
        : null;

      if (!group || !group.xpathRaw) {
        showToast("Failed to build locator", true);
        return;
      }

      // ✅ Keep parity with your old flow
      window.__locatorList.push(group.xpathSnippet);

      // ✅ Send the group to side panel for rendering
      chrome.runtime.sendMessage({
        type: "locatorCapturedGroup",
        group
      });

      showToast("Captured!");
    } catch (err) {
      console.error("LocatorUI click error:", err);
      showToast("Error capturing locator", true);
    }
  }

  // === Hover highlighting ===
 function highlightElement(e) {
  if (!window.__locatorActive) return;
  if (window.LocatorOverlay) window.LocatorOverlay.show(e.target);
}

function unhighlightElement() {
  if (window.LocatorOverlay) window.LocatorOverlay.hide();
}


  // === Toast notifications ===
function showToast(message, isError = false) {
  const toast = document.createElement("div");
  toast.textContent = message;

  // Base styles
  Object.assign(toast.style, {
    position: "fixed",
    bottom: "22px",
    left: "50%",
    transform: "translateX(-50%)",
    background: isError ? "#ff4c4c" : "#3fff68",
    color: isError ? "#fff" : "#000",
    padding: "9px 18px",
    borderRadius: "10px",
    fontSize: "13px",
    fontFamily: "'JetBrains Mono', Consolas, monospace",
    fontWeight: "500",
    letterSpacing: "0.3px",
    zIndex: "2147483647",
    boxShadow: "0 6px 16px rgba(0,0,0,0.45)",
    opacity: "0",
    transition: "opacity 0.35s ease, transform 0.25s ease",
    pointerEvents: "none", // avoid blocking clicks
    textAlign: "center",
    maxWidth: "80%",
    whiteSpace: "nowrap",
  });

  // Subtle initial transform for slide-up animation
  toast.style.transform = "translateX(-50%) translateY(10px)";

  document.body.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
  });

  // Fade out after 1.6s
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) translateY(10px)";
    setTimeout(() => toast.remove(), 450);
  }, 1600);
}


  return { init, stop, clearAll, close };
})();
