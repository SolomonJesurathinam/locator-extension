window.__locatorList = window.__locatorList || [];

window.LocatorUI = (function () {
  let panel, locatorListEl, header;

  function baseBtnStyle(bg, color) {
    return `
      background:${bg};
      color:${color};
      border:none;
      padding:4px 10px;
      border-radius:6px;
      cursor:pointer;
      font-size:12px;
      font-weight:bold;
    `;
  }

  function init() {
    // create panel
    panel = document.createElement("div");
    panel.id = "locator-panel"; // used by locator.js to detect clicks inside
    panel.style.position = "fixed";
    panel.style.top = "20px";
    panel.style.right = "20px";         // temporary; convert to left/top after insert
    panel.style.width = "400px";
    panel.style.maxHeight = "80vh";
    panel.style.overflowY = "auto";
    panel.style.background = "#111";
    panel.style.color = "#fff";
    panel.style.fontFamily = "monospace";
    panel.style.fontSize = "13px";
    panel.style.zIndex = "2147483647";
    panel.style.padding = "10px";
    panel.style.border = "2px solid #444";
    panel.style.borderRadius = "8px";
    panel.style.boxShadow = "0 4px 12px rgba(0,0,0,0.6)";
    panel.style.cursor = "default";
    panel.style.pointerEvents = "auto";


    // Stop event leakage in BUBBLE phase (not capture). This prevents clicks
    // inside the panel from reaching the document click handler (which must be in bubble).
    ["mousedown", "mouseup", "click", "dblclick", "contextmenu"].forEach(evt =>
      panel.addEventListener(evt, e => e.stopPropagation())
    );

    // header (drag handle)
    header = document.createElement("div");
    header.id = "locator-panel-header";
    header.innerHTML = "<b>Locator Helper</b> <span style='opacity:.7;font-size:12px'>(drag me)</span>";
    header.style.marginBottom = "10px";
    header.style.cursor = "move";
    header.style.color = "#0ff";
    header.style.userSelect = "none"; // prevent text selection when dragging
    panel.appendChild(header);

    const tip = document.createElement("div");
    tip.textContent = "💡 Hold Alt + Click for real page clicks";
    tip.style.fontSize = "12px";
    tip.style.color = "#aaa";
    tip.style.marginBottom = "8px";
    panel.appendChild(tip);

    // === Control buttons ===
    const controls = document.createElement("div");
    controls.style.display = "flex";
    controls.style.gap = "8px";
    controls.style.marginBottom = "10px";

    const startBtn = document.createElement("button");
    startBtn.textContent = "Start";
    startBtn.style.cssText = baseBtnStyle("#0f0", "#000");

    startBtn.addEventListener("click", () => {
      window.__locatorActive = !window.__locatorActive;
      startBtn.textContent = window.__locatorActive ? "Stop" : "Start";
      if (!window.__locatorActive) {
        LocatorOverlay.hide(); // hide overlay when stopped
      }
      showToast(window.__locatorActive ? "Capture started" : "Capture stopped");
    });


    controls.appendChild(startBtn);


    const clearBtn = document.createElement("button");
    clearBtn.textContent = "Clear";
    clearBtn.style.cssText = baseBtnStyle("#f33", "#fff");

    clearBtn.addEventListener("click", () => {
      locatorListEl.innerHTML = "";
      // ✅ also clear Page Name input
        if (window.__pageNameInput) {
          window.__pageNameInput.value = "";
        }
      showToast("Cleared");
    });

    controls.appendChild(clearBtn);

    const showBtn = document.createElement("button");
    showBtn.textContent = "Show List";
    showBtn.style.cssText = baseBtnStyle("#0af", "#fff");
    showBtn.addEventListener("click", () => {
      if (window.__locatorList.length === 0) {
        showToast("List is empty", true);
        return;
      }
      const escaped = window.__locatorList
          .map(item => item.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
          .join("\n\n");

      const win = window.open("", "_blank");
        win.document.write("<pre style='font-family:monospace;font-size:13px;'>" +
          escaped +
          "</pre>");
        win.document.title = "Saved Locators";
    });

    const clearListBtn = document.createElement("button");
    clearListBtn.textContent = "Clear List";
    clearListBtn.style.cssText = baseBtnStyle("#f33", "#fff");
    clearListBtn.addEventListener("click", () => {
      window.__locatorList = [];
      showToast("List cleared!");
    });

    controls.appendChild(showBtn);
    controls.appendChild(clearListBtn);

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Close";
    closeBtn.style.cssText = baseBtnStyle("#888", "#fff");
    closeBtn.addEventListener("click", () => {
      // remove panel
      if (panel) {
        panel.remove();
        panel = null;
      }
      // stop overlay
      if (window.LocatorOverlay) {
        window.LocatorOverlay.hide();
      }
      // disable capture
      window.__locatorActive = false;
      window.__locatorToolActive = false;
      showToast("Extension closed");
    });
    controls.appendChild(closeBtn);

    panel.appendChild(controls);

    // === Page Name input ===
      const pageNameInput = document.createElement("input");
      pageNameInput.placeholder = "Optional: Enter Page Name";
      pageNameInput.style.width = "100%";
      pageNameInput.style.marginBottom = "8px";
      pageNameInput.style.padding = "4px";
      pageNameInput.style.borderRadius = "4px";
      pageNameInput.style.border = "1px solid #444";
      pageNameInput.style.background = "#222";
      pageNameInput.style.color = "#fff";

      panel.appendChild(pageNameInput);

      // ✅ Save globally so locator.js can read it later
      window.__pageNameInput = pageNameInput;

    // locator container
    locatorListEl = document.createElement("div");
    panel.appendChild(locatorListEl);

    document.body.appendChild(panel);

    // convert positioning to left/top so drag math works reliably and clear 'right'
    const rect = panel.getBoundingClientRect();
    panel.style.left = rect.left + "px";
    panel.style.top = rect.top + "px";
    panel.style.right = "";

    makeDraggable(panel, header);
  }

  // robust async copy with fallback
  async function copyTextToClipboard(text) {
    if (!text) return false;
    // try modern API
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      // continue to fallback
    }
    // fallback using textarea + execCommand
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      // avoid scrolling jump
      ta.style.position = "fixed";
      ta.style.left = "-99999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function createBox(title, content, isPOM = false, varName = "", listContent = null) {
    const box = document.createElement("div");
    box.style.background = "#222";
    box.style.border = "1px solid #444";
    box.style.borderRadius = "6px";
    box.style.marginBottom = "10px";
    box.style.padding = "8px";
    box.style.position = "relative";
    box.style.pointerEvents = "auto";

    // prevent event bubble in BUBBLE phase for this box
    ["mousedown", "mouseup", "click"].forEach(evt =>
      box.addEventListener(evt, e => e.stopPropagation())
    );

    const heading = document.createElement("div");
    heading.innerHTML = `<b style="color:#9fe8ff">${title}</b>`;
    heading.style.marginBottom = "6px";
    box.appendChild(heading);

    const pre = document.createElement("pre");
    pre.textContent = content || "";
    pre.style.margin = "0";
    pre.style.whiteSpace = "pre-wrap";
    pre.style.wordBreak = "break-word";
    pre.style.maxHeight = "120px";
    pre.style.overflow = "auto";
    pre.style.paddingRight = "50px";
    box.appendChild(pre);

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Copy";
    copyBtn.style.position = "absolute";
    copyBtn.style.top = "8px";
    copyBtn.style.right = "8px";
    copyBtn.style.background = "#0ff";
    copyBtn.style.color = "#000";
    copyBtn.style.border = "none";
    copyBtn.style.padding = "4px 8px";
    copyBtn.style.borderRadius = "6px";
    copyBtn.style.cursor = "pointer";
    copyBtn.style.fontSize = "12px";

    copyBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await copyTextToClipboard(content || "");
      if (ok) showToast("Copied to clipboard!");
      else showToast("Failed to copy", true);
    });

    box.appendChild(copyBtn);

    // Add to List button (only for POM)
      if (isPOM && listContent) {
        const addBtn = document.createElement("button");
        addBtn.textContent = "Add to List";
        addBtn.style.cssText = baseBtnStyle("#ff0", "#000") + "margin-top:6px;margin-right:6px;";
        addBtn.addEventListener("click", () => {
//            const snippetToSave = {
//                type: title,             // "POM (XPath)" or "POM (CSS)"
//                code: pre.textContent    // current snippet text (single OR list)
//              };
              const snippetToSave = pre.textContent;
              window.__locatorList.push(snippetToSave);
              showToast("Added to list!");
        });
        box.appendChild(addBtn);

        let showingList = false;
            const toggleBtn = document.createElement("button");
            toggleBtn.textContent = "Switch -> List<WebElement>";
            toggleBtn.style.cssText = baseBtnStyle("#ff0", "#000") + "margin-top:6px;";
            toggleBtn.addEventListener("click", () => {
              if (!showingList) {
                pre.textContent = listContent;
                toggleBtn.textContent = "Switch -> WebElement";
                showToast("Converted to List<WebElement>");
              } else {
                pre.textContent = content;
                toggleBtn.textContent = "Switch -> List<WebElement>";
                showToast("Converted to WebElement");
              }
              showingList = !showingList;
            });
            box.appendChild(toggleBtn);
      }

    return box;
  }

    function showToast(message, isError = false) {
      const toast = document.createElement("div");
      toast.textContent = message;
      toast.style.position = "fixed";
      toast.style.bottom = "20px";
      toast.style.left = "50%";
      toast.style.transform = "translateX(-50%)";
      toast.style.background = isError ? "#f33" : "#0f0";
      toast.style.color = "#000";
      toast.style.padding = "8px 16px";
      toast.style.borderRadius = "6px";
      toast.style.fontSize = "13px";
      toast.style.fontFamily = "monospace";
      toast.style.zIndex = "2147483647";
      toast.style.boxShadow = "0 4px 10px rgba(0,0,0,.4)";
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.3s ease";

      document.body.appendChild(toast);

      // fade in
      requestAnimationFrame(() => { toast.style.opacity = "1"; });

      // fade out + remove
      setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), 400);
      }, 1500);
    }


  function addLocator(group) {
    // replace existing (keeps UI tidy). If you want history, remove the clear.
    locatorListEl.innerHTML = "";

    locatorListEl.appendChild(createBox("XPath", group.xpathRaw));
    locatorListEl.appendChild(createBox("CSS", group.cssRaw));
    locatorListEl.appendChild(createBox("POM (XPath)", group.xpathSnippet, true, group.varName, group.listXpathSnippet));
    locatorListEl.appendChild(createBox("POM (CSS)", group.cssSnippet, true, group.varName, group.listCssSnippet));
  }

  // draggable implementation that uses getBoundingClientRect for correct starting coords
  function makeDraggable(el, handle) {
    let isDown = false;
    let startX = 0, startY = 0, startLeft = 0, startTop = 0;

    function onMouseDown(e) {
      if (e.button !== 0) return; // only left click
      e.stopPropagation();
      e.preventDefault();
      isDown = true;
      const rect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;
      window.addEventListener("mousemove", onMouseMove, true);
      window.addEventListener("mouseup", onMouseUp, true);
    }

    function onMouseMove(e) {
      if (!isDown) return;
      e.stopPropagation();
      e.preventDefault();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.left = (startLeft + dx) + "px";
      el.style.top = (startTop + dy) + "px";
      el.style.right = "auto";
    }

    function onMouseUp(e) {
      if (!isDown) return;
      isDown = false;
      e.stopPropagation();
      e.preventDefault();
      window.removeEventListener("mousemove", onMouseMove, true);
      window.removeEventListener("mouseup", onMouseUp, true);
    }

    handle.addEventListener("mousedown", onMouseDown, true);
    handle.addEventListener("selectstart", e => e.preventDefault(), true);
  }


  return { init, addLocator };
})();
