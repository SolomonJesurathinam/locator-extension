(function (ns) {
  ns.findStableAncestor = function (el, maxUp = 8, doc) {
    let node = el;
    const tgtTag = el.tagName ? el.tagName.toLowerCase() : '*';
    const rootDoc = ns.getXPathRoot(el, doc);

    for (let depth = 0; node && depth < maxUp; depth++, node = node.parentElement) {
      try {
        const candidates = [];

        if (node.className && String(node.className).trim()) {
          const cl = String(node.className).trim();
          candidates.push(`//${node.tagName.toLowerCase()}[@class=${ns.q(cl)}]`);
          const tokenPred = ns.classTokenPred(cl, 3);
          if (tokenPred) candidates.push(`//${node.tagName.toLowerCase()}[${tokenPred}]`);
        }

        if (node.id && !ns.looksDynamic(node.id)) {
          candidates.push(`//*[@id=${ns.q(node.id)}]`);
        }

        for (const a of Array.from(node.attributes || [])) {
          const name = a.name; const val = String(a.value || '').trim();
          if (!val) continue;
          if (name.startsWith('data-') && !ns.looksDynamic(val)) candidates.push(`//*[@${name}=${ns.q(val)}]`);
          if ((name === 'aria-label' || name === 'role') && !ns.looksDynamic(val)) candidates.push(`//*[@${name}=${ns.q(val)}]`);
        }

        for (const cand of candidates) {
          try {
            const candTag = `${cand}//${tgtTag}`;
            if (ns.uniquelyLocate(candTag, el, rootDoc)) return { node, xpath: cand };

            const txt = ns.normalizeText(el.textContent || '');
            if (txt && txt.length > 0) {
              const short = txt.slice(0, Math.min(35, txt.length));
              const candTagContains = `${cand}//${tgtTag}[contains(normalize-space(.),${ns.q(short)})]`;
              if (ns.uniquelyLocate(candTagContains, el, rootDoc)) return { node, xpath: cand };
            }
            if (ns.uniquelyLocate(cand, node, rootDoc)) return { node, xpath: cand };
          } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
    }
    return null;
  };
})(window._SmartXpath);
