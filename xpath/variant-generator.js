// variant-generator.js
(function () {
  window.SmartXpathCore = window.SmartXpathCore || {};

  const { getXPathRoot } = SmartXpathCore.xpathUtils;
  const {
    simplifyXpath,
    simplifyXpathNoText,
    buildBasePattern
  } = SmartXpathCore.builders;

  // --- helper: count how many elements match a given XPath ---
  function countMatches(xpath, el, doc) {
    try {
      const root = getXPathRoot(el, doc);
      const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      return res.snapshotLength;
    } catch {
      return 0;
    }
  }

  // --- helper: find 1-based index of element among matches ---
  function findElementIndex(xpath, el, doc) {
    try {
      const root = getXPathRoot(el, doc);
      const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < res.snapshotLength; i++) {
        if (res.snapshotItem(i) === el) return i + 1; // 1-based index
      }
    } catch {}
    return 1;
  }

  // --- main variant builder ---
  function getXPathVariants(el, doc) {
    if (!el) {
      return {
        unique: "",
        uniqueNoText: "",
        indexed: "",
        list: ""
      };
    }

    // 1️⃣ Simplified unique version (text-aware)
    const uniqueSimplified = simplifyXpath(el, doc) || "";

    // 2️⃣ Simplified unique version (no-text)
    const uniqueSimplifiedNoText = simplifyXpathNoText(el, doc) || "";

    // 3️⃣ Base pattern (used for indexed + list)
    const base = buildBasePattern(el, doc);
    if (!base) {
      return {
        unique: uniqueSimplified,
        uniqueNoText: uniqueSimplifiedNoText,
        indexed: "",
        list: ""
      };
    }

    // 4️⃣ Count duplicates and build indexed variant
    const count = countMatches(base, el, doc);
    const index = findElementIndex(base, el, doc);
    const indexed = count > 1 ? `(${base})[${index}]` : base;

    // 5️⃣ Reusable list pattern (always base)
    const list = base;

    // ✅ Return all four
    return {
      unique: uniqueSimplified,
      uniqueNoText: uniqueSimplifiedNoText,
      indexed: indexed,
      list: list
    };
  }

  SmartXpathCore.variants = { getXPathVariants };
})();
