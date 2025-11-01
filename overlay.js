window.LocatorOverlay = (function () {
  let overlay, label;

  function init() {
    overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "2147483646";
    overlay.style.display = "none";

    // margin
    const margin = document.createElement("div");
    margin.style.background = "rgba(255, 200, 50, 0.15)";
    margin.style.position = "absolute";
    margin.style.top = 0;
    margin.style.left = 0;
    margin.style.right = 0;
    margin.style.bottom = 0;

    // border
    const border = document.createElement("div");
    border.style.background = "rgba(255, 150, 150, 0.15)";
    border.style.position = "absolute";
    border.style.top = 0;
    border.style.left = 0;
    border.style.right = 0;
    border.style.bottom = 0;

    // padding
    const padding = document.createElement("div");
    padding.style.background = "rgba(150, 200, 255, 0.15)";
    padding.style.position = "absolute";
    padding.style.top = 0;
    padding.style.left = 0;
    padding.style.right = 0;
    padding.style.bottom = 0;

    // content
    const content = document.createElement("div");
    content.style.background = "rgba(100, 255, 100, 0.15)";
    content.style.position = "absolute";
    content.style.top = 0;
    content.style.left = 0;
    content.style.right = 0;
    content.style.bottom = 0;

    overlay.appendChild(margin);
    overlay.appendChild(border);
    overlay.appendChild(padding);
    overlay.appendChild(content);

    // floating label
    label = document.createElement("div");
    label.style.position = "fixed";
    label.style.background = "rgba(0,0,0,0.8)";
    label.style.color = "white";
    label.style.font = "12px monospace";
    label.style.padding = "2px 4px";
    label.style.borderRadius = "2px";
    label.style.zIndex = "2147483647";
    label.style.display = "none";

    document.body.appendChild(overlay);
    document.body.appendChild(label);
  }

  function show(el) {
    if (!el || !overlay) return;
    const rect = el.getBoundingClientRect();
    overlay.style.left = rect.left + "px";
    overlay.style.top = rect.top + "px";
    overlay.style.width = rect.width + "px";
    overlay.style.height = rect.height + "px";
    overlay.style.display = "block";

    const tag = el.tagName.toLowerCase();
    const id = el.id ? "#" + el.id : "";
    const cls = el.className
      ? "." + el.className.toString().trim().replace(/\s+/g, ".")
      : "";
    const dim = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
    label.textContent = `${tag}${id}${cls} (${dim})`;

    // place label near element
    const labelTop = rect.top - 20 < 0 ? rect.bottom + 5 : rect.top - 20;
    label.style.left = rect.left + "px";
    label.style.top = labelTop + "px";
    label.style.display = "block";
  }

  function hide() {
    if (overlay) overlay.style.display = "none";
    if (label) label.style.display = "none";
  }

  return { init, show, hide };
})();

// initialize
window.LocatorOverlay.init();
