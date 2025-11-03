// xpath-utils.js
(function () {
    window.SmartXpathCore = window.SmartXpathCore || {};
const { q, normalizeText, looksDynamic } = SmartXpathCore.helpers;

function classTokenPred(classString, limit = 3) {
  if (!classString) return '';
  const toks = String(classString).split(/\s+/).filter(Boolean).slice(0, limit);
  if (!toks.length) return '';
  return toks.map(t => `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`).join(' and ');
}

function getXPathRoot(el, doc) {
  if (doc) return doc;
  const root = el && el.getRootNode && el.getRootNode();
  if (root && root.nodeType === 11) return root;
  return (el && el.ownerDocument) || document;
}

function uniquelyLocate(xpath, el, doc) {
  try {
    const root = getXPathRoot(el, doc);
    const res = root.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    return res.snapshotLength === 1 && res.snapshotItem(0) === el;
  } catch (e) {
    return false;
  }
}

function classTokenPredSmart(el, doc, limit = 3) {
  if (!el) return '';
  const cls = (el.getAttribute && el.getAttribute('class') || '').trim();
  if (!cls) return '';
  const toks = cls.split(/\s+/).filter(Boolean);
  for (const t of toks) {
    if (/^[a-zA-Z_-]*\d+[a-zA-Z_-]*$/.test(t)) continue;
    const singlePred = `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`;
    const xp = `//${el.tagName.toLowerCase()}[${singlePred}]`;
    if (uniquelyLocate(xp, el, doc)) return singlePred;
  }
  const staticToks = toks.filter(t => !/^[a-zA-Z_-]*\d+[a-zA-Z_-]*$/.test(t));
  const finalTokens = staticToks.length ? staticToks.slice(0, limit) : toks.slice(0, limit);
  return finalTokens.map(t => `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`).join(' and ');
}

function buildAbsolutePath(el) {
  const parts = [];
  let node = el;
  while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== 'html') {
    const tag = node.tagName.toLowerCase();
    let idx = 1;
    let sib = node.previousSibling;
    while (sib) {
      if (sib.nodeType === 1 && sib.nodeName === node.nodeName) idx++;
      sib = sib.previousSibling;
    }
    parts.unshift(`${tag}[${idx}]`);
    node = node.parentElement;
  }
  return '/' + parts.join('/');
}

SmartXpathCore.xpathUtils = { classTokenPred, classTokenPredSmart, getXPathRoot, uniquelyLocate, buildAbsolutePath };

})();
