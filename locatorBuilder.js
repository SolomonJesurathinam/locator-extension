window.LocatorBuilder = (function () {

  function buildPOM(el, pageName = null) {
    if (!el) return null;

    let xpath = "";
    try {
      xpath = SmartXpathBuilder.getRobustXpath(el, document);
    } catch (e) {
      console.warn("[LocatorBuilder] XPath fallback:", e);
      xpath = buildAbsoluteXPath(el);
    }

    // --- Generate variable name using NameGenerator ---
    let varName = "element";
    try {
      varName = NameGenerator.generateName(xpath, pageName);
    } catch (e) {
      console.warn("[LocatorBuilder] NameGenerator fallback:", e);
    }

    // --- Build list locators (for siblings of same tag) ---
    let listXpath = null;

    if (el.parentNode) {
      try {
        const parentXpath = SmartXpathBuilder.getRobustXpath(el.parentNode, document);
        if (parentXpath) {
          listXpath = parentXpath + "/" + el.tagName.toLowerCase();
        }
      } catch (e) {
        console.debug("[LocatorBuilder] Parent XPath fallback:", e);
      }

    }

    // --- Final return ---
    return {
      xpathRaw: xpath,

      xpathSnippet: `@FindBy(xpath = "${xpath}")\nprivate WebElement ${varName};`,

      listXpathSnippet: listXpath
        ? `@FindBy(xpath = "${listXpath}")\nprivate List<WebElement> ${varName}List;`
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

  return { buildPOM };

})();