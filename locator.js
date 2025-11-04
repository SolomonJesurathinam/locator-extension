(function () {
  // Prevent double registration
  if (window.__locatorToolInitialized) return;
  window.__locatorToolInitialized = true;

  // === Track bypass key (`) for real clicks ===
  window.__locatorBypassKeyActive = false;
  document.addEventListener("keydown", (e) => {
    if (e.key === "`") {
      window.__locatorBypassKeyActive = true;
    }
  });
  document.addEventListener("keyup", (e) => {
    if (e.key === "`") {
      window.__locatorBypassKeyActive = false;
    }
  });

  // Lazy init — no UI or overlay until Start is pressed
  function enableLocator() {
    if (window.__locatorListenersAttached) return;
    window.__locatorListenersAttached = true;

    // --- Click capture ---
    document.addEventListener("click", function (e) {
      if (!window.__locatorActive) return;

      // skip clicks inside locator panel
      const panel = document.getElementById("locator-panel");
      if (panel && panel.contains(e.target)) return;

      // --- Allow real clicks when bypass key (`) held down ---
        if (window.__locatorBypassKeyActive) {
          LocatorOverlay.hide();
          return;
        }

      e.preventDefault();
      e.stopPropagation();

      try {
        const pageName = window.__pageNameInput ? window.__pageNameInput.value : null;
        const snippets = LocatorBuilder.buildPOM(e.target, pageName);

        // Send the locator details to the side panel UI
        chrome.runtime.sendMessage({
          type: "locatorCapturedGroup",
          group: snippets
        });
      } catch (err) {
        console.error("[Locator] Error while capturing:", err);
      }
    }, true);

    // --- Hover tracking ---
    document.addEventListener("mousemove", function (e) {
      if (!window.__locatorActive) {
        LocatorOverlay.hide();
        return;
      }

      const panel = document.getElementById("locator-panel");
      if (panel && panel.contains(e.target)) {
        LocatorOverlay.hide();
        return;
      }

      // --- Skip highlighting when bypass key (`) is held ---
        if (window.__locatorBypassKeyActive) {
          LocatorOverlay.hide();
          return;
        }

      LocatorOverlay.show(e.target);
    }, true);
  }

  // --- Public control for Start / Stop ---
  window.LocatorUIController = {
    start: function () {
      if (!window.__locatorActive) {
        window.__locatorActive = true;
      }
      LocatorOverlay.init(); // safe to init only now
      LocatorUI.init();
      enableLocator();
      console.log("[Locator] Started capturing.");
    },
    stop: function () {
      window.__locatorActive = false;
      LocatorOverlay.destroy();
      console.log("[Locator] Stopped and overlay destroyed.");
    }
  };
})();
