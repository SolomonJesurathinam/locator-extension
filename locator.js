(function () {
  if (window.__locatorToolActive) return;
  window.__locatorToolActive = true;

  LocatorOverlay.init();
  LocatorUI.init();

  document.addEventListener("click", function (e) {
    const panel = document.getElementById("locator-panel");
    if (panel && panel.contains(e.target)) return;
    if (!window.__locatorActive) return;

    if (e.altKey) {
      LocatorOverlay.hide(); // no overlay, allow real click
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const pageName = window.__pageNameInput ? window.__pageNameInput.value : null;
    const snippets = LocatorBuilder.buildPOM(e.target, pageName);
    LocatorUI.addLocator(snippets);
  }, true);


  // track hover overlay
  document.addEventListener("mousemove", function (e) {
    if (!window.__locatorActive) {
      LocatorOverlay.hide();
      return;
    }

    const panel = document.getElementById("locator-panel");
    if (panel && panel.contains(e.target)) {
      LocatorOverlay.hide(); // don't highlight panel itself
      return;
    }

    // if Alt key is held, don't show overlay
    if (e.altKey) {
      LocatorOverlay.hide();
      return;
    }

    LocatorOverlay.show(e.target);
  }, true);



})();
