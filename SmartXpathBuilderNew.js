window._SmartXpath = window._SmartXpath || {};

(function (ns) {
  ns.MAX_TEXT_LENGTH = 60;
  ns.ATTR_PRIORITY = [
    'name', 'id', 'class', 'data-testid', 'data-test',
    'aria-label', 'placeholder', 'title', 'role', 'type', 'value'
  ];
  ns.ATTR_BLACKLIST = [
    'href', 'src', 'onclick', 'onload', 'tabindex',
    'width', 'height', 'style', 'size', 'maxlength'
  ];
})(window._SmartXpath);


(function (ns) {
  ns.q = function (s) {
    s = String(s || '');
    if (s.indexOf("'") === -1) return `'${s}'`;
    if (s.indexOf('"') === -1) return `"${s}"`;
    const parts = s.split("'");
    return "concat(" + parts.map((p, i) => (i ? `,\"'\",` : "") + `'${p}'`).join("") + ")";
  };

  ns.normalizeText = function (s) {
    if (!s) return '';
    return String(s).replace(/\s+/g, ' ').trim();
  };

  ns.isMeaningfulText = function (s) {
    const t = ns.normalizeText(s);
    if (!t || t.length > ns.MAX_TEXT_LENGTH) return false;
    if (!/[a-zA-Z]/.test(t)) return false;
    if (/[{};=:#%]/.test(t) && !/[a-zA-Z]/.test(t)) return false;
    return true;
  };

  ns.looksDynamic = function (v) {
    if (!v) return false;
    const s = String(v).trim();
    if (/^[0-9]+$/.test(s)) return true;
    if (s.length >= 24 && /[0-9a-f]{8,}/i.test(s)) return true;
    if (/[_-]\d+$/.test(s)) return true;
    if (/(tmp|sess|guid|token|uid|rid|auto|gen|rand)/i.test(s)) return true;
    if (/^[a-z]{1,3}\d{2,}|^\d+[a-z]{2,}/i.test(s) && s.length < 10) return true;
    return false;
  };
})(window._SmartXpath);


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


(function (ns) {
  ns.buildAbsolutePath = function (el) {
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
  };
})(window._SmartXpath);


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

            const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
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


(function (ns) {
  ns.getRobustXPath = function (el, doc) {
    if (!el) throw new Error('Element not provided');
    const tag = el.tagName ? el.tagName.toLowerCase() : '*';
    const normText = ns.normalizeText(el.textContent || '');
    const shortText = normText ? normText.slice(0, Math.min(60, normText.length)) : '';


    if (el.id && !ns.looksDynamic(el.id)) {
      const xp = `//*[@id=${ns.q(el.id)}]`;
      if (ns.uniquelyLocate(xp, el, doc)) return xp;
    }

    for (const a of ns.ATTR_PRIORITY) {
      try {
        if (el.hasAttribute && el.hasAttribute(a)) {
          const v = String(el.getAttribute(a) || '').trim();
          if (!v || ns.looksDynamic(v) || v.length > 200) continue;
          const textTags = ['a', 'button', 'div', 'span', 'p', 'li', 'h1','h2','h3','h4','h5','h6'];
          if (textTags.includes(tag) && ns.isMeaningfulText(shortText)) {
            const xpExact = `//${tag}[normalize-space(.)=${ns.q(shortText)}]`;
            if (ns.uniquelyLocate(xpExact, el, doc)) return xpExact;
            const xpContains = `//${tag}[contains(normalize-space(.),${ns.q(shortText)})]`;
            if (ns.uniquelyLocate(xpContains, el, doc)) return xpContains;
          }

          if (a === 'class') {
            const pred = ns.classTokenPredSmart(el, doc, 3) || ns.classTokenPred(v, 3);
            if (pred) {
              const xp1 = `//${tag}[${pred}]`;
              if (ns.uniquelyLocate(xp1, el, doc)) return xp1;
              if (shortText) {
                const xp2 = `//${tag}[${pred} and contains(normalize-space(.),${ns.q(shortText)})]`;
                if (ns.uniquelyLocate(xp2, el, doc)) return xp2;
              }
            }
          } else {
            const xp1 = `//${tag}[@${a}=${ns.q(v)}]`;
            if (ns.uniquelyLocate(xp1, el, doc)) return xp1;
            if (shortText) {
              const xp2 = `//${tag}[@${a}=${ns.q(v)} and contains(normalize-space(.),${ns.q(shortText)})]`;
              if (ns.uniquelyLocate(xp2, el, doc)) return xp2;
            }
          }
        }
      } catch { }
    }

    const ancInfo = ns.findStableAncestor(el, 6, doc);
    if (ancInfo) {
      const base = ancInfo.xpath;
      if (shortText) {
        const xp1 = `${base}//${tag}[contains(normalize-space(.),${ns.q(shortText)})]`;
        if (ns.uniquelyLocate(xp1, el, doc)) return xp1;
      }
      const xp2 = `${base}//${tag}`;
      if (ns.uniquelyLocate(xp2, el, doc)) return xp2;
    }

    return ns.buildAbsolutePath(el);
  };
})(window._SmartXpath);


(function (ns) {
  window.SmartXpathBuilder = {
    getRobustXPath: ns.getRobustXPath,
    getRobustXpath: ns.getRobustXPath
  };
})(window._SmartXpath);
