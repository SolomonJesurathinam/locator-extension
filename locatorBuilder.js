window.LocatorBuilder = (function () {

  function buildPOM(el, pageName = null) {
    if (!el) return null;

    const result = SmartXpathBuilder.getXPathVariants(el, document);
    console.log(result.unique);   // simplified unique XPath
    console.log(result.indexed);  // index-based XPath
    console.log(result.list);     // general list XPath

    let xpath = result.unique;

    // --- Generate variable name using NameGenerator ---
    let varName = "element";
    try {
      varName = NameGenerator.generateName(xpath, pageName);
    } catch (e) {
      console.warn("[LocatorBuilder] NameGenerator fallback:", e);
    }

    // --- Build list locators (for siblings of same tag) ---
    let listXpath = result.list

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