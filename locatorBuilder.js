window.LocatorBuilder = (function () {

  // === Build POM Snippet with both XPath + CSS ===
  function buildPOM(el, pageName = null) {
    if (!el) return null;

    // --- Get smart robust XPath & CSS ---
    let xpath = "";
    let css = "";
    try {
      xpath = SmartXpathBuilder.getRobustXpath(el, document);
    } catch (e) {
      console.warn("[LocatorBuilder] XPath fallback:", e);
      xpath = buildAbsoluteXPath(el);
    }

    try {
      const cssRes = SmartCssBuilder.getRobustCss(el, document);
      if (cssRes && typeof cssRes === "object" && cssRes.selector) {
        css = cssRes.selector;
        console.debug("[LocatorBuilder] CSS source:", cssRes.method, cssRes.reason);
      } else {
        css = cssRes || buildAbsoluteCss(el);
        console.debug("[LocatorBuilder] CSS source: fallback (string)");
      }
    } catch (e) {
      console.warn("[LocatorBuilder] CSS fallback:", e);
      css = buildAbsoluteCss(el);
    }

    // --- Generate variable name using NameGenerator ---
    let varName = "element";
    try {
      varName = NameGenerator.generateName(xpath, css, pageName);
    } catch (e) {
      console.warn("[LocatorBuilder] NameGenerator fallback:", e);
    }

    // --- Build list locators (for siblings of same tag) ---
    let listXpath = null;
    let listCss = null;

    if (el.parentNode) {
      try {
        const parentXpath = SmartXpathBuilder.getRobustXpath(el.parentNode, document);
        if (parentXpath) {
          listXpath = parentXpath + "/" + el.tagName.toLowerCase();
        }
      } catch (e) {
        console.debug("[LocatorBuilder] Parent XPath fallback:", e);
      }

      try {
        const parentCssRes = SmartCssBuilder.getRobustCss(el.parentNode, document);
        const parentCss = parentCssRes && typeof parentCssRes === "object" ? parentCssRes.selector : parentCssRes;
        if (parentCss) {
          listCss = parentCss + " > " + el.tagName.toLowerCase();
        }
      } catch (e) {
        console.debug("[LocatorBuilder] Parent CSS fallback:", e);
      }
    }

    // --- Final return ---
    return {
      xpathRaw: xpath,
      cssRaw: css,

      xpathSnippet: `@FindBy(xpath = "${xpath}")\nprivate WebElement ${varName};`,
      cssSnippet: `@FindBy(css = "${css}")\nprivate WebElement ${varName};`,

      listXpathSnippet: listXpath
        ? `@FindBy(xpath = "${listXpath}")\nprivate List<WebElement> ${varName}List;`
        : null,
      listCssSnippet: listCss
        ? `@FindBy(css = "${listCss}")\nprivate List<WebElement> ${varName}List;`
        : null,

      varName: varName
    };
  }

  /* ---------------- Absolute fallback helpers ---------------- */

  function buildAbsoluteXPath(el) {
    if (!el || !el.tagName) return "";
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== "html") {
      const tag = node.tagName.toLowerCase();
      let idx = 1;
      let sib = node.previousElementSibling;
      while (sib) {
        if (sib.tagName && sib.tagName.toLowerCase() === tag) idx++;
        sib = sib.previousElementSibling;
      }
      parts.unshift(`${tag}[${idx}]`);
      node = node.parentElement;
    }
    return "/" + parts.join("/");
  }

  function buildAbsoluteCss(el) {
    if (!el || !el.tagName) return "";
    const path = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== "html") {
      const tag = node.tagName.toLowerCase();
      let idx = 1;
      let sib = node.previousElementSibling;
      while (sib) {
        if (sib.tagName && sib.tagName.toLowerCase() === tag) idx++;
        sib = sib.previousElementSibling;
      }
      path.unshift(`${tag}:nth-of-type(${idx})`);
      node = node.parentElement;
    }
    return path.join(" > ");
  }

  return { buildPOM };

})();