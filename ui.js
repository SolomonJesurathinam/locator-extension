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
    toast.style.position = "fixed";
    toast.style.bottom = "20px";
    toast.style.left = "50%";
    toast.style.transform = "translateX(-50%)";
    toast.style.background = isError ? "#f33" : "#0f0";
    toast.style.color = isError ? "#fff" : "#000";
    toast.style.padding = "8px 16px";
    toast.style.borderRadius = "6px";
    toast.style.fontSize = "13px";
    toast.style.fontFamily = "monospace";
    toast.style.zIndex = "2147483647";
    toast.style.boxShadow = "0 4px 10px rgba(0,0,0,.4)";
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s ease";

    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.opacity = "1"; });

    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 400);
    }, 1500);
  }

  return { init, stop, clearAll, close };
})();
