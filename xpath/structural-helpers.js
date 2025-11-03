// structural-helpers.js
(function () {
window.SmartXpathCore = window.SmartXpathCore || {};
const { q, normalizeText, looksDynamic } = SmartXpathCore.helpers;
const { classTokenPred, uniquelyLocate, getXPathRoot } = SmartXpathCore.xpathUtils;

function findStableAncestor(el, maxUp = 8, doc) {
  let node = el;
  const tgtTag = el.tagName ? el.tagName.toLowerCase() : '*';
  const rootDoc = getXPathRoot(el, doc);

  for (let depth = 0; node && depth < maxUp; depth++, node = node.parentElement) {
    try {
      const candidates = [];

      if (node.className && String(node.className).trim()) {
        const cl = String(node.className).trim();
        candidates.push(`//${node.tagName.toLowerCase()}[@class=${q(cl)}]`);
        const tokenPred = classTokenPred(cl, 3);
        if (tokenPred) candidates.push(`//${node.tagName.toLowerCase()}[${tokenPred}]`);
      }

      if (node.id && !looksDynamic(node.id)) {
        candidates.push(`//*[@id=${q(node.id)}]`);
      }

      for (const a of Array.from(node.attributes || [])) {
        const name = a.name; const val = String(a.value || '').trim();
        if (!val) continue;
        if (name.startsWith('data-') && !looksDynamic(val)) candidates.push(`//*[@${name}=${q(val)}]`);
        if ((name === 'aria-label' || name === 'role') && !looksDynamic(val)) candidates.push(`//*[@${name}=${q(val)}]`);
      }

      for (const cand of candidates) {
        const candTag = `${cand}//${tgtTag}`;
        if (uniquelyLocate(candTag, el, rootDoc)) return { node, xpath: cand };
        const txt = normalizeText(el.textContent || '');
        if (txt && txt.length > 0) {
          const short = txt.slice(0, Math.min(35, txt.length));
          const candTagContains = `${cand}//${tgtTag}[contains(normalize-space(.),${q(short)})]`;
          if (uniquelyLocate(candTagContains, el, rootDoc)) return { node, xpath: cand };
        }
        if (uniquelyLocate(cand, node, rootDoc)) return { node, xpath: cand };
      }
    } catch (outer) {}
  }
  return null;
}

SmartXpathCore.structural = { findStableAncestor };
})();
