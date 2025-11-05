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

function findStableRelation(el, maxDepth = 6, doc) {
  const { q, normalizeText, looksDynamic, isMeaningfulText } = SmartXpathCore.helpers;
  const { classTokenPred, uniquelyLocate, getXPathRoot } = SmartXpathCore.xpathUtils;
  const { findStableAncestor } = SmartXpathCore.structural;
  const rootDoc = getXPathRoot(el, doc);
  const tag = el.tagName ? el.tagName.toLowerCase() : "*";

  // Utility to strip dynamic number patterns (e.g. "All Cases (197)")
  function stripDynamicNumbers(str) {
    if (!str) return str;
    let clean = str.replace(/\(\s*\d{1,3}(?:,\d{3})*\s*\)/g, ""); // removes "(123)" or "(1,234)"
    clean = clean.replace(/[:\-]\s*\d+$/, ""); // removes ": 99" or "- 42"
    return clean.trim();
  }

  if (!el || !el.parentElement) return null;
  const parent = el.parentElement;

  // 1️⃣ Direct siblings with text anchors
  const siblings = Array.from(parent.children).filter((n) => n !== el);
  for (const sib of siblings) {
    const sibTag = sib.tagName ? sib.tagName.toLowerCase() : "*";
    const sibText = stripDynamicNumbers(normalizeText(sib.textContent || "").trim());
    if (isMeaningfulText(sibText) && sibText.length < 80) {
      const xp1 = `//${sibTag}[normalize-space(.)=${q(sibText)}]/following-sibling::${tag}[1]`;
      if (uniquelyLocate(xp1, el, rootDoc)) return { node: sib, xpath: xp1 };

      const xp2 = `//${sibTag}[contains(normalize-space(.),${q(sibText)})]/following-sibling::${tag}[1]`;
      if (uniquelyLocate(xp2, el, rootDoc)) return { node: sib, xpath: xp2 };
    }

    // Sibling’s child text anchors
    const sibChildTexts = Array.from(sib.querySelectorAll("*"))
      .map((c) => stripDynamicNumbers(normalizeText(c.textContent || "").trim()))
      .filter((t) => isMeaningfulText(t) && t.length < 80);

    for (const t of sibChildTexts) {
      const xp3 = `//${sibTag}[.//*[normalize-space(.)=${q(t)}]]/following-sibling::${tag}[1]`;
      if (uniquelyLocate(xp3, el, rootDoc)) return { node: sib, xpath: xp3 };
    }
  }

  // 🧩 1.5) Handle non-text siblings like custom radio/checkbox UIs
  try {
    const cls = el.getAttribute("class") || "";
    // check if this element visually represents a radio/checkbox
    if (/\b(radio|checkbox|tick|check|option)\b/i.test(cls)) {
      const inputSibling = parent.querySelector("input[type='radio'], input[type='checkbox']");
      if (inputSibling) {
        const type = inputSibling.getAttribute("type");
        const val = inputSibling.getAttribute("value");
        const name = inputSibling.getAttribute("name");
        const id = inputSibling.getAttribute("id");

        // Optionally include ancestor context if stable
        const ancInfo = findStableAncestor(el, 6);
        const basePrefix = ancInfo?.xpath ? `${ancInfo.xpath}//` : "";

        if (id && !looksDynamic(id)) {
          const xp = `${basePrefix}//*[@id=${q(id)}]/../${tag}`;
          if (uniquelyLocate(xp, el, rootDoc)) return { node: inputSibling, xpath: xp };
        }

        if (name && val) {
          const xp = `${basePrefix}input[@type=${q(type)} and @name=${q(name)} and @value=${q(val)}]/../${tag}`;
          if (uniquelyLocate(xp, el, rootDoc)) return { node: inputSibling, xpath: xp };
        }

        if (name) {
          const xp = `${basePrefix}input[@type=${q(type)} and @name=${q(name)}]/../${tag}`;
          if (uniquelyLocate(xp, el, rootDoc)) return { node: inputSibling, xpath: xp };
        }
      }
    }
  } catch (e) {
    console.warn("[Locator] Non-text sibling relation check failed:", e);
  }

  // 2️⃣ Parent’s sibling’s child anchors
  let ancestor = parent;
  for (let depth = 0; ancestor && depth < maxDepth; depth++, ancestor = ancestor.parentElement) {
    const parentSiblings = Array.from(ancestor.parentElement?.children || []).filter(
      (n) => n !== ancestor
    );

    for (const sib of parentSiblings) {
      const sibTag = sib.tagName ? sib.tagName.toLowerCase() : "*";
      const sibTexts = Array.from(sib.querySelectorAll("*"))
        .map((n) => stripDynamicNumbers(normalizeText(n.textContent || "").trim()))
        .filter((t) => isMeaningfulText(t) && t.length < 80);

      for (const t of sibTexts) {
        const xp = `//${sibTag}[.//*[normalize-space(.)=${q(t)}]]/following::${tag}[1]`;
        if (uniquelyLocate(xp, el, rootDoc)) return { node: sib, xpath: xp };
      }
    }
  }

  // 3️⃣ Common container relations (shared parent anchors)
  try {
    const container = el.closest("*:not(html,body)");
    if (container) {
      const texts = Array.from(container.querySelectorAll("*"))
        .map((n) => stripDynamicNumbers(normalizeText(n.textContent || "").trim()))
        .filter((t) => isMeaningfulText(t) && t.length < 80);

      for (const t of texts) {
        const xp = `//*[normalize-space(.)=${q(t)}]/ancestor::*[position()<=3]//${tag}`;
        if (uniquelyLocate(xp, el, rootDoc)) return { node: container, xpath: xp };
      }
    }
  } catch (e) {}

  return null;
}



SmartXpathCore.structural = { findStableAncestor, findStableRelation };
})();
