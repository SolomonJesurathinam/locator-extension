(function (ns) {
  ns.classTokenPred = function (classString, limit = 3) {
    if (!classString) return '';
    const toks = String(classString).split(/\s+/).filter(Boolean).slice(0, limit);
    if (!toks.length) return '';
    return toks.map(t => `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`).join(' and ');
  };

  ns.getXPathRoot = function (el, doc) {
    if (doc) return doc;
    const root = el && el.getRootNode && el.getRootNode();
    if (root && root.nodeType === 11) return root;
    return (el && el.ownerDocument) || document;
  };

  ns.uniquelyLocate = function (xpath, el, doc) {
    try {
      const root = ns.getXPathRoot(el, doc);
      const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      return res.snapshotLength === 1 && res.snapshotItem(0) === el;
    } catch {
      return false;
    }
  };

  ns.classTokenPredSmart = function (el, doc, limit = 3) {
    if (!el) return '';
    const cls = (el.getAttribute && el.getAttribute('class') || '').trim();
    if (!cls) return '';
    const toks = cls.split(/\s+/).filter(Boolean);
    for (const t of toks) {
      if (/^[a-zA-Z_-]*\d+[a-zA-Z_-]*$/.test(t)) continue;
      const singlePred = `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`;
      const xp = `//${el.tagName.toLowerCase()}[${singlePred}]`;
      if (ns.uniquelyLocate(xp, el, doc)) return singlePred;
    }
    const staticToks = toks.filter(t => !/^[a-zA-Z_-]*\d+[a-zA-Z_-]*$/.test(t));
    const finalTokens = staticToks.length ? staticToks.slice(0, limit) : toks.slice(0, limit);
    return finalTokens.map(t => `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`).join(' and ');
  };
})(window._SmartXpath);
