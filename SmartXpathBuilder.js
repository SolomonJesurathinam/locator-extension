(function () {
  // Expose as window.SmartXpathBuilder
  const MAX_ITER = 2000;             // safety iteration cap
  const MAX_ATTRSET_COMBOS = 40;     // limit attribute-set combos
  const MAX_TEXT_LENGTH = 60;        // ignore ancestor text longer than this
  const ATTR_PRIORITY = ['name', 'id', 'class', 'aria-label', 'placeholder', 'title', 'type', 'value'];
  const ATTR_BLACKLIST = ['href', 'src', 'onclick', 'onload', 'tabindex', 'width', 'height', 'style', 'size', 'maxlength'];

  /* ------------------ small XPath wrapper (helpers similar to Robula) ------------------ */
  function XPathObj(value) {
    this.value = value;
  }
  XPathObj.prototype.getValue = function () { return this.value; };
  XPathObj.prototype.startsWith = function (p) { return this.value.indexOf(p) === 0; };
  XPathObj.prototype.substring = function (n) { return this.value.substring(n); };
  XPathObj.prototype.getLength = function () {
    const parts = this.value.split('/');
    let len = 0;
    for (const p of parts) if (p) len++;
    return len;
  };
  XPathObj.prototype.headHasAnyPredicates = function () {
    const parts = this.value.split('/');
    return parts[2] && parts[2].indexOf('[') !== -1;
  };
  XPathObj.prototype.headHasPositionPredicate = function () {
    const parts = this.value.split('/');
    if (!parts[2]) return false;
    const head = parts[2];
    return /\[ *\d+ *\]/.test(head) || head.includes('position(') || head.includes('last(');
  };
  XPathObj.prototype.headHasTextPredicate = function () {
    const parts = this.value.split('/');
    return parts[2] && (parts[2].includes('text(') || parts[2].includes('contains('));
  };
  XPathObj.prototype.addPredicateToHead = function (pred) {
    const parts = this.value.split('/');
    if (!parts[2]) return this.value;
    parts[2] = parts[2] + pred;
    this.value = parts.join('/');
  };

  /* ------------------ Helpers ------------------ */
  function escapeXPathText(s) {
    if (s.indexOf("'") === -1) return `'${s}'`;
    if (s.indexOf('"') === -1) return `"${s}"`;
    const parts = s.split("'");
    return "concat(" + parts.map((p, i) => (i ? `,"'",` : "") + `'${p}'`).join("") + ")";
  }

  function normalizeText(s) {
    if (!s) return '';
    return s.replace(/\s+/g, ' ').trim();
  }

  function isMeaningfulText(s) {
    if (!s) return false;
    const t = normalizeText(s);
    if (!t) return false;
    if (t.length > MAX_TEXT_LENGTH) return false;
    // ignore likely CSS/style blobs
    if (/[{};=:#%]/.test(t) && /[a-zA-Z]/.test(t) === false) return false;
    // require at least one letter to avoid numbers-only heuristics
    if (!/[a-zA-Z]/.test(t)) return false;
    return true;
  }

  function uniqBy(arr, keyFn) {
    const seen = new Set();
    const out = [];
    for (const v of arr) {
      const k = keyFn ? keyFn(v) : v;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(v);
      }
    }
    return out;
  }

  function getAncestor(element, index) {
    let node = element;
    for (let i = 0; i < index; i++) {
      if (!node) break;
      node = node.parentElement;
    }
    return node || null;
  }
  function getAncestorCount(element) {
    let count = 0, node = element;
    while (node && node.parentElement) { count++; node = node.parentElement; }
    return count;
  }

  function uniquelyLocate(xpath, element, doc) {
    try {
      const res = doc.evaluate(xpath, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      return res.snapshotLength === 1 && res.snapshotItem(0) === element;
    } catch (err) {
      // invalid xpath -> not unique
      return false;
    }
  }

  /* ------------------ Transformations (ROBULA+-like) ------------------ */

  // Replace initial * with tag name of ancestor at depth
  function transfConvertStar(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || !xPathObj.getValue) return out;
      if (!xPathObj.startsWith('//*')) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (!anc) return out;
      out.push(new XPathObj('//' + anc.tagName.toLowerCase() + xPathObj.substring(3)));
    } catch (e) { /* ignore */ }
    return out;
  }

  // Add id predicate to head (if no other predicates)
  function transfAddId(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || xPathObj.headHasAnyPredicates()) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (anc && anc.id && anc.id.trim()) {
        // only use id if it results in shorter / plausible predicate (no huge dynamic ids)
        out.push((function () { const nx = new XPathObj(xPathObj.getValue()); nx.addPredicateToHead(`[@id=${escapeXPathText(anc.id)}]`); return nx; })());
      }
    } catch (e) {}
    return out;
  }

  // Add text predicate (only when meaningful short text)
  function transfAddText(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || xPathObj.headHasPositionPredicate() || xPathObj.headHasTextPredicate()) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (!anc) return out;
      const txt = normalizeText(anc.textContent || '');
      if (isMeaningfulText(txt)) {
        const nx = new XPathObj(xPathObj.getValue());
        // choose contains(normalize-space(.), 'snippet') rather than whole content
        const snippet = txt.length > 40 ? txt.slice(0, 40) : txt;
        nx.addPredicateToHead(`[contains(normalize-space(.),${escapeXPathText(snippet)})]`);
        out.push(nx);
      }
    } catch (e) {}
    return out;
  }

  // Add single attribute predicates (prioritized attrs first)
  function transfAddAttribute(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || xPathObj.headHasAnyPredicates()) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (!anc || !anc.attributes) return out;

      // attribute priority list
      for (const name of ATTR_PRIORITY) {
        if (anc.hasAttribute && anc.hasAttribute(name)) {
          const v = anc.getAttribute(name);
          if (v && String(v).trim().length > 0 && String(v).length < 80) {
            const nx = new XPathObj(xPathObj.getValue());
            nx.addPredicateToHead(`[@${name}=${escapeXPathText(v)}]`);
            out.push(nx);
            break;
          }
        }
      }

      // add other single attributes (not blacklisted)
      for (const a of Array.from(anc.attributes)) {
        if (ATTR_BLACKLIST.indexOf(a.name) !== -1) continue;
        if (ATTR_PRIORITY.indexOf(a.name) !== -1) continue;
        if (!a.value || String(a.value).trim().length === 0) continue;
        if (String(a.value).length > 80) continue;
        const nx = new XPathObj(xPathObj.getValue());
        nx.addPredicateToHead(`[@${a.name}=${escapeXPathText(a.value)}]`);
        out.push(nx);
      }
    } catch (e) {}
    return out;
  }

  // Add combinations of attributes (power set), but controlled and filtered
  function transfAddAttributeSet(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || xPathObj.headHasAnyPredicates()) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (!anc || !anc.attributes) return out;

      // gather usable attributes
      const usable = [];
      for (const a of Array.from(anc.attributes)) {
        if (!a.value || String(a.value).trim().length === 0) continue;
        if (ATTR_BLACKLIST.indexOf(a.name) !== -1) continue;
        // skip very long or CSS-like values
        const val = String(a.value);
        if (val.length > 80) continue;
        if (/[{};]{1,}/.test(val)) continue;
        // skip purely numeric
        if (/^[0-9]+$/.test(val)) continue;
        usable.push({ name: a.name, value: val });
      }

      // prefer priority attributes first (ensure they appear)
      usable.sort((a, b) => {
        const ai = ATTR_PRIORITY.indexOf(a.name); const bi = ATTR_PRIORITY.indexOf(b.name);
        if (ai === -1 && bi === -1) return a.name.localeCompare(b.name);
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      });

      // generate combinations of sizes 2 and 3 only (limit total combos)
      const combos = [];
      const n = usable.length;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          combos.push([usable[i], usable[j]]);
          if (combos.length >= MAX_ATTRSET_COMBOS) break;
          for (let k = j + 1; k < n; k++) {
            combos.push([usable[i], usable[j], usable[k]]);
            if (combos.length >= MAX_ATTRSET_COMBOS) break;
          }
          if (combos.length >= MAX_ATTRSET_COMBOS) break;
        }
        if (combos.length >= MAX_ATTRSET_COMBOS) break;
      }

      for (const set of combos) {
        let pred = '[';
        pred += set.map(x => `@${x.name}=${escapeXPathText(x.value)}`).join(' and ');
        pred += ']';
        const nx = new XPathObj(xPathObj.getValue());
        nx.addPredicateToHead(pred);
        out.push(nx);
      }
    } catch (e) {}
    return out;
  }

  // Add positional index predicate for the ancestor node
  function transfAddPosition(xPathObj, element) {
    const out = [];
    try {
      if (!xPathObj || xPathObj.headHasPositionPredicate()) return out;
      const anc = getAncestor(element, xPathObj.getLength() - 1);
      if (!anc || !anc.parentNode) return out;

      // compute index among same-tag siblings
      const tag = anc.tagName;
      let idx = 1;
      const siblings = Array.from(anc.parentNode.children);
      for (const s of siblings) {
        if (s === anc) break;
        if (s.tagName === anc.tagName) idx++;
      }
      const nx = new XPathObj(xPathObj.getValue());
      nx.addPredicateToHead('[' + idx + ']');
      out.push(nx);
    } catch (e) {}
    return out;
  }

  // Add a higher level variant: increase the level of the head wildcard
  function transfAddLevel(xPathObj, element) {
    const out = [];
    try {
      if (xPathObj.getLength() - 1 < getAncestorCount(element)) {
        const newV = '//*' + xPathObj.substring(1);
        out.push(new XPathObj(newV));
      }
    } catch (e) {}
    return out;
  }

  /* ------------------ The main search loop ------------------ */
  function getRobustXPath(element, doc) {
    if (!element || !doc || !doc.body.contains(element)) {
      throw new Error('Element not in document');
    }

    console.debug('[SmartXpathBuilder] start on', element);

    const xPathList = [new XPathObj('//*')];
    const visited = new Set();
    let iterations = 0;

    while (xPathList.length > 0) {
      const xPath = xPathList.shift();
      const key = xPath.getValue();
      if (visited.has(key)) continue;
      visited.add(key);

      iterations++;
      if (iterations > MAX_ITER) {
        console.warn('[SmartXpathBuilder] reached iteration cap', MAX_ITER, '— giving up and falling back');
        break;
      }

      // Apply transforms in ROBULA+ order
      let candidates = [];
      candidates = candidates.concat(transfConvertStar(xPath, element));
      candidates = candidates.concat(transfAddId(xPath, element));
      candidates = candidates.concat(transfAddText(xPath, element));
      candidates = candidates.concat(transfAddAttribute(xPath, element));
      candidates = candidates.concat(transfAddAttributeSet(xPath, element));
      candidates = candidates.concat(transfAddPosition(xPath, element));
      candidates = candidates.concat(transfAddLevel(xPath, element));

      // deduplicate candidates by value
      candidates = uniqBy(candidates, c => c.getValue());

      // test candidates — return the first that uniquely locates element
      for (const c of candidates) {
        const v = c.getValue();
        // quick skip invalid/empty
        if (!v || typeof v !== 'string') continue;
        try {
          if (uniquelyLocate(v, element, doc)) {
            console.debug('[SmartXpathBuilder] found unique:', v, 'after', iterations, 'iters');
            return v;
          }
        } catch (e) {
          // ignore invalid xpaths
        }
        // otherwise push for further refinement
        if (!visited.has(v)) xPathList.push(c);
      }
    }

    // fallback to absolute path (last resort)
    const fallback = buildAbsolutePath(element);
    console.warn('[SmartXpathBuilder] fallback absolute:', fallback);
    return fallback;
  }

  function buildAbsolutePath(el) {
    if (!el || !el.tagName) return '';
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== 'html') {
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
    return '/' + parts.join('/');
  }

  // expose globally
  window.SmartXpathBuilder = {
    getRobustXpath: getRobustXPath,
    // expose internals for debugging if needed
    __debug: {
      MAX_ITER, MAX_ATTRSET_COMBOS, ATTR_PRIORITY, ATTR_BLACKLIST
    }
  };
})();
