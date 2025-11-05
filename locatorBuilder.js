window.LocatorBuilder = (function () {

  function buildPOM(el, pageName = null) {
    if (!el) return null;

    // --- Get all XPath variants from SmartXpathCore ---
    const result = SmartXpathCore.variants.getXPathVariants(el, document);

    // 🔹 Debug logs
    console.log("[LocatorBuilder] Unique XPath:", result.unique);
    console.log("[LocatorBuilder] Unique (NoText) XPath:", result.uniqueNoText);
    console.log("[LocatorBuilder] Indexed XPath:", result.indexed);
    console.log("[LocatorBuilder] List XPath:", result.list);

    // --- Generate variable name ---
    let varName = "element";
    try {
      varName = NameGenerator.generateName(result.unique || result.indexed, pageName);
    } catch (e) {
      console.warn("[LocatorBuilder] NameGenerator fallback:", e);
    }

    // --- Prepare final values ---
    const uniqueXpath = result.unique || "";
    const uniqueNoTextXpath = result.uniqueNoText || "";
    const indexedXpath = result.indexed || "";
    const listXpath = result.list || "";

    // --- Build POM snippets ---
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

    // --- Return all 4 variants + POM snippets ---
    return {
      // raw XPaths
      xpathUnique: uniqueXpath,
      xpathUniqueNoText: uniqueNoTextXpath,
      xpathIndexed: indexedXpath,
      xpathList: listXpath,

      // POM snippets
      pomUniqueSnippet: uniqueSnippet,
      pomUniqueNoTextSnippet: uniqueNoTextSnippet,
      pomIndexedSnippet: indexedSnippet,
      pomListSnippet: listSnippet,

      // variable name
      varName: varName
    };
  }

  return { buildPOM };

})();
