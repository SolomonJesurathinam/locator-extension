// variant-generator.js
(function () {
window.SmartXpathCore = window.SmartXpathCore || {};

const { getXPathRoot } = SmartXpathCore.xpathUtils;
const { getRobustXPath, simplifyXpath, buildBasePattern } = SmartXpathCore.builders;

function countMatches(xpath, el, doc) {
  try {
    const root = getXPathRoot(el, doc);
    const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    return res.snapshotLength;
  } catch (e) {
    return 0;
  }
}

function findElementIndex(xpath, el, doc) {
  try {
    const root = getXPathRoot(el, doc);
    const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < res.snapshotLength; i++) {
      if (res.snapshotItem(i) === el) return i + 1; // 1-based index
    }
  } catch (e) {}
  return 1;
}

function getXPathVariants(el, doc) {
  // Always compute the simplified unique version directly
  const uniqueSimplified = simplifyXpath(el, doc);

  // Build a general base pattern (non-unique)
  const base = buildBasePattern(el, doc);
  if (!base) {
    return {
      unique: uniqueSimplified || '',
      indexed: '',
      list: ''
    };
  }

  // Count how many elements match this base
  const count = countMatches(base, el, doc);
  const index = findElementIndex(base, el, doc);

  // Indexed version (when duplicates exist)
  const indexed = count > 1 ? `(${base})[${index}]` : base;

  // List version (general reusable pattern)
  const list = base;

  // ✅ Always return simplifyXpath() output as the 'unique' one
  return {
    unique: uniqueSimplified,
    indexed: indexed,
    list: list
  };
}

SmartXpathCore.variants = { getXPathVariants };
})();
