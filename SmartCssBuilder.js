// SmartCssBuilder.js - Robust CSS selector generator (safe & debug-friendly)
(function () {
  const MAX_ATTRSET_COMBOS = 40;
  const MAX_CLASS_COMBOS = 30;
  const ATTR_PRIORITY = ['id', 'data-test', 'data-testid', 'data-qa', 'name', 'aria-label', 'placeholder', 'title', 'role', 'type', 'value'];
  const ATTR_BLACKLIST = ['href', 'src', 'onclick', 'onload', 'tabindex', 'style', 'width', 'height'];

  function isUniqueCss(selector, el, doc) {
    try {
      const nodes = doc.querySelectorAll(selector);
      return nodes.length === 1 && nodes[0] === el;
    } catch (e) {
      return false;
    }
  }

  function cssEscapeAttr(val) {
    try {
      // prefer native escape if available
      return CSS ? `"${CSS.escape(String(val))}"` : `"${String(val).replace(/"/g, '\\"')}"`;
    } catch (e) {
      return `"${String(val).replace(/"/g, '\\"')}"`;
    }
  }

  function buildAbsoluteCss(el) {
    if (!el || !el.tagName) return '';
    const path = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== 'html') {
      const tag = node.tagName.toLowerCase();
      let idx = 1;
      let sib = node.previousElementSibling;
      while (sib) {
        if (sib.tagName && sib.tagName.toLowerCase() === tag) idx++;
        sib = sib.previousElementSibling;
      }
      path.unshift(`${tag}:nth-of-type(${idx})`);
      node = node.parentElement;
    }
    const abs = path.join(' > ');
    return abs || el.tagName.toLowerCase();
  }

  function getDataAttrs(el) {
    const out = [];
    if (!el || !el.attributes) return out;
    for (const a of Array.from(el.attributes)) {
      if (a.name && a.name.startsWith('data-') && a.value && a.value.length < 80) out.push(a);
    }
    return out;
  }

  function classCandidates(el) {
    if (!el || !el.classList) return [];
    const raw = Array.from(el.classList || []);
    // filter out hashed/dynamic classes: remove ones containing digits or very long
    const filtered = raw.filter(c => c && c.length > 0 && c.length < 30 && !/\d/.test(c));
    // keep order but unique
    return Array.from(new Set(filtered));
  }

  function attributePriorityCandidates(el) {
    const out = [];
    for (const name of ATTR_PRIORITY) {
      if (!el.hasAttribute) continue;
      const v = el.getAttribute && el.getAttribute(name);
      if (v && String(v).trim().length && String(v).length < 80) out.push({ name, value: v });
    }
    return out;
  }

  function otherAttributeCandidates(el) {
    const out = [];
    for (const a of Array.from(el.attributes || [])) {
      if (ATTR_BLACKLIST.includes(a.name)) continue;
      if (ATTR_PRIORITY.indexOf(a.name) !== -1) continue;
      if (!a.value || String(a.value).trim().length === 0) continue;
      if (String(a.value).length > 80) continue;
      out.push({ name: a.name, value: a.value });
    }
    return out;
  }

  // build simple selector for element by tag + attr
  function trySelectorList(el, doc) {
    // 1) ID (best)
    if (el.id && !/\d/.test(el.id) && el.id.length < 80) {
      const sel = `#${CSS.escape ? CSS.escape(el.id) : el.id}`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: 'id' };
    }

    // 1b) id even if has digits (sometimes still unique & stable)
    if (el.id && el.id.length < 80) {
      const sel = `#${CSS.escape ? CSS.escape(el.id) : el.id}`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: 'id-with-digits' };
    }

    // 2) data-* attributes (single)
    for (const a of getDataAttrs(el)) {
      const sel = `${el.tagName.toLowerCase()}[${a.name}=${cssEscapeAttr(a.value)}]`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: a.name };
      const sel2 = `[${a.name}=${cssEscapeAttr(a.value)}]`;
      if (isUniqueCss(sel2, el, doc)) return { selector: sel2, method: 'smart', reason: a.name };
    }

    // 3) priority attributes (single)
    for (const p of attributePriorityCandidates(el)) {
      const sel = `${el.tagName.toLowerCase()}[${p.name}=${cssEscapeAttr(p.value)}]`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: p.name };
      const sel2 = `[${p.name}=${cssEscapeAttr(p.value)}]`;
      if (isUniqueCss(sel2, el, doc)) return { selector: sel2, method: 'smart', reason: p.name };
    }

    // 4) class-based selectors (single / combo)
    const classes = classCandidates(el);
    if (classes.length > 0) {
      // try single class with tag
      for (let i = 0; i < Math.min(classes.length, 5); i++) {
        const c = classes[i];
        const sel = `${el.tagName.toLowerCase()}.${CSS.escape ? CSS.escape(c) : c}`;
        if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: 'class-single' };
        const sel2 = `.${CSS.escape ? CSS.escape(c) : c}`;
        if (isUniqueCss(sel2, el, doc)) return { selector: sel2, method: 'smart', reason: 'class-single-global' };
      }
      // try couple combos (tag + two classes)
      const limited = classes.slice(0, 4);
      for (let i = 0; i < limited.length; i++) {
        for (let j = i + 1; j < limited.length; j++) {
          const sel = `${el.tagName.toLowerCase()}.${CSS.escape ? CSS.escape(limited[i]) : limited[i]}.${CSS.escape ? CSS.escape(limited[j]) : limited[j]}`;
          if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: 'class-combo' };
        }
      }
    }

    // 5) other single attributes
    for (const attr of otherAttributeCandidates(el)) {
      const sel = `${el.tagName.toLowerCase()}[${attr.name}=${cssEscapeAttr(attr.value)}]`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: attr.name };
      const sel2 = `[${attr.name}=${cssEscapeAttr(attr.value)}]`;
      if (isUniqueCss(sel2, el, doc)) return { selector: sel2, method: 'smart', reason: attr.name };
    }

    return null;
  }

  // Try combinations of attributes (pairs)
  function tryAttributeCombos(el, doc) {
    const usable = [...attributePriorityCandidates(el), ...otherAttributeCandidates(el)];
    if (usable.length < 2) return null;

    const combos = [];
    for (let i = 0; i < usable.length; i++) {
      for (let j = i + 1; j < usable.length; j++) {
        combos.push([usable[i], usable[j]]);
        if (combos.length >= MAX_ATTRSET_COMBOS) break;
      }
      if (combos.length >= MAX_ATTRSET_COMBOS) break;
    }

    for (const set of combos) {
      const sel = `${el.tagName.toLowerCase()}[${set[0].name}=${cssEscapeAttr(set[0].value)}][${set[1].name}=${cssEscapeAttr(set[1].value)}]`;
      if (isUniqueCss(sel, el, doc)) return { selector: sel, method: 'smart', reason: 'attr-pair' };
      const sel2 = `[${set[0].name}=${cssEscapeAttr(set[0].value)}][${set[1].name}=${cssEscapeAttr(set[1].value)}]`;
      if (isUniqueCss(sel2, el, doc)) return { selector: sel2, method: 'smart', reason: 'attr-pair-global' };
    }
    return null;
  }

  // Find an ancestor with a unique selector and build a short child path from it
  function tryAncestorAnchored(el, doc, maxDepth = 6) {
    let node = el.parentElement;
    let depth = 0;
    while (node && depth < maxDepth) {
      // try to find a unique selector for the ancestor using trySelectorList
      const ancCandidate = trySelectorList(node, doc);
      if (ancCandidate && ancCandidate.selector) {
        // build child chain from ancestor -> el
        const segments = [];
        let cur = el;
        while (cur && cur !== node && cur.tagName && cur.tagName.toLowerCase() !== 'html') {
          const t = cur.tagName.toLowerCase();
          // nth-of-type among siblings of same tag
          let idx = 1;
          let sib = cur.previousElementSibling;
          while (sib) {
            if (sib.tagName && sib.tagName.toLowerCase() === t) idx++;
            sib = sib.previousElementSibling;
          }
          segments.unshift(`${t}:nth-of-type(${idx})`);
          cur = cur.parentElement;
        }
        if (segments.length === 0) return null;
        const full = `${ancCandidate.selector} > ${segments.join(' > ')}`;
        if (isUniqueCss(full, el, doc)) {
          return { selector: full, method: 'smart', reason: 'ancestor-anchor' };
        }
        // also try descendant selector (space)
        const fullDesc = `${ancCandidate.selector} ${segments.join(' ')}`;
        if (isUniqueCss(fullDesc, el, doc)) {
          return { selector: fullDesc, method: 'smart', reason: 'ancestor-descendant-anchor' };
        }
      }
      node = node.parentElement;
      depth++;
    }
    return null;
  }

  // Main exported function
  function getRobustCss(el, doc) {
    if (!el || !doc || !doc.body.contains(el)) throw new Error('Element not in document');

    console.debug('[SmartCssBuilder] start on', el);

    // quick direct attempts
    const direct = trySelectorList(el, doc);
    if (direct) {
      console.debug('[SmartCssBuilder] smart (direct):', direct.selector, 'reason=', direct.reason);
      return { selector: direct.selector, method: 'smart', reason: direct.reason };
    }

    // attribute pairs
    const attrCombo = tryAttributeCombos(el, doc);
    if (attrCombo) {
      console.debug('[SmartCssBuilder] smart (attr combo):', attrCombo.selector, 'reason=', attrCombo.reason);
      return { selector: attrCombo.selector, method: 'smart', reason: attrCombo.reason };
    }

    // class combos (global/class combos without priority)
    const classes = classCandidates(el);
    if (classes.length >= 2) {
      const combos = [];
      const max = Math.min(classes.length, 5);
      for (let i = 0; i < max; i++) {
        for (let j = i + 1; j < Math.min(max, i + 4); j++) {
          combos.push(`${el.tagName.toLowerCase()}.${CSS.escape ? CSS.escape(classes[i]) : classes[i]}.${CSS.escape ? CSS.escape(classes[j]) : classes[j]}`);
        }
      }
      for (const sel of combos.slice(0, MAX_CLASS_COMBOS)) {
        if (isUniqueCss(sel, el, doc)) {
          console.debug('[SmartCssBuilder] smart (class combo):', sel);
          return { selector: sel, method: 'smart', reason: 'class-combo' };
        }
      }
    }

    // ancestor based anchor
    const anchored = tryAncestorAnchored(el, doc);
    if (anchored) {
      console.debug('[SmartCssBuilder] smart (ancestor anchored):', anchored.selector, 'reason=', anchored.reason);
      return { selector: anchored.selector, method: 'smart', reason: anchored.reason };
    }

    // final fallback - absolute nth-of-type chain
    const abs = buildAbsoluteCss(el);
    console.warn('[SmartCssBuilder] fallback absolute:', abs);
    return { selector: abs, method: 'fallback', reason: 'absolute' };
  }

  // expose API
  window.SmartCssBuilder = {
    getRobustCss: getRobustCss
  };
})();
