(function (ns) {
  ns.getRobustXPath = function (el, doc) {
    if (!el) throw new Error('Element not provided');

    const tag = el.tagName ? el.tagName.toLowerCase() : '*';
    const normText = ns.normalizeText(el.textContent || '');
    const shortText = normText ? normText.slice(0, Math.min(60, normText.length)) : '';

    // 1) Direct ID
    if (el.id && !ns.looksDynamic(el.id)) {
      const xp = `//*[@id=${ns.q(el.id)}]`;
      if (ns.uniquelyLocate(xp, el, doc)) return xp;
    }

    // 2) Leaf attribute heuristics (prioritized + text-aware)
    for (const a of ns.ATTR_PRIORITY) {
      try {
        if (el.hasAttribute && el.hasAttribute(a)) {
          const v = String(el.getAttribute(a) || '').trim();
          if (!v || ns.looksDynamic(v) || v.length > 200) continue;

          const textTags = ['a','button','div','span','p','li','h1','h2','h3','h4','h5','h6'];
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
      } catch (e) { /* ignore safely */ }
    }

    // 2.5) Prefer visible text when element is textual and readable
    try {
      const textTags = ['a','button','div','span','p','li','h1','h2','h3','h4','h5','h6'];
      if (textTags.includes(tag) && ns.isMeaningfulText(shortText)) {
        const xpExact = `//${tag}[normalize-space(.)=${ns.q(shortText)}]`;
        if (ns.uniquelyLocate(xpExact, el, doc)) return xpExact;

        const xpContains = `//${tag}[contains(normalize-space(.),${ns.q(shortText)})]`;
        if (ns.uniquelyLocate(xpContains, el, doc)) return xpContains;

        const parent = el.parentElement;
        if (parent) {
          const parentTag = parent.tagName ? parent.tagName.toLowerCase() : '*';
          const xpParent = `//${parentTag}//${tag}[normalize-space(.)=${ns.q(shortText)}]`;
          if (ns.uniquelyLocate(xpParent, el, doc)) return xpParent;
        }
      }
    } catch (e) { /* ignore */ }

    // 3) Text-only heuristic
    if (shortText) {
      const xpExact = `//${tag}[normalize-space(.)=${ns.q(shortText)}]`;
      if (ns.uniquelyLocate(xpExact, el, doc)) return xpExact;

      const xpContains = `//${tag}[contains(normalize-space(.),${ns.q(shortText)})]`;
      if (ns.uniquelyLocate(xpContains, el, doc)) return xpContains;
    }

    // 4) Label-based pairing (wrap-aware, robust)
    try {
      if (['input','textarea','select'].includes(tag)) {
        const root = ns.getXPathRoot(el, doc);
        let labelNode = null;
        let labelText = '';

        if (el.id) {
          labelNode = root.querySelector(`label[for="${el.id}"]`);
          if (labelNode) {
            labelText = ns.normalizeText(Array.from(labelNode.childNodes)
              .filter(n => n.nodeType === Node.TEXT_NODE)
              .map(n => n.nodeValue).join(''));
          }
        }

        if (!labelNode) {
          const wrap = el.closest && el.closest('label');
          if (wrap) {
            labelNode = wrap;
            labelText = ns.normalizeText(Array.from(wrap.childNodes)
              .filter(n => n.nodeType === Node.TEXT_NODE)
              .map(n => n.nodeValue).join(''));
          }
        }

        if (!labelNode) {
          let node = el.parentElement;
          for (let depth = 0; node && depth < 3 && !labelNode; depth++, node = node.parentElement) {
            const labels = node.querySelectorAll('label');
            for (const l of labels) {
              const txt = ns.normalizeText(Array.from(l.childNodes)
                .filter(n => n.nodeType === Node.TEXT_NODE)
                .map(n => n.nodeValue).join(''));
              if (!ns.isMeaningfulText(txt)) continue;
              const children = Array.from(node.querySelectorAll('*'));
              if (children.indexOf(l) < children.indexOf(el)) {
                labelNode = l;
                labelText = txt;
                break;
              }
            }
          }
        }

        if (labelNode && labelText && ns.isMeaningfulText(labelText)) {
          const baseText = labelText.replace(/[:*]+$/, '').trim();

          if (labelNode.contains(el)) {
            const directChild = Array.from(labelNode.children).indexOf(el) !== -1;
            if (directChild) {
              const xp = `//label[normalize-space(.)=${ns.q(baseText)}]/input`;
              if (ns.uniquelyLocate(xp, el, doc)) return xp;
            }
            const xpDesc = `//label[normalize-space(.)=${ns.q(baseText)}]//${tag}`;
            if (ns.uniquelyLocate(xpDesc, el, doc)) return xpDesc;
          }

          const xp1 = `//label[normalize-space(.)=${ns.q(baseText)}]/following::${tag}[1]`;
          if (ns.uniquelyLocate(xp1, el, doc)) return xp1;

          const xp2 = `//label[contains(normalize-space(.),${ns.q(baseText)})]/following::${tag}[1]`;
          if (ns.uniquelyLocate(xp2, el, doc)) return xp2;

          const xp3 = `//label[normalize-space(.)=${ns.q(baseText)}]/ancestor::*[position()<=3]//${tag}`;
          if (ns.uniquelyLocate(xp3, el, doc)) return xp3;

          const xp4 = `//label[contains(normalize-space(.),${ns.q(baseText)})]/ancestor::*[position()<=3]//${tag}`;
          if (ns.uniquelyLocate(xp4, el, doc)) return xp4;
        }
      }
    } catch (e) { /* ignore safe */ }

    // 2.6) Handle elements nested under text-labeled parents
    try {
      const parent = el.parentElement;
      if (parent) {
        const parentText = ns.normalizeText(parent.textContent || '');
        if (ns.isMeaningfulText(parentText)) {
          const shortParentText = parentText.slice(0, Math.min(50, parentText.length));
          const parentTag = parent.tagName.toLowerCase();

          if (tag === 'svg' || tag === 'path' || tag === 'use') {
            const xp = `//${parentTag}[normalize-space(.)=${ns.q(shortParentText)}]//*[name()='${tag}']`;
            if (ns.uniquelyLocate(xp, el, doc)) return xp;

            const xpContains = `//${parentTag}[contains(normalize-space(.),${ns.q(shortParentText)})]//*[name()='${tag}']`;
            if (ns.uniquelyLocate(xpContains, el, doc)) return xpContains;
          }

          const xp2 = `//${parentTag}[normalize-space(.)=${ns.q(shortParentText)}]//${tag}`;
          if (ns.uniquelyLocate(xp2, el, doc)) return xp2;
        }
      }
    } catch (e) { /* ignore nested label-text anchors */ }

    // 5) Stable ancestor anchors
    const ancInfo = ns.findStableAncestor(el, 6, doc);
    if (ancInfo) {
      const base = ancInfo.xpath;
      if (shortText) {
        const xp1 = `${base}//${tag}[contains(normalize-space(.),${ns.q(shortText)})]`;
        if (ns.uniquelyLocate(xp1, el, doc)) return xp1;
      }
      const xp2 = `${base}//${tag}`;
      if (ns.uniquelyLocate(xp2, el, doc)) return xp2;
      if (el.className) {
        const cp = ns.classTokenPred(el.className, 2);
        if (cp) {
          const xp3 = `${base}//${tag}[${cp}]`;
          if (ns.uniquelyLocate(xp3, el, doc)) return xp3;
        }
      }
    }

    // 6) Parent + child hybrid
    try {
      const MAX_SCAN_UP = 6;
      let scanNode = el;
      const rootDoc = ns.getXPathRoot(el, doc);

      for (let depth = 0; scanNode && depth < MAX_SCAN_UP; depth++, scanNode = scanNode.parentElement) {
        const classStr = scanNode && scanNode.className ? String(scanNode.className).trim() : '';
        if (!classStr || ns.looksDynamic(classStr)) continue;

        const anchors = [];
        anchors.push(`//${scanNode.tagName.toLowerCase()}[@class=${ns.q(classStr)}]`);
        const tokenPred = ns.classTokenPred(classStr, 3);
        if (tokenPred) anchors.push(`//${scanNode.tagName.toLowerCase()}[${tokenPred}]`);

        for (const baseAnchor of anchors) {
          const childAttrs = ['placeholder', 'aria-label', 'title', 'name', 'type'];
          for (const attr of childAttrs) {
            if (el.hasAttribute && el.hasAttribute(attr)) {
              const val = (el.getAttribute(attr) || '').trim();
              if (!val || ns.looksDynamic(val)) continue;
              const xp = `${baseAnchor}//${tag}[@${attr}=${ns.q(val)}]`;
              if (ns.uniquelyLocate(xp, el, rootDoc)) return xp;

              const xp2 = `${baseAnchor}//${tag}[contains(normalize-space(.),${ns.q(val)})]`;
              if (ns.uniquelyLocate(xp2, el, rootDoc)) return xp2;
            }
          }

          const anchorTag = `${baseAnchor}//${tag}`;
          if (ns.uniquelyLocate(anchorTag, el, rootDoc)) return anchorTag;
        }
      }
    } catch (e) { /* ignore overall */ }

    // 7) Fallback to absolute
    return ns.buildAbsolutePath(el);
  };
})(window._SmartXpath);
