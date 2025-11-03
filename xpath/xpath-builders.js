// xpath-builders.js
(function () {
    window.SmartXpathCore = window.SmartXpathCore || {};

const { q, normalizeText, isMeaningfulText, looksDynamic } = SmartXpathCore.helpers;
const { classTokenPred, classTokenPredSmart, uniquelyLocate, getXPathRoot, buildAbsolutePath } = SmartXpathCore.xpathUtils;
const { findStableAncestor } = SmartXpathCore.structural;
const { ATTR_PRIORITY } = SmartXpathCore.constants;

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

function simplifyXpath(el, doc) {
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
      const labelNode = (getXPathRoot(el, doc)).querySelector(`label[for="${el.id}"]`);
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

SmartXpathCore.builders = { getRobustXPath, simplifyXpath, buildBasePattern };
})();
