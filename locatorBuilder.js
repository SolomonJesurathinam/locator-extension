window.LocatorBuilder = (function () {

  // === Check uniqueness ===
  function isUniqueXpath(xpath) {
    try {
      const res = document.evaluate(xpath, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      return res.snapshotLength === 1;
    } catch {
      return false;
    }
  }

  function isUniqueCss(css) {
    try {
      return document.querySelectorAll(css).length === 1;
    } catch {
      return false;
    }
  }

  // === Best Locator (XPath) ===
  function getBestLocator(el) {
    if (!el) return "";

    // Prefer ID if stable
    if (el.id && !/\d/.test(el.id)) {
      let xp = `//*[@id='${el.id}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    // Prefer data-* attributes
    for (let attr of el.attributes) {
      if (attr.name.startsWith("data-") && attr.value && !/\d/.test(attr.value)) {
        let xp = `//*[@${attr.name}='${attr.value}']`;
        if (isUniqueXpath(xp)) return xp;
      }
    }

    // aria-label
    if (el.getAttribute("aria-label")) {
      let xp = `//*[@aria-label='${el.getAttribute("aria-label")}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    // text on buttons/links
    if ((el.tagName === "BUTTON" || el.tagName === "A") && el.innerText.trim()) {
      let xp = `//${el.tagName.toLowerCase()}[normalize-space(text())='${el.innerText.trim()}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    // fallback
    return buildXPathImproved(el);
  }

  // === Improved XPath ===
  function buildXPathImproved(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.tagName.toLowerCase() === "body") return "/html/body";

    if (el.id && !/\d/.test(el.id)) {
      let xp = `//*[@id='${el.id}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    for (let attr of el.attributes) {
      if (attr.name.startsWith("data-") && attr.value && !/\d/.test(attr.value)) {
        let xp = `//*[@${attr.name}='${attr.value}']`;
        if (isUniqueXpath(xp)) return xp;
      }
    }

    if (el.getAttribute("aria-label")) {
      let xp = `//*[@aria-label='${el.getAttribute("aria-label")}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    if (el.getAttribute("title")) {
      let xp = `//*[@title='${el.getAttribute("title")}']`;
      if (isUniqueXpath(xp)) return xp;
    }

    // fallback nth-of-type
    let parentPath = buildXPathImproved(el.parentNode);
    let ix = 0;
    let siblings = el.parentNode ? el.parentNode.children : [];
    for (let i = 0; i < siblings.length; i++) {
      if (siblings[i].tagName === el.tagName) ix++;
      if (siblings[i] === el) {
        let xp = parentPath + "/" + el.tagName.toLowerCase() + "[" + ix + "]";
        if (isUniqueXpath(xp)) return xp;
        return xp; // fallback even if not unique
      }
    }
    return parentPath + "/" + el.tagName.toLowerCase();
  }

  // === Best CSS Selector ===
  function getBestCss(el) {
    if (!el) return "";

    if (el.id && !/\d/.test(el.id)) {
      let css = `#${el.id}`;
      if (isUniqueCss(css)) return css;
    }

    if (el.className && typeof el.className === "string") {
      let classes = el.className.trim().split(/\s+/).filter(c => !/\d/.test(c));
      if (classes.length > 0) {
        let css = el.tagName.toLowerCase() + "." + classes.join(".");
        if (isUniqueCss(css)) return css;
      }
    }

    if (el.getAttribute("name")) {
      let css = `${el.tagName.toLowerCase()}[name='${el.getAttribute("name")}']`;
      if (isUniqueCss(css)) return css;
    }

    if (el.getAttribute("aria-label")) {
      let css = `${el.tagName.toLowerCase()}[aria-label='${el.getAttribute("aria-label")}']`;
      if (isUniqueCss(css)) return css;
    }

    if (el.getAttribute("title")) {
      let css = `${el.tagName.toLowerCase()}[title='${el.getAttribute("title")}']`;
      if (isUniqueCss(css)) return css;
    }

    // fallback
    return buildCssPath(el);
  }

  function buildCssPath(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.tagName.toLowerCase() === "body") return "body";

    let parent = el.parentNode;
    if (!parent) return el.tagName.toLowerCase();

    let siblings = Array.from(parent.children).filter(n => n.tagName === el.tagName);
    let index = siblings.indexOf(el) + 1;

    return buildCssPath(parent) + " > " + el.tagName.toLowerCase() + `:nth-of-type(${index})`;
  }

  // === Handle iframe ===
  function getFramePath(el) {
    let doc = el.ownerDocument;
    if (doc.defaultView && doc.defaultView.frameElement) {
      let frame = doc.defaultView.frameElement;
      let frameXpath = getBestLocator(frame);
      return frameXpath;
    }
    return null;
  }

  // === Handle shadow DOM ===
  function getShadowPath(el) {
    let chain = [];
    let current = el;
    while (current) {
      if (current.parentNode && current.parentNode instanceof ShadowRoot) {
        let host = current.parentNode.host;
        chain.push(host.tagName.toLowerCase());
        current = host;
      } else {
        current = current.parentNode;
      }
    }
    return chain.length ? chain.reverse().join(" >> shadow-root >> ") : null;
  }

  // === Build POM Snippet with both XPath + CSS ===
  function buildPOM(el, pageName = null) {
    let xpath = getBestLocator(el);
    let css = getBestCss(el);

    // ensure uniqueness
    if (!isUniqueXpath(xpath)) xpath = buildXPathImproved(el);
    if (!isUniqueCss(css)) css = buildCssPath(el);

    // === NEW: call NameGenerator ===
    let varName = NameGenerator.generateName(xpath, css, pageName);

    // === build list locators (for siblings of same tag) ===
    let listXpath = null;
    let listCss = null;
    if (el.parentNode) {
      let parentXpath = getBestLocator(el.parentNode);
      let parentCss = getBestCss(el.parentNode);
      if (parentXpath) listXpath = parentXpath + "/" + el.tagName.toLowerCase();
      if (parentCss) listCss = parentCss + " > " + el.tagName.toLowerCase();
    }

    return {
      xpathRaw: xpath,
      cssRaw: css,
      xpathSnippet: `@FindBy(xpath = "${xpath}")\nprivate WebElement ${varName};`,
      cssSnippet: `@FindBy(css = "${css}")\nprivate WebElement ${varName};`,

      // list versions (not shown initially)
      listXpathSnippet: listXpath
        ? `@FindBy(xpath = "${listXpath}")\nprivate List<WebElement> ${varName}List;`
        : null,
      listCssSnippet: listCss
        ? `@FindBy(css = "${listCss}")\nprivate List<WebElement> ${varName}List;`
        : null,

      varName: varName
    };
  }


  return { getBestLocator, getBestCss, buildPOM };
})();
