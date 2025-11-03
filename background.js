chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ tabId: tab.id });
  await chrome.sidePanel.setOptions({
    tabId: tab.id,
    path: "panel.html",
    enabled: true
  });
});


// ===== Detect when the side panel closes using port disconnect =====
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "locatorPanel") {
    console.log("[Locator] Side panel connected.");

    port.onDisconnect.addListener(async () => {
      console.log("[Locator] Side panel closed — cleaning up overlay/UI...");

      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id) return;

        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            console.log("[Locator] Cleanup triggered from background (port disconnect).");
            try {
              if (window.LocatorUIController?.stop) {
                window.LocatorUIController.stop();
                console.log("[Locator] LocatorUIController stopped.");
              } else {
                window.LocatorOverlay?.hide?.();
                window.LocatorUI?.stop?.();
                console.log("[Locator] Overlay/UI fallback stopped.");
              }
            } catch (e) {
              console.error("[Locator] Error during cleanup:", e);
            }
            window.__locatorActive = false;
          }
        });
      } catch (err) {
        console.warn("[Locator] Cleanup after panel close failed:", err.message);
      }
    });
  }
});

