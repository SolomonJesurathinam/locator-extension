window.LocatorOverlay = (function () {
  let overlay;

  function init() {
    overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.border = "2px solid red";
    overlay.style.background = "rgba(255,0,0,0.1)";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "2147483646";
    overlay.style.display = "none"; // hidden by default
    document.body.appendChild(overlay);
  }

  function show(el) {
    if (!el || !overlay) return;
    const rect = el.getBoundingClientRect();
    overlay.style.left = rect.left + "px";
    overlay.style.top = rect.top + "px";
    overlay.style.width = rect.width + "px";
    overlay.style.height = rect.height + "px";
    overlay.style.display = "block";
  }

  function hide() {
    if (overlay) overlay.style.display = "none";
  }

  return { init, show, hide };
})();
