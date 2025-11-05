// xpath-builders.js
(function () {
  window.SmartXpathCore = window.SmartXpathCore || {};

  const { q, normalizeText, isMeaningfulText, looksDynamic } = SmartXpathCore.helpers;
  const { classTokenPred, classTokenPredSmart, uniquelyLocate, getXPathRoot, buildAbsolutePath } = SmartXpathCore.xpathUtils;
  const { findStableAncestor } = SmartXpathCore.structural;
  const { ATTR_PRIORITY } = SmartXpathCore.constants;

  // --- volatile class tokens we should ignore (stateful / dynamic) ---
  const VOLATILE_CLASS_RE =
    /\b(active|hover|focus|focused|selected|pressed|checked|unchecked|open|opened|expanded|collapsed|ripple|animating|transition|error|success|warn|dirty|invalid|valid|visited)\b/i;

  // keep only stable class tokens (no numbers-only, not volatile, reasonably short)
  function stableClassTokens(str, maxTokens = 4) {
    const tokens = String(str || "")
      .trim()
      .split(/\s+/)
      .filter(
        (t) => t && !VOLATILE_CLASS_RE.test(t) && !/^\d+$/.test(t) && t.length <= 40
      );
    // prefer first few stable tokens to avoid overfitting
    return tokens.slice(0, maxTokens);
  }

  // prefer attributes that are usually stable in testable apps
  const STABLE_ATTRS = [
    "data-testid",
    "data-test",
    "data-qa",
    "data-cy",
    "name",
    "formcontrolname",
    "aria-label",
    "aria-labelledby",
    "role",
    "id",
    "value",
    "type",
    "placeholder",
    "title",
    "alt",
  ];

  function canUseText(opts) {
    return !(opts && opts.preferNoText);
  }

  function stripDynamicNumbers(str) {
    if (!str) return str;
    // remove "(123)" or "( 1,234 )" or "(0)" patterns
    let clean = str.replace(/\(\s*\d{1,3}(?:,\d{3})*\s*\)/g, '');
    // remove trailing counts like "- 42", ": 99"
    clean = clean.replace(/[:\-]\s*\d+$/, '');
    // trim extra spaces
    return clean.trim();
  }

  // wrap normalizeText to auto-remove dynamic numeric counts
  function cleanNormalizedText(str) {
    const norm = normalizeText(str || "");
    return stripDynamicNumbers(norm);
  }



  /** Core robust builder with an option to disable *any* text usage */
  function robustXPath(el, doc, opts = {}) {
    if (!el) throw new Error("Element not provided");
    const tag = el.tagName ? el.tagName.toLowerCase() : "*";
    const text = cleanNormalizedText(el.textContent || "");
    const shortText = text ? text.slice(0, Math.min(40, text.length)) : "";

    const allowText = canUseText(opts);

    // 1) Direct ID
    if (el.id && !looksDynamic(el.id)) {
      const xp = `//*[@id=${q(el.id)}]`;
      if (uniquelyLocate(xp, el, doc)) return xp;
    }

    // 2) Attribute-first heuristics (prioritized)
    // Try our curated stable attrs first for stronger stability
    for (const a of STABLE_ATTRS) {
      try {
        if (el.hasAttribute && el.hasAttribute(a)) {
          const v = String(el.getAttribute(a) || "").trim();
          if (!v || looksDynamic(v) || v.length > 200) continue;

          const xp1 = `//${tag}[@${a}=${q(v)}]`;
          if (uniquelyLocate(xp1, el, doc)) return xp1;

          if (allowText && isMeaningfulText(shortText)) {
            const xp2 = `//${tag}[@${a}=${q(v)} and contains(normalize-space(.),${q(shortText)})]`;
            if (uniquelyLocate(xp2, el, doc)) return xp2;
          }
        }
      } catch (e) {
        /* ignore safely */
      }
    }

    // 2.1) Leaf attribute heuristics using framework priority (kept from your pipeline)
    for (const a of ATTR_PRIORITY) {
      try {
        if (el.hasAttribute && el.hasAttribute(a)) {
          const v = String(el.getAttribute(a) || "").trim();
          if (!v || looksDynamic(v) || v.length > 200) continue;

          if (a === "class") {
            // Use only stable class tokens
            const stable = stableClassTokens(v, 3).join(" ");
            const pred = stable ? classTokenPred(stable, 3) : "";
            if (pred) {
              const xp1 = `//${tag}[${pred}]`;
              if (uniquelyLocate(xp1, el, doc)) return xp1;
              if (allowText && isMeaningfulText(shortText)) {
                const xp2 = `//${tag}[${pred} and contains(normalize-space(.),${q(shortText)})]`;
                if (uniquelyLocate(xp2, el, doc)) return xp2;
              }
            }
          } else {
            const xp1 = `//${tag}[@${a}=${q(v)}]`;
            if (uniquelyLocate(xp1, el, doc)) return xp1;
            if (allowText && isMeaningfulText(shortText)) {
              const xp2 = `//${tag}[@${a}=${q(v)} and contains(normalize-space(.),${q(shortText)})]`;
              if (uniquelyLocate(xp2, el, doc)) return xp2;
            }
          }
        }
      } catch (e) {
        /* ignore safely */
      }
    }

    // 2.5) Prefer visible text when element is textual — ONLY if allowed
    if (allowText) {
      try {
        const textTags = [
          "a",
          "button",
          "div",
          "span",
          "p",
          "li",
          "h1",
          "h2",
          "h3",
          "h4",
          "h5",
          "h6",
        ];
        if (textTags.includes(tag) && isMeaningfulText(shortText)) {
          const xpExact = `//${tag}[normalize-space(.)=${q(shortText)}]`;
          if (uniquelyLocate(xpExact, el, doc)) return xpExact;

          const xpContains = `//${tag}[contains(normalize-space(.),${q(shortText)})]`;
          if (uniquelyLocate(xpContains, el, doc)) return xpContains;

          const parent = el.parentElement;
          if (parent) {
            const parentTag = parent.tagName ? parent.tagName.toLowerCase() : "*";
            const xpParent = `//${parentTag}//${tag}[normalize-space(.)=${q(shortText)}]`;
            if (uniquelyLocate(xpParent, el, doc)) return xpParent;
          }
        }
      } catch (e) {
        /* ignore */
      }
    }

    // 2.6 Radio / Checkbox heuristic (handles input, span, div)
    {
      const type = (el.getAttribute("type") || "").toLowerCase();
      const role = (el.getAttribute("role") || "").toLowerCase();
      const cls = el.getAttribute("class") || "";
      const tag = el.tagName ? el.tagName.toLowerCase() : "";
      const name = el.getAttribute("name");
      const id = el.getAttribute("id");
      const value = el.getAttribute("value");

      const stable = stableClassTokens(cls, 3);

      // ✅ detect input, span, or div that behaves like radio/checkbox
      const isRadioLike =
        (tag === "input" && (type === "radio" || type === "checkbox")) ||
        (role && /(radio|checkbox)/i.test(role)) ||
        (cls && /\b(radio|checkbox|check|tick|option)\b/i.test(cls));

      if (isRadioLike) {
        // ✅ 1) Use explicit ID
        if (id && !looksDynamic(id)) {
          const xp = `//*[@id=${q(id)}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // 🧩 1.5) Handle non-text siblings like custom radio/checkbox UIs
        try {
          const cls = el.getAttribute("class") || "";
          // check if this element visually represents a radio/checkbox
          if (/\b(radio|checkbox|tick|check|option)\b/i.test(cls)) {
            const inputSibling = Array.from(
              parent.querySelectorAll("input[type='radio'], input[type='checkbox']")
            ).find((inp) => {
              const hidden = inp.getAttribute("aria-hidden") === "true" ||
                            inp.type === "hidden" ||
                            inp.style.display === "none" ||
                            inp.style.visibility === "hidden";
              return !hidden; // ✅ ignore hidden or aria-hidden inputs
            });

            if (inputSibling) {
              const type = inputSibling.getAttribute("type");
              const val = inputSibling.getAttribute("value");
              const name = inputSibling.getAttribute("name");
              const id = inputSibling.getAttribute("id");

              // Optionally include ancestor context if stable
              const ancInfo = SmartXpathCore.structural.findStableAncestor(el, 6);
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


        // ✅ 2) Use type + name + value for input
        if (tag === "input" && name && value && !looksDynamic(name) && !looksDynamic(value)) {
          const xp = `//input[@type=${q(type)} and @name=${q(name)} and @value=${q(value)}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // ✅ 3) Use role + stable class tokens
        if (role && stable.length) {
          const cp = classTokenPred(stable.join(" "), 3);
          const xp = `//*[@role=${q(role)} and ${cp}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // ✅ 4) Use stable class tokens alone
        if (stable.length) {
          const cp = classTokenPred(stable.join(" "), 3);
          const xp = `//${tag}[${cp}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // ✅ 5) Use name attribute (if present)
        if (name && !looksDynamic(name)) {
          const xp = `//${tag}[@name=${q(name)}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // ✅ 6) Label-based relationship (for accessibility UIs)
        const label = el.id ? doc.querySelector(`label[for="${el.id}"]`) : el.closest('label');
        if (label) {
          const labelText = normalizeText(label.textContent || "").replace(/\(\s*\d+\s*\)/g, "").trim();
          if (isMeaningfulText(labelText)) {
            const xp = `//label[normalize-space(.)=${q(labelText)}]//*[contains(@class, 'radio') or contains(@class, 'checkbox') or @role='radio' or @role='checkbox']`;
            if (uniquelyLocate(xp, el, doc)) return xp;
          }
        }

        // ✅ 7) Stable ancestor (same as before)
        const ancInfo = SmartXpathCore.structural.findStableAncestor(el, 6);
        if (ancInfo && ancInfo.xpath) {
          const xp = `${ancInfo.xpath}//${tag}`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }
      }
    }


    // 3) Text-only heuristic — ONLY if allowed
    if (allowText && isMeaningfulText(shortText)) {
      const xpExact = `//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(shortText)}]`;
      if (uniquelyLocate(xpExact, el, doc)) return xpExact;
      const xpContains = `//${tag}[contains(normalize-space(translate(., '\u00A0', ' ')),${q(shortText)})]`;
      if (uniquelyLocate(xpContains, el, doc)) return xpContains;
    }

    // 3.4) Dropdown / List Item heuristic — text allowed only if allowed
    try {
      if (["li", "option", "div"].includes(tag) && allowText) {
        const textValue = cleanNormalizedText(el.textContent || "");
        if (!isMeaningfulText(textValue)) throw new Error("No meaningful text");

        // Handle <option> (native select)
        if (el.closest("select")) {
          const select = el.closest("select");
          if (select.id && !looksDynamic(select.id)) {
            const xp = `//*[@id=${q(select.id)}]//option[normalize-space(.)=${q(textValue)}]`;
            if (uniquelyLocate(xp, el, doc)) return xp;
          }
        }

        // Handle <ul><li> structures
        const ulParent = el.closest("ul");
        if (ulParent) {
          if (ulParent.id && !looksDynamic(ulParent.id)) {
            const xp = `//ul[@id=${q(ulParent.id)}]//li[normalize-space(.)=${q(textValue)}]`;
            if (uniquelyLocate(xp, el, doc)) return xp;
          }
          const ulClass = (ulParent.getAttribute("class") || "").trim();
          if (ulClass && !looksDynamic(ulClass)) {
            const classPred = classTokenPred(ulClass, 2);
            const xp = `//ul[${classPred}]//li[contains(normalize-space(.),${q(textValue)})]`;
            if (uniquelyLocate(xp, el, doc)) return xp;
          }
        }

        // Handle <div role="option" / "menuitem" etc.
        if (el.getAttribute("role") && /(option|menuitem|listitem)/i.test(el.getAttribute("role"))) {
          const xp = `//${tag}[@role=${q(el.getAttribute("role"))} and normalize-space(.)=${q(textValue)}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // Handle dropdown triggered by <button> or <label>
        const trigger = el.closest('[aria-labelledby],[aria-expanded="true"]');
        if (trigger) {
          const labelId = trigger.getAttribute("aria-labelledby");
          if (labelId) {
            const xp = `//*[@id=${q(labelId)}]/following::*[normalize-space(.)=${q(textValue)}]`;
            if (uniquelyLocate(xp, el, doc)) return xp;
          }
        }

        // Fallback: text-only li/div
        const xpText = `//${tag}[contains(normalize-space(.),${q(textValue)})]`;
        if (uniquelyLocate(xpText, el, doc)) return xpText;
      }
    } catch (e) {
      /* ignore safely */
    }

    // 3.5) Table cell heuristic (row/column + table anchors)
    try {
      if (["td", "th"].includes(tag)) {
        const table = el.closest("table,[role='table']");
        if (!table) throw new Error("No table found");

        const row = el.closest("tr,[role='row']");
        if (!row) throw new Error("No row found");

        // Get indexes (tbody-aware; role-aware)
        const tableScopeRows = table.matches("table")
          ? Array.from(table.querySelectorAll(":scope > tbody > tr, :scope > tr"))
          : Array.from(table.querySelectorAll("[role='row']"));

        const rowIndex = tableScopeRows.indexOf(row) + 1;

        // For cells, count only cell-like children (td/th or role='cell/columnheader')
        const cellSelector = (n) =>
          n.tagName === "TD" ||
          n.tagName === "TH" ||
          (n.getAttribute && /^(cell|columnheader)$/i.test(n.getAttribute("role") || ""));

        const allCells = Array.from(row.children).filter(cellSelector);
        const colIndex = allCells.indexOf(el) + 1;

        const cellText = cleanNormalizedText(el.textContent || "");

        // Prefer table anchors: id, data-*, stable classes
        const tableId = table.getAttribute("id");
        const tableClass = (table.getAttribute("class") || "").trim();
        const tableStableClass = stableClassTokens(tableClass, 3);
        const tableDataTest =
          table.getAttribute("data-testid") ||
          table.getAttribute("data-test") ||
          table.getAttribute("data-qa") ||
          table.getAttribute("data-cy");

        // 🔹 Anchor 1: data-* anchor
        if (tableDataTest && !looksDynamic(tableDataTest)) {
          const xp = `//*[@data-testid=${q(tableDataTest)} or @data-test=${q(tableDataTest)} or @data-qa=${q(
            tableDataTest
          )} or @data-cy=${q(tableDataTest)}]//tr[${rowIndex}]//${tag}[${colIndex}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // 🔹 Anchor 2: table id
        if (tableId && !looksDynamic(tableId)) {
          const xp = `//*[@id=${q(tableId)}]//tr[${rowIndex}]//${tag}[${colIndex}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;

          if (allowText && cellText) {
            const xpText = `//*[@id=${q(tableId)}]//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(cellText)}]`;
            if (uniquelyLocate(xpText, el, doc)) return xpText;
          }
        }

        // 🔹 Anchor 3: stable class tokens
        if (tableStableClass.length) {
          const cp = classTokenPred(tableStableClass.join(" "), 3);
          const xp = `//table[${cp}]//tr[${rowIndex}]//${tag}[${colIndex}]`;
          if (uniquelyLocate(xp, el, doc)) return xp;
        }

        // 🔹 Anchor 4: fallback indexed table
        const allTables = Array.from(document.querySelectorAll("table,[role='table']"));
        const tableIndex = allTables.indexOf(table) + 1;

        if (allowText && cellText) {
          const xpText = `(//table|//*[@role='table'])[${tableIndex}]//${tag}[normalize-space(translate(., '\u00A0', ' '))=${q(
            cellText
          )}]`;
          if (uniquelyLocate(xpText, el, doc)) return xpText;
        }

        // Default positional fallback
        const xpPos = `(//table|//*[@role='table'])[${tableIndex}]//tr[${rowIndex}]/${tag}[${colIndex}]`;
        if (uniquelyLocate(xpPos, el, doc)) return xpPos;
      }
    } catch (e) {
      /* ignore safely */
    }

    // 4) Label-based pairing (wrap-aware, robust) — ONLY if allowed
    if (allowText) {
      try {
        if (["input", "textarea", "select"].includes(tag)) {
          const root = getXPathRoot(el, doc);
          let labelNode = null;
          let labelText = "";

          // 1) explicit <label for="id">
          if (el.id) {
            labelNode = root.querySelector(`label[for="${el.id}"]`);
            if (labelNode) {
              labelText = normalizeText(
                Array.from(labelNode.childNodes)
                  .filter((n) => n.nodeType === Node.TEXT_NODE)
                  .map((n) => n.nodeValue)
                  .join("")
              );
            }
          }

          // 2) implicit wrapper <label>...<input>...</label>
          if (!labelNode) {
            const wrap = el.closest && el.closest("label");
            if (wrap) {
              labelNode = wrap;
              labelText = normalizeText(
                Array.from(wrap.childNodes)
                  .filter((n) => n.nodeType === Node.TEXT_NODE)
                  .map((n) => n.nodeValue)
                  .join("")
              );
            }
          }

          // 3) nearby label in same block (scan up to 3 levels)
          if (!labelNode) {
            let node = el.parentElement;
            for (let depth = 0; node && depth < 3 && !labelNode; depth++, node = node.parentElement) {
              const labels = node.querySelectorAll("label");
              for (const l of labels) {
                const txt = normalizeText(
                  Array.from(l.childNodes)
                    .filter((n) => n.nodeType === Node.TEXT_NODE)
                    .map((n) => n.nodeValue)
                    .join("")
                );
                if (!isMeaningfulText(txt)) continue;
                // label must be before element in DOM order inside this node
                const children = Array.from(node.querySelectorAll("*"));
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
            const baseText = labelText.replace(/[:*]+$/, "").trim();

            if (labelNode.contains(el)) {
              // direct child?
              const directChild = Array.from(labelNode.children).indexOf(el) !== -1;
              if (directChild) {
                const xp = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/input`;
                if (uniquelyLocate(xp, el, doc)) return xp;
              }
              const xpDesc = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]//${tag}`;
              if (uniquelyLocate(xpDesc, el, doc)) return xpDesc;
            }

            // separate label
            const xp1 = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/following::${tag}[1]`;
            if (uniquelyLocate(xp1, el, doc)) return xp1;
            const xp2 = `//label[contains(normalize-space(translate(., '\u00A0', ' ')),${q(baseText)})]/following::${tag}[1]`;
            if (uniquelyLocate(xp2, el, doc)) return xp2;

            const xp3 = `//label[normalize-space(translate(., '\u00A0', ' '))=${q(baseText)}]/ancestor::*[position()<=3]//${tag}`;
            if (uniquelyLocate(xp3, el, doc)) return xp3;
            const xp4 = `//label[contains(normalize-space(translate(., '\u00A0', ' ')),${q(baseText)})]/ancestor::*[position()<=3]//${tag}`;
            if (uniquelyLocate(xp4, el, doc)) return xp4;
          }
        }
      } catch (e) {
        /* ignore safe */
      }
    }

    // 2.6) Handle elements nested under text-labeled parents (icons etc.) — ONLY if allowed
    if (allowText) {
      try {
        const parent = el.parentElement;
        if (parent) {
          const parentText = cleanNormalizedText(parent.textContent || "");
          if (isMeaningfulText(parentText)) {
            const shortParentText = parentText.slice(0, Math.min(50, parentText.length));
            const parentTag = parent.tagName.toLowerCase();

            if (tag === "svg" || tag === "path" || tag === "use") {
              const xp = `//${parentTag}[normalize-space(.)=${q(shortParentText)}]//*[name()='${tag}']`;
              if (uniquelyLocate(xp, el, doc)) return xp;

              const xpContains = `//${parentTag}[contains(normalize-space(.),${q(shortParentText)})]//*[name()='${tag}']`;
              if (uniquelyLocate(xpContains, el, doc)) return xpContains;
            }

            const xp2 = `//${parentTag}[normalize-space(.)=${q(shortParentText)}]//${tag}`;
            if (uniquelyLocate(xp2, el, doc)) return xp2;
          }
        }
      } catch (e) {
        /* ignore */
      }
    }

    // 5) Stable ancestor anchors
    const ancInfo = findStableAncestor(el, 6);
    if (ancInfo) {
      const base = ancInfo.xpath;
      if (allowText && isMeaningfulText(shortText)) {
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

    //5.5 Try sibling-based relation as a fallback
    try {
      const relInfo = SmartXpathCore.structural.findStableRelation(el, 6, doc);
      if (relInfo) {
        const base = relInfo.xpath;
        if (allowText && isMeaningfulText(shortText)) {
          const xp1 = `${base}[contains(normalize-space(.),${q(shortText)})]`;
          if (uniquelyLocate(xp1, el, doc)) return xp1;
        }
        if (uniquelyLocate(base, el, doc)) return base;
      }
    } catch (e) {
      console.log("[Locator] Relation-based XPath generation skipped:", e.message);
    }


    // 6) Parent + child hybrid (scan up)
    try {
      const MAX_SCAN_UP = 6;
      let scanNode = el;
      const rootDoc = getXPathRoot(el, doc);

      for (let depth = 0; scanNode && depth < MAX_SCAN_UP; depth++, scanNode = scanNode.parentElement) {
        try {
          const classStr = scanNode && scanNode.className ? String(scanNode.className).trim() : "";
          if (!classStr || looksDynamic(classStr)) continue;

          // try both exact @class and token-based anchor candidates
          const anchors = [];
          anchors.push(`//${scanNode.tagName.toLowerCase()}[@class=${q(classStr)}]`);
          const tokenPred = classTokenPred(classStr, 3);
          if (tokenPred) anchors.push(`//${scanNode.tagName.toLowerCase()}[${tokenPred}]`);

          for (const baseAnchor of anchors) {
            // try child attributes first
            const childAttrs = ["placeholder", "aria-label", "title", "name", "type"];
            for (const attr of childAttrs) {
              if (el.hasAttribute && el.hasAttribute(attr)) {
                const val = (el.getAttribute(attr) || "").trim();
                if (!val || looksDynamic(val)) continue;
                const xp = `${baseAnchor}//${tag}[@${attr}=${q(val)}]`;
                if (uniquelyLocate(xp, el, rootDoc)) return xp;

                if (allowText) {
                  const xp2 = `${baseAnchor}//${tag}[contains(normalize-space(.),${q(val)})]`;
                  if (uniquelyLocate(xp2, el, rootDoc)) return xp2;
                }
              }
            }

            // try ancestor anchor + tag (no child attr)
            const anchorTag = `${baseAnchor}//${tag}`;
            if (uniquelyLocate(anchorTag, el, rootDoc)) return anchorTag;
          }
        } catch (inner) {
          /* ignore scanning error */
        }
      }
    } catch (e) {
      /* ignore overall */
    }

    // 7) Fallback to absolute
    return buildAbsolutePath(el);
  }

  /** Public wrapper: text-aware (legacy behavior) */
  function getRobustXPath(el, doc) {
    return robustXPath(el, doc, { preferNoText: false });
  }

  /** Public wrapper: NO-TEXT attribute-first */
  function getRobustXPathNoText(el, doc) {
    return robustXPath(el, doc, { preferNoText: true });
  }

  /** Return both variants */
  function getRobustXPathPair(el, doc) {
    return {
      textAware: robustXPath(el, doc, { preferNoText: false }),
      noText: robustXPath(el, doc, { preferNoText: true }),
    };
  }

  function simplifyFrom(el, doc, baseXpath) {
    let xpath = baseXpath;
    try {
      if (!xpath || !el) return xpath;

      const tag = el.tagName ? el.tagName.toLowerCase() : "*";
      const text = (el.textContent || "").trim();
      const shortText = text.slice(0, Math.min(40, text.length));

      // 1️⃣ Simplify "class + text" → try text only (kept for text-aware calls)
      if (xpath.includes("@class") && shortText) {
        const simpler = `//${tag}[contains(normalize-space(.), ${q(shortText)})]`;
        if (uniquelyLocate(simpler, el, doc)) return simpler;
      }

      // 2️⃣ Simplify "id + text" → "id only"
      if (xpath.includes("@id") && el.id) {
        const simpler = `//*[@id=${q(el.id)}]`;
        if (uniquelyLocate(simpler, el, doc)) return simpler;
      }

      // 3️⃣ Simplify redundant translate() if not needed
      if (xpath.includes("translate(.,"))
        xpath = xpath.replace(/translate\(\.,\s*'\\u00A0',\s*' '\)/g, ".");
    } catch (e) {
      console.warn("Simplify failed:", e);
    }
    return xpath;
  }

  /** Legacy: simplify text-aware robust */
  function simplifyXpath(el, doc) {
    const base = getRobustXPath(el, doc);
    return simplifyFrom(el, doc, base);
  }

  /** New: simplify NO-TEXT robust (never introduces text) */
  function simplifyXpathNoText(el, doc) {
    const base = getRobustXPathNoText(el, doc);
    // For no-text version, we avoid "class+text => text" simplification entirely.
    // Only apply id-only and translate cleanup.
    let xpath = base;
    try {
      if (!xpath || !el) return xpath;
      if (xpath.includes("@id") && el.id) {
        const simpler = `//*[@id=${q(el.id)}]`;
        if (uniquelyLocate(simpler, el, doc)) return simpler;
      }
      if (xpath.includes("translate(.,"))
        xpath = xpath.replace(/translate\(\.,\s*'\\u00A0',\s*' '\)/g, ".");
    } catch (e) {
      console.warn("Simplify(noText) failed:", e);
    }
    return xpath;
  }

  /** Return both simplified variants */
  function simplifyPair(el, doc) {
    return {
      textAware: simplifyXpath(el, doc),
      noText: simplifyXpathNoText(el, doc),
    };
  }

  /** Base pattern: improved anchors for tables and lists */
  function buildBasePattern(el, doc) {
    if (!el) throw new Error("Element not provided");
    const tag = el.tagName ? el.tagName.toLowerCase() : "*";
    const text = cleanNormalizedText(el.textContent || "");
    const shortText = text ? text.slice(0, Math.min(40, text.length)) : "";

    // 1️⃣ Direct ID
    if (el.id && !looksDynamic(el.id)) {
      return `//*[@id=${q(el.id)}]`;
    }

    // 2️⃣ Dropdown / list-like elements
    if (["li", "option", "div"].includes(tag) && isMeaningfulText(shortText)) {
      if (el.closest("select")) {
        const sel = el.closest("select");
        if (sel.id && !looksDynamic(sel.id)) {
          return `//*[@id=${q(sel.id)}]//option[normalize-space(.)=${q(shortText)}]`;
        }
      }

      const ul = el.closest("ul");
      if (ul) {
        if (ul.id && !looksDynamic(ul.id)) {
          return `//ul[@id=${q(ul.id)}]//li[normalize-space(.)=${q(shortText)}]`;
        }
        const cls = (ul.getAttribute("class") || "").trim();
        if (cls && !looksDynamic(cls)) {
          const pred = classTokenPred(cls, 2);
          return `//ul[${pred}]//li[contains(normalize-space(.),${q(shortText)})]`;
        }
      }

      const role = el.getAttribute("role");
      if (role && /(option|menuitem|listitem)/i.test(role)) {
        return `//${tag}[@role=${q(role)} and contains(normalize-space(.),${q(shortText)})]`;
      }

      return `//${tag}[contains(normalize-space(.),${q(shortText)})]`;
    }

    // 3️⃣ Table cells — prefer strong anchors
    if (["td", "th"].includes(tag)) {
      const table = el.closest("table,[role='table']");
      const cellText = cleanNormalizedText(el.textContent || "");
      if (table) {
        const tableId = table.getAttribute("id");
        const tableDataTest =
          table.getAttribute("data-testid") ||
          table.getAttribute("data-test") ||
          table.getAttribute("data-qa") ||
          table.getAttribute("data-cy");
        const tableClass = (table.getAttribute("class") || "").trim();
        const tableStableClass = stableClassTokens(tableClass, 3);

        if (tableDataTest && !looksDynamic(tableDataTest)) {
          return `//*[@data-testid=${q(tableDataTest)} or @data-test=${q(tableDataTest)} or @data-qa=${q(
            tableDataTest
          )} or @data-cy=${q(tableDataTest)}]//${tag}`;
        }
        if (tableId && !looksDynamic(tableId)) {
          return `//*[@id=${q(tableId)}]//${tag}`;
        }
        if (tableStableClass.length) {
          const cp = classTokenPred(tableStableClass.join(" "), 3);
          return `//table[${cp}]//${tag}`;
        }
      }
      if (cellText) return `//${tag}[normalize-space(.)=${q(cellText)}]`;
    }

    // 4️⃣ Label-wrapped or label-associated inputs
    if (["input", "textarea", "select"].includes(tag)) {
      if (el.id) {
        const labelNode = (getXPathRoot(el, doc)).querySelector(`label[for="${el.id}"]`);
        if (labelNode) {
          const labelText = cleanNormalizedText(labelNode.textContent || "");
          if (isMeaningfulText(labelText)) {
            return `//label[normalize-space(.)=${q(labelText)}]/${tag}`;
          }
        }
      }
      const labelWrap = el.closest("label");
      if (labelWrap) {
        const labelText = cleanNormalizedText(labelWrap.textContent || "");
        if (isMeaningfulText(labelText)) {
          return `//label[normalize-space(.)=${q(labelText)}]//${tag}`;
        }
      }

      let node = el.parentElement;
      for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
        const labels = node.querySelectorAll("label");
        for (const l of labels) {
          const lblText = cleanNormalizedText(l.textContent || "");
          if (isMeaningfulText(lblText)) {
            const children = Array.from(node.querySelectorAll("*"));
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
    const cls = (el.getAttribute("class") || "").trim();
    if (cls && !looksDynamic(cls)) {
      const pred = classTokenPred(cls, 2);
      return `//${tag}[${pred}]`;
    }

    // 7️⃣ Absolute fallback
    return buildAbsolutePath(el);
  }

  // -------------------- EXPORTS --------------------
  SmartXpathCore.builders = {
    // original API (text-aware)
    getRobustXPath,
    simplifyXpath,
    buildBasePattern,

    // new APIs
    getRobustXPathNoText,
    getRobustXPathPair,
    simplifyXpathNoText,
    simplifyPair,
  };
})();
