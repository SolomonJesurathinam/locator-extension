(function () {
  const MAX_TEXT_LENGTH = 60;
  const ATTR_PRIORITY = [
    'name', 'id', 'class', 'data-testid', 'data-test',
    'aria-label', 'placeholder', 'title', 'role', 'type', 'value'
  ];
  const ATTR_BLACKLIST = [
    'href', 'src', 'onclick', 'onload', 'tabindex',
    'width', 'height', 'style', 'size', 'maxlength'
  ];

  // ---------- helpers ----------
  function q(s) {
    s = String(s || '');
    if (s.indexOf("'") === -1) return `'${s}'`;
    if (s.indexOf('"') === -1) return `"${s}"`;
    const parts = s.split("'");
    return "concat(" + parts.map((p, i) => (i ? `,"'",` : "") + `'${p}'`).join("") + ")";
  }

  function normalizeText(s) {
    if (!s) return '';
    return String(s)
      .replace(/\u00A0/g, ' ')   // convert non-breaking spaces to normal
      .replace(/\s+/g, ' ')      // collapse multiple spaces
      .trim();
  }

  function isMeaningfulText(s) {
    const t = normalizeText(s);
    if (!t || t.length > MAX_TEXT_LENGTH) return false;
    if (!/[a-zA-Z]/.test(t)) return false;
    if (/[{};=:#%]/.test(t) && !/[a-zA-Z]/.test(t)) return false;
    return true;
  }

  function looksDynamic(v) {
    if (!v) return false;
    const s = String(v).trim();
    if (/^[0-9]+$/.test(s)) return true;
    if (s.length >= 24 && /[0-9a-f]{8,}/i.test(s)) return true;
    if (/[_-]\d+$/.test(s)) return true;
    if (/(tmp|sess|guid|token|uid|rid|auto|gen|rand)/i.test(s)) return true;
    if (/^[a-z]{1,3}\d{2,}|^\d+[a-z]{2,}/i.test(s) && s.length < 10) return true;
    return false;
  }

  function classTokenPred(classString, limit = 3) {
    if (!classString) return '';
    const toks = String(classString).split(/\s+/).filter(Boolean).slice(0, limit);
    if (!toks.length) return '';
    return toks.map(t => `contains(concat(' ', normalize-space(@class), ' '), ' ${t} ')`).join(' and ');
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

  // ---------- structural helpers ----------
  function findStableAncestor(el, maxUp = 8, doc) {
    // returns { node, xpath } only when the anchor is validated to be useful for the element tag
    let node = el;
    const tgtTag = el.tagName ? el.tagName.toLowerCase() : '*';
    const rootDoc = getXPathRoot(el, doc);

    for (let depth = 0; node && depth < maxUp; depth++, node = node.parentElement) {
      try {
        // gather candidate anchor xpaths for this node in preferred order
        const candidates = [];

        // 1) If node has single class value exactly equal (useful when node.className === 'element-companyId')
        if (node.className && String(node.className).trim()) {
          const cl = String(node.className).trim();
          // exact class attribute match (rare but precise)
          candidates.push(`//${node.tagName.toLowerCase()}[@class=${q(cl)}]`);
          // contains token style
          const tokenPred = classTokenPred(cl, 3);
          if (tokenPred) candidates.push(`//${node.tagName.toLowerCase()}[${tokenPred}]`);
        }

        // 2) ID anchor
        if (node.id && !looksDynamic(node.id)) {
          candidates.push(`//*[@id=${q(node.id)}]`);
        }

        // 3) data-* or aria attributes
        for (const a of Array.from(node.attributes || [])) {
          const name = a.name; const val = String(a.value || '').trim();
          if (!val) continue;
          if (name.startsWith('data-') && !looksDynamic(val)) candidates.push(`//*[@${name}=${q(val)}]`);
          if ((name === 'aria-label' || name === 'role') && !looksDynamic(val)) candidates.push(`//*[@${name}=${q(val)}]`);
        }

        // test candidates: prefer the first candidate that is *useful* for locating the element's tag
        for (const cand of candidates) {
          try {
            // test a couple of variants: candidate + //tag, candidate + descendant [contains text], candidate alone
            const candTag = `${cand}//${tgtTag}`;
            if (uniquelyLocate(candTag, el, rootDoc)) {
              return { node, xpath: cand };
            }
            // if tag + shortText is available, test that too (helps inputs under anchor)
            const txt = normalizeText(el.textContent || '');
            if (txt && txt.length > 0) {
              const short = txt.slice(0, Math.min(35, txt.length));
              const candTagContains = `${cand}//${tgtTag}[contains(normalize-space(.),${q(short)})]`;
              if (uniquelyLocate(candTagContains, el, rootDoc)) {
                return { node, xpath: cand };
              }
            }
            // as last resort test candidate itself if it uniquely equals node (rare)
            if (uniquelyLocate(cand, node, rootDoc)) {
              return { node, xpath: cand };
            }
          } catch (ee) { /* ignore candidate error and try next */ }
        }
      } catch (outer) { /* ignore this node and continue up */ }
    }
    return null;
  }


  // ---------- main ----------
  function getRobustXPath(el, doc) {
    if (!el) throw new Error('Element not provided');
    const tag = el.tagName ? el.tagName.toLowerCase() : '*';
    const text = normalizeText(el.textContent || '');
    const shortText = text ? text.slice(0, Math.min(40, text.length)) : '';

    // 1) Direct ID
    if (el.id && !looksDynamic(el.id)) {
      const xp = `//*[@id=${q(el.id)}]`;
      if (uniquelyLocate(xp, el, doc)) return xp;
    }

    // 2) Leaf attribute heuristics (prioritized + text-aware)
    for (const a of ATTR_PRIORITY) {
      try {
        if (el.hasAttribute && el.hasAttribute(a)) {
          const v = String(el.getAttribute(a) || '').trim();
          if (!v || looksDynamic(v) || v.length > 200) continue;

          // --- if the element has meaningful text and is clickable or label-like, prefer text over class
          const textTags = ['a', 'button', 'div', 'span', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
          if (textTags.includes(tag) && isMeaningfulText(shortText)) {
            // try text first
            const xpExact = `//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(shortText)}]`;
            if (uniquelyLocate(xpExact, el, doc)) return xpExact;

            const xpContains = `//${tag}[contains(normalize-space(translate(., '\u00A0', ' ')),${q(shortText)})]`;
            if (uniquelyLocate(xpContains, el, doc)) return xpContains;
          }

          // --- normal attribute heuristics
          if (a === 'class') {
            const pred = classTokenPredSmart(el, doc, 3) || classTokenPred(v, 3);
            if (pred) {
              const xp1 = `//${tag}[${pred}]`;
              if (uniquelyLocate(xp1, el, doc)) return xp1;
              if (shortText) {
                const xp2 = `//${tag}[${pred} and contains(normalize-space(.),${q(shortText)})]`;
                if (uniquelyLocate(xp2, el, doc)) return xp2;
              }
            }
          } else {
            const xp1 = `//${tag}[@${a}=${q(v)}]`;
            if (uniquelyLocate(xp1, el, doc)) return xp1;
            if (shortText) {
              const xp2 = `//${tag}[@${a}=${q(v)} and contains(normalize-space(.),${q(shortText)})]`;
              if (uniquelyLocate(xp2, el, doc)) return xp2;
            }
          }
        }
      } catch (e) { /* ignore safely */ }
    }


    // 2.5) Prefer visible text when element is textual and readable
    try {
      const textTags = ['a', 'button', 'div', 'span', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
      if (textTags.includes(tag) && isMeaningfulText(shortText)) {
        const xpExact = `//${tag}[normalize-space(.)=${q(shortText)}]`;
        if (uniquelyLocate(xpExact, el, doc)) return xpExact;

        const xpContains = `//${tag}[contains(normalize-space(.),${q(shortText)})]`;
        if (uniquelyLocate(xpContains, el, doc)) return xpContains;

        const parent = el.parentElement;
        if (parent) {
          const parentTag = parent.tagName ? parent.tagName.toLowerCase() : '*';
          const xpParent = `//${parentTag}//${tag}[normalize-space(.)=${q(shortText)}]`;
          if (uniquelyLocate(xpParent, el, doc)) return xpParent;
        }
      }
    } catch (e) { /* ignore */ }

    // 3) Text-only heuristic
    if (shortText) {
      const xpExact = `//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(shortText)}]`;
      if (uniquelyLocate(xpExact, el, doc)) return xpExact;
      const xpContains = `//${tag}[contains(normalize-space(translate(., '\u00A0', ' ')),${q(shortText)})]`;
      if (uniquelyLocate(xpContains, el, doc)) return xpContains;
    }

    // 3.4) Dropdown / List Item heuristic
try {
  if (['li', 'option', 'div'].includes(tag)) {
    const textValue = normalizeText(el.textContent || '');
    if (!isMeaningfulText(textValue)) throw new Error('No meaningful text');

    // Handle <option> (native select)
    if (el.closest('select')) {
      const select = el.closest('select');
      if (select.id && !looksDynamic(select.id)) {
        const xp = `//*[@id=${q(select.id)}]//option[normalize-space(.)=${q(textValue)}]`;
        if (uniquelyLocate(xp, el, doc)) return xp;
      }
    }

    // Handle <ul><li> structures
    const ulParent = el.closest('ul');
    if (ulParent) {
      if (ulParent.id && !looksDynamic(ulParent.id)) {
        const xp = `//ul[@id=${q(ulParent.id)}]//li[normalize-space(.)=${q(textValue)}]`;
        if (uniquelyLocate(xp, el, doc)) return xp;
      }
      const ulClass = (ulParent.getAttribute('class') || '').trim();
      if (ulClass && !looksDynamic(ulClass)) {
        const classPred = classTokenPred(ulClass, 2);
        const xp = `//ul[${classPred}]//li[contains(normalize-space(.),${q(textValue)})]`;
        if (uniquelyLocate(xp, el, doc)) return xp;
      }
    }

    // Handle <div role="option" / "menuitem" etc.
    if (el.getAttribute('role') && /(option|menuitem|listitem)/i.test(el.getAttribute('role'))) {
      const xp = `//${tag}[@role=${q(el.getAttribute('role'))} and normalize-space(.)=${q(textValue)}]`;
      if (uniquelyLocate(xp, el, doc)) return xp;
    }

    // Handle dropdown triggered by <button> or <label>
    const trigger = el.closest('[aria-labelledby],[aria-expanded="true"]');
    if (trigger) {
      const labelId = trigger.getAttribute('aria-labelledby');
      if (labelId) {
        const xp = `//*[@id=${q(labelId)}]/following::*[normalize-space(.)=${q(textValue)}]`;
        if (uniquelyLocate(xp, el, doc)) return xp;
      }
    }

    // Fallback: text-only li/div
    const xpText = `//${tag}[contains(normalize-space(.),${q(textValue)})]`;
    if (uniquelyLocate(xpText, el, doc)) return xpText;
  }
} catch (e) { /* ignore safely */ }


    // 3.5) Table cell heuristic (row/column + table ID/class aware)
try {
  if (['td', 'th'].includes(tag)) {
    const table = el.closest('table');
    if (!table) throw new Error('No table found');

    const row = el.closest('tr');
    if (!row) throw new Error('No row found');

    // Get indexes
    const allRows = Array.from(table.querySelectorAll(':scope > tbody > tr, :scope > tr'));
    const rowIndex = allRows.indexOf(row) + 1;

    const allCells = Array.from(row.children).filter(n => n.tagName === 'TD' || n.tagName === 'TH');
    const colIndex = allCells.indexOf(el) + 1;

    const cellText = normalizeText(el.textContent || '');

    // ✅ Case 1: Table has ID — best anchor
    if (table.id && !looksDynamic(table.id)) {
      const xp = `//table[@id=${q(table.id)}]//tr[${rowIndex}]//${tag}[${colIndex}]`;
      if (uniquelyLocate(xp, el, doc)) return xp;

      // Try text match within this table
      if (cellText) {
        const xpText = `//table[@id=${q(table.id)}]//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(cellText)}]`;
        if (uniquelyLocate(xpText, el, doc)) return xpText;
      }
    }

    // ✅ Case 2: Table has class (non-dynamic)
    const tableClass = (table.getAttribute('class') || '').trim();
    if (tableClass && !looksDynamic(tableClass)) {
      const classPred = classTokenPred(tableClass, 2);
      if (classPred) {
        const xp = `//table[${classPred}]//tr[${rowIndex}]//${tag}[${colIndex}]`;
        if (uniquelyLocate(xp, el, doc)) return xp;
      }
    }

    // ✅ Case 3: Fallback to indexed table
    const allTables = Array.from(document.querySelectorAll('table'));
    const tableIndex = allTables.indexOf(table) + 1;

    // If text is unique, prefer it over positional
    if (cellText) {
      const xpText = `(//table)[${tableIndex}]//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(cellText)}]`;
      if (uniquelyLocate(xpText, el, doc)) return xpText;
    }

    // Default positional fallback
    const xpPos = `(//table)[${tableIndex}]//tr[${rowIndex}]/${tag}[${colIndex}]`;
    if (uniquelyLocate(xpPos, el, doc)) return xpPos;
  }
} catch (e) { /* ignore safely */ }


    // 4) Label-based pairing (wrap-aware, robust)
    try {
      if (['input', 'textarea', 'select'].includes(tag)) {
        const root = getXPathRoot(el, doc);
        let labelNode = null;
        let labelText = '';

        // 1) explicit <label for="id">
        if (el.id) {
          labelNode = root.querySelector(`label[for="${el.id}"]`);
          if (labelNode) {
            // extract text-only content from label (ignore child inputs)
            labelText = normalizeText(Array.from(labelNode.childNodes)
              .filter(n => n.nodeType === Node.TEXT_NODE)
              .map(n => n.nodeValue).join(''));
          }
        }

        // 2) implicit wrapper <label>...<input>...</label>
        if (!labelNode) {
          const wrap = el.closest && el.closest('label');
          if (wrap) {
            labelNode = wrap;
            // extract only text nodes (avoid pulling input.value etc.)
            labelText = normalizeText(Array.from(wrap.childNodes)
              .filter(n => n.nodeType === Node.TEXT_NODE)
              .map(n => n.nodeValue).join(''));
          }
        }

        // 3) nearby label in same block (scan up to 3 levels)
        if (!labelNode) {
          let node = el.parentElement;
          for (let depth = 0; node && depth < 3 && !labelNode; depth++, node = node.parentElement) {
            const labels = node.querySelectorAll('label');
            for (const l of labels) {
              const txt = normalizeText(Array.from(l.childNodes)
                .filter(n => n.nodeType === Node.TEXT_NODE)
                .map(n => n.nodeValue).join(''));
              if (!isMeaningfulText(txt)) continue;
              // label must be before element in DOM order inside this node
              const children = Array.from(node.querySelectorAll('*'));
              if (children.indexOf(l) < children.indexOf(el)) {
                labelNode = l;
                labelText = txt;
                break;
              }
            }
          }
        }

        // 4) build XPaths depending on whether label wraps the input
        if (labelNode && labelText && isMeaningfulText(labelText)) {
          const baseText = labelText.replace(/[:*]+$/, '').trim();

          // if label *contains* the element, produce child/descendant selector
          if (labelNode.contains(el)) {
            // direct child?
            const directChild = Array.from(labelNode.children).indexOf(el) !== -1;
            if (directChild) {
              const xp = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/input`;
              if (uniquelyLocate(xp, el, doc)) return xp;
            }
            // fallback to descendant
            const xpDesc = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]//${tag}`;
            if (uniquelyLocate(xpDesc, el, doc)) return xpDesc;
          }

          // otherwise try label-following patterns (separate label)
          const xp1 = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/following::${tag}[1]`;
          if (uniquelyLocate(xp1, el, doc)) return xp1;
          const xp2 = `//label[contains(normalize-space(translate(., '\u00A0', ' ')),${q(baseText)})]/following::${tag}[1]`;
          if (uniquelyLocate(xp2, el, doc)) return xp2;

          // also try ancestor-based label -> descendant (covers label inside wrapper above input)
          const xp3 = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/ancestor::*[position()<=3]//${tag}`;
          if (uniquelyLocate(xp3, el, doc)) return xp3;
          const xp4 = `//label[contains(normalize-space(translate(., '\u00A0', ' ')),${q(baseText)})]/ancestor::*[position()<=3]//${tag}`;
          if (uniquelyLocate(xp4, el, doc)) return xp4;
        }
      }
    } catch (e) { /* ignore safe */ }

    // 2.6) Handle elements nested under text-labeled parents (like <label><svg>...</svg></label>)
    try {
      const parent = el.parentElement;
      if (parent) {
        const parentText = normalizeText(parent.textContent || '');
        if (isMeaningfulText(parentText)) {
          const shortParentText = parentText.slice(0, Math.min(50, parentText.length));
          const parentTag = parent.tagName.toLowerCase();

          // special handling for SVG or icon tags
          if (tag === 'svg' || tag === 'path' || tag === 'use') {
            const xp = `//${parentTag}[normalize-space(.)=${q(shortParentText)}]//*[name()='${tag}']`;
            if (uniquelyLocate(xp, el, doc)) return xp;

            const xpContains = `//${parentTag}[contains(normalize-space(.),${q(shortParentText)})]//*[name()='${tag}']`;
            if (uniquelyLocate(xpContains, el, doc)) return xpContains;
          }

          // fallback for other nested tags (icons, spans, etc.)
          const xp2 = `//${parentTag}[normalize-space(.)=${q(shortParentText)}]//${tag}`;
          if (uniquelyLocate(xp2, el, doc)) return xp2;
        }
      }
    } catch (e) { /* ignore nested label-text anchors */ }



    // 5) Stable ancestor anchors
    const ancInfo = findStableAncestor(el, 6);
    if (ancInfo) {
      const base = ancInfo.xpath;
      if (shortText) {
        const xp1 = `${base}//${tag}[contains(normalize-space(.),${q(shortText)})]`;
        if (uniquelyLocate(xp1, el, doc)) return xp1;
      }
      const xp2 = `${base}//${tag}`;
      if (uniquelyLocate(xp2, el, doc)) return xp2;
      if (el.className) {
        const cp = classTokenPred(el.className, 2);
        if (cp) {
          const xp3 = `${base}//${tag}[${cp}]`;
          if (uniquelyLocate(xp3, el, doc)) return xp3;
        }
      }
    }

    // 6) Parent + child hybrid
    // Parent + child hybrid (validated scan up to N levels)
    try {
      const MAX_SCAN_UP = 6;
      let scanNode = el;
      const rootDoc = getXPathRoot(el, doc);

      for (let depth = 0; scanNode && depth < MAX_SCAN_UP; depth++, scanNode = scanNode.parentElement) {
        try {
          const classStr = scanNode && scanNode.className ? String(scanNode.className).trim() : '';
          if (!classStr || looksDynamic(classStr)) continue;

          // try both exact @class and token-based anchor candidates
          const anchors = [];
          anchors.push(`//${scanNode.tagName.toLowerCase()}[@class=${q(classStr)}]`);
          const tokenPred = classTokenPred(classStr, 3);
          if (tokenPred) anchors.push(`//${scanNode.tagName.toLowerCase()}[${tokenPred}]`);

          for (const baseAnchor of anchors) {
            // try child attributes
            const childAttrs = ['placeholder', 'aria-label', 'title', 'name', 'type'];
            for (const attr of childAttrs) {
              if (el.hasAttribute && el.hasAttribute(attr)) {
                const val = (el.getAttribute(attr) || '').trim();
                if (!val || looksDynamic(val)) continue;
                const xp = `${baseAnchor}//${tag}[@${attr}=${q(val)}]`;
                if (uniquelyLocate(xp, el, rootDoc)) return xp;
                // softer: contains on child text/placeholder
                const xp2 = `${baseAnchor}//${tag}[contains(normalize-space(.),${q(val)})]`;
                if (uniquelyLocate(xp2, el, rootDoc)) return xp2;
              }
            }

            // try ancestor anchor + tag (no child attr) — useful when element is the only tag under the anchor
            const anchorTag = `${baseAnchor}//${tag}`;
            if (uniquelyLocate(anchorTag, el, rootDoc)) return anchorTag;
          }
        } catch (inner) { /* ignore scanning error and continue */ }
      }
    } catch (e) { /* ignore overall */ }


    // 7) Fallback to absolute
    return buildAbsolutePath(el);
  }

  function simplifyXpath(el, doc){
    const xpath = getRobustXPath(el, doc);
    try {
    if (!xpath || !el) return xpath;

    const tag = el.tagName ? el.tagName.toLowerCase() : '*';
    const text = (el.textContent || '').trim();
    const shortText = text.slice(0, Math.min(40, text.length));

    // 1️⃣ Simplify "class + text" → "text only"
    if (xpath.includes('@class') && shortText) {
      const simpler = `//${tag}[contains(normalize-space(.), ${q(shortText)})]`;
      if (uniquelyLocate(simpler, el, doc)) return simpler;
    }

    // 2️⃣ Simplify "id + text" → "id only"
    if (xpath.includes('@id')) {
      const simpler = `//*[@id=${q(el.id)}]`;
      if (uniquelyLocate(simpler, el, doc)) return simpler;
    }

    // 3️⃣ Simplify redundant translate() if not needed
    if (xpath.includes('translate(.,')) {
      const cleaner = xpath.replace(/translate\(\.,\s*'\\u00A0',\s*' '\)/g, '.');
      if (uniquelyLocate(cleaner, el, doc)) return cleaner;
    }

  } catch (e) {
    console.warn('Simplify failed:', e);
  }
  return xpath;
  }

    // ---------- Base pattern generator (non-unique, reusable) ----------
    // ---------- Base pattern generator (non-unique, reusable) ----------
  function buildBasePattern(el, doc) {
    if (!el) throw new Error('Element not provided');
    const tag = el.tagName ? el.tagName.toLowerCase() : '*';
    const text = normalizeText(el.textContent || '');
    const shortText = text ? text.slice(0, Math.min(40, text.length)) : '';

    // 1️⃣ Direct ID
    if (el.id && !looksDynamic(el.id)) {
      return `//*[@id=${q(el.id)}]`;
    }

    // 2️⃣ Dropdown / list-like elements
    if (['li', 'option', 'div'].includes(tag) && isMeaningfulText(shortText)) {
      // Native <option> under <select>
      if (el.closest('select')) {
        const sel = el.closest('select');
        if (sel.id && !looksDynamic(sel.id)) {
          return `//*[@id=${q(sel.id)}]//option[normalize-space(.)=${q(shortText)}]`;
        }
      }

      // <ul><li>
      const ul = el.closest('ul');
      if (ul) {
        if (ul.id && !looksDynamic(ul.id)) {
          return `//ul[@id=${q(ul.id)}]//li[normalize-space(.)=${q(shortText)}]`;
        }
        const cls = (ul.getAttribute('class') || '').trim();
        if (cls && !looksDynamic(cls)) {
          const pred = classTokenPred(cls, 2);
          return `//ul[${pred}]//li[contains(normalize-space(.),${q(shortText)})]`;
        }
      }

      // <div role="option/menuitem/listitem">
      const role = el.getAttribute('role');
      if (role && /(option|menuitem|listitem)/i.test(role)) {
        return `//${tag}[@role=${q(role)} and contains(normalize-space(.),${q(shortText)})]`;
      }

      return `//${tag}[contains(normalize-space(.),${q(shortText)})]`;
    }

    // 3️⃣ Table cells
    if (['td', 'th'].includes(tag)) {
      const table = el.closest('table');
      const cellText = normalizeText(el.textContent || '');
      if (table && table.id && !looksDynamic(table.id)) {
        return `//table[@id=${q(table.id)}]//${tag}[normalize-space(.)=${q(cellText)}]`;
      }
      if (cellText) return `//${tag}[normalize-space(.)=${q(cellText)}]`;
    }

    // 4️⃣ Label-wrapped or label-associated inputs
    if (['input', 'textarea', 'select'].includes(tag)) {
      // (a) Explicit label via for="id"
      if (el.id) {
        const labelNode = doc.querySelector(`label[for="${el.id}"]`);
        if (labelNode) {
          const labelText = normalizeText(labelNode.textContent || '');
          if (isMeaningfulText(labelText)) {
            return `//label[normalize-space(.)=${q(labelText)}]/${tag}`;
          }
        }
      }

      // (b) Implicit label wrapper <label>...</label>
      const labelWrap = el.closest('label');
      if (labelWrap) {
        const labelText = normalizeText(labelWrap.textContent || '');
        if (isMeaningfulText(labelText)) {
          return `//label[normalize-space(.)=${q(labelText)}]//${tag}`;
        }
      }

      // (c) Nearby label above or in same container
      let node = el.parentElement;
      for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
        const labels = node.querySelectorAll('label');
        for (const l of labels) {
          const lblText = normalizeText(l.textContent || '');
          if (isMeaningfulText(lblText)) {
            const children = Array.from(node.querySelectorAll('*'));
            if (children.indexOf(l) < children.indexOf(el)) {
              return `//label[contains(normalize-space(.),${q(lblText)})]/following::${tag}[1]`;
            }
          }
        }
      }
    }

    // 5️⃣ General text-based fallback
    if (isMeaningfulText(shortText)) {
      return `//${tag}[contains(normalize-space(.),${q(shortText)})]`;
    }

    // 6️⃣ Class-based fallback
    const cls = (el.getAttribute('class') || '').trim();
    if (cls && !looksDynamic(cls)) {
      const pred = classTokenPred(cls, 2);
      return `//${tag}[${pred}]`;
    }

    // 7️⃣ Absolute fallback
    return buildAbsolutePath(el);
  }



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



    window.SmartXpathBuilder = {
    getXPathVariants: getXPathVariants
  };

})();
