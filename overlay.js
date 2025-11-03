// overlay.js
window.LocatorOverlay = (function () {
  let overlay, label;
  let initialized = false;
  let lastEl = null;
  let rafId = null;

  const SAFE_TAGS = ["HTML", "BODY"];

  function init() {
    if (initialized) return;
    initialized = true;

    overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "2147483646";
    overlay.style.display = "none";

    // --- margin ---
    const margin = document.createElement("div");
    Object.assign(margin.style, {
      background: "rgba(255, 200, 50, 0.15)",
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    });

    // --- border ---
    const border = document.createElement("div");
    Object.assign(border.style, {
      background: "rgba(255, 150, 150, 0.15)",
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    });

    // --- padding ---
    const padding = document.createElement("div");
    Object.assign(padding.style, {
      background: "rgba(150, 200, 255, 0.15)",
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    });

    // --- content ---
    const content = document.createElement("div");
    Object.assign(content.style, {
      background: "rgba(100, 255, 100, 0.15)",
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    });

    overlay.append(margin, border, padding, content);

    // --- floating label ---
    label = document.createElement("div");
    Object.assign(label.style, {
      position: "fixed",
      background: "rgba(0,0,0,0.8)",
      color: "#fff",
      font: "12px monospace",
      padding: "2px 4px",
      borderRadius: "2px",
      zIndex: "2147483647",
      display: "none",
      pointerEvents: "none",
      maxWidth: "300px",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    });

    document.body.appendChild(overlay);
    document.body.appendChild(label);

    // keep box aligned when the viewport changes
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange, true);
  }

  function onViewportChange() {
    if (!initialized || !overlay || overlay.style.display === "none" || !lastEl) return;
    // schedule a refresh next frame
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => updateBox(lastEl));
  }

  function updateBox(el) {
    if (!el || !initialized) return;

    // Don’t show on BODY/HTML or invisible elements
    const tag = el.tagName;
    if (!tag || SAFE_TAGS.includes(tag)) {
      hide();
      return;
    }

    const rect = el.getBoundingClientRect();

    // Skip if element is offscreen or zero size
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.bottom < 0 ||
      rect.right < 0 ||
      rect.top > window.innerHeight ||
      rect.left > window.innerWidth
    ) {
      hide();
      return;
    }

    overlay.style.left = rect.left + "px";
    overlay.style.top = rect.top + "px";
    overlay.style.width = rect.width + "px";
    overlay.style.height = rect.height + "px";
    overlay.style.display = "block";

    const id = el.id ? "#" + el.id : "";
    const cls = el.className
      ? "." + el.className.toString().trim().replace(/\s+/g, ".")
      : "";
    const dim = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
    label.textContent = `${tag.toLowerCase()}${id}${cls} (${dim})`;

    const above = rect.top - 22 >= 0;
    label.style.left = rect.left + "px";
    label.style.top = (above ? rect.top - 22 : rect.bottom + 4) + "px";
    label.style.display = "block";
  }

  function show(el) {
    if (!el) return;
    if (!initialized) init(); // lazy init
    lastEl = el;
    updateBox(el);
  }

  function hide() {
    if (!initialized) return;
    if (overlay) overlay.style.display = "none";
    if (label) label.style.display = "none";
    lastEl = null;
  }

  function destroy() {
    if (!initialized) return;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange, true);
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    if (label && label.parentNode) label.parentNode.removeChild(label);
    overlay = null;
    label = null;
    lastEl = null;
    initialized = false;
  }

  return { init, show, hide, destroy };
})();
