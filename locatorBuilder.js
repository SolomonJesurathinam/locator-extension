(function (root) {
  function escapeSingleQuote(str) {
    return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }

  function buildPlaywrightLocator(el, cssSelector, xpathUnique) {
    if (el && typeof el.getAttribute === "function") {
      const testId = el.getAttribute("data-testid") || el.getAttribute("data-test") || el.getAttribute("data-qa");
      if (testId && testId.trim()) {
        return `page.getByTestId('${escapeSingleQuote(testId.trim())}')`;
      }

      const ariaLabel = el.getAttribute("aria-label");
      if (ariaLabel && ariaLabel.trim()) {
        return `page.getByLabel('${escapeSingleQuote(ariaLabel.trim())}')`;
      }

      const placeholder = el.getAttribute("placeholder");
      if (placeholder && placeholder.trim()) {
        return `page.getByPlaceholder('${escapeSingleQuote(placeholder.trim())}')`;
      }

      const tag = (el.tagName || "").toLowerCase();
      const role = el.getAttribute("role") || (tag === "button" ? "button" : tag === "a" ? "link" : null);
      const text = (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ");
      if (role && text && text.length <= 50) {
        return `page.getByRole('${role}', { name: '${escapeSingleQuote(text)}' })`;
      }
    }

    if (cssSelector) {
      return `page.locator('${escapeSingleQuote(cssSelector)}')`;
    }
    if (xpathUnique) {
      return `page.locator('xpath=${escapeSingleQuote(xpathUnique)}')`;
    }
    return "";
  }

  function buildCypressLocator(cssSelector, xpathUnique) {
    if (cssSelector) {
      return `cy.get('${escapeSingleQuote(cssSelector)}')`;
    }
    if (xpathUnique) {
      return `cy.xpath('${escapeSingleQuote(xpathUnique)}')`;
    }
    return "";
  }

  function buildPOM(el, pageName = null) {
    if (!el) return null;

    const result =
      root.SmartXpathCore && root.SmartXpathCore.variants
        ? root.SmartXpathCore.variants.getXPathVariants(el, root.document)
        : { unique: "", uniqueNoText: "", indexed: "", list: "" };

    let cssResult = { selector: "", method: "", reason: "" };
    if (root.SmartCssBuilder && typeof root.SmartCssBuilder.getRobustCss === "function") {
      try {
        cssResult = root.SmartCssBuilder.getRobustCss(el, root.document) || cssResult;
      } catch (e) {
        console.warn("[LocatorBuilder] SmartCssBuilder fallback:", e);
      }
    }

    let varName = "element";
    try {
      if (root.NameGenerator && typeof root.NameGenerator.generateName === "function") {
        varName = root.NameGenerator.generateName(result.unique || result.indexed || cssResult.selector, pageName);
      }
    } catch (e) {
      console.warn("[LocatorBuilder] NameGenerator fallback:", e);
    }

    const uniqueXpath = result.unique || "";
    const uniqueNoTextXpath = result.uniqueNoText || "";
    const indexedXpath = result.indexed || "";
    const listXpath = result.list || "";
    const cssSelector = cssResult.selector || "";

    const uniqueSnippet = uniqueXpath
      ? `@FindBy(xpath = "${uniqueXpath}")\nprivate WebElement ${varName};`
      : "";
    const uniqueNoTextSnippet = uniqueNoTextXpath
      ? `@FindBy(xpath = "${uniqueNoTextXpath}")\nprivate WebElement ${varName}NoText;`
      : "";
    const indexedSnippet = indexedXpath
      ? `@FindBy(xpath = "${indexedXpath}")\nprivate WebElement ${varName}Indexed;`
      : "";
    const listSnippet = listXpath
      ? `@FindBy(xpath = "${listXpath}")\nprivate List<WebElement> ${varName}List;`
      : "";

    const playwrightLocator = buildPlaywrightLocator(el, cssSelector, uniqueXpath);
    const playwrightPomSnippet = playwrightLocator
      ? `get ${varName}() {\n  return this.${playwrightLocator};\n}`
      : "";

    const cypressLocator = buildCypressLocator(cssSelector, uniqueXpath);
    const cypressPomSnippet = cypressLocator
      ? `${varName}() {\n  return ${cypressLocator};\n}`
      : "";

    return {
      xpathUnique: uniqueXpath,
      xpathUniqueNoText: uniqueNoTextXpath,
      xpathIndexed: indexedXpath,
      xpathList: listXpath,

      cssSelector: cssSelector,
      cssMethod: cssResult.method || "",
      cssReason: cssResult.reason || "",

      playwrightLocator: playwrightLocator,
      playwrightPomSnippet: playwrightPomSnippet,

      cypressLocator: cypressLocator,
      cypressPomSnippet: cypressPomSnippet,

      pomUniqueSnippet: uniqueSnippet,
      pomUniqueNoTextSnippet: uniqueNoTextSnippet,
      pomIndexedSnippet: indexedSnippet,
      pomListSnippet: listSnippet,

      varName: varName,
    };
  }

  function formatExportClass(snippets, framework = "playwright", pageName = "GeneratedPage") {
    const cleanClass =
      String(pageName || "GeneratedPage")
        .replace(/[^a-zA-Z0-9]+/g, " ")
        .trim()
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join("") || "GeneratedPage";

    const indented = (snippets || [])
      .map((s) =>
        String(s)
          .split("\n")
          .map((l) => "  " + l)
          .join("\n")
      )
      .join("\n\n");

    if (framework === "selenium") {
      return `import org.openqa.selenium.WebDriver;\nimport org.openqa.selenium.WebElement;\nimport org.openqa.selenium.support.FindBy;\nimport org.openqa.selenium.support.PageFactory;\nimport java.util.List;\n\npublic class ${cleanClass} {\n  public ${cleanClass}(WebDriver driver) {\n    PageFactory.initElements(driver, this);\n  }\n\n${indented}\n}\n`;
    }
    if (framework === "cypress") {
      return `export class ${cleanClass} {\n${indented}\n}\n`;
    }
    return `import { Page } from '@playwright/test';\n\nexport class ${cleanClass} {\n  constructor(private readonly page: Page) {}\n\n${indented}\n}\n`;
  }

  function scoreLocator(locatorStr) {
    const s = String(locatorStr || "").trim();
    if (!s) return { score: 0, tier: "Brittle" };

    if (/getByTestId|data-testid|data-test|data-qa/i.test(s)) return { score: 98, tier: "Resilient" };
    if (/getByRole|getByLabel|aria-label/i.test(s)) return { score: 92, tier: "Resilient" };
    if (/getByPlaceholder|@id=|#[a-zA-Z_-]+$/.test(s)) return { score: 86, tier: "Resilient" };
    if (/\[name=|@name=/.test(s)) return { score: 80, tier: "Moderate" };
    if (/\[\d+\]|nth-of-type|nth-child/.test(s)) return { score: 42, tier: "Brittle" };
    if ((s.match(/\//g) || []).length > 6 || (s.match(/>/g) || []).length > 4) {
      return { score: 48, tier: "Brittle" };
    }
    return { score: 74, tier: "Moderate" };
  }

  const api = { buildPOM, buildPlaywrightLocator, buildCypressLocator, formatExportClass, scoreLocator };
  root.LocatorBuilder = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
