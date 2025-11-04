window.LocatorBuilder = (function () {

  function buildPOM(el, pageName = null) {
    if (!el) return null;

    // --- Get all XPath variants from SmartXpathBuilder ---
    const result = SmartXpathBuilder.getXPathVariants(el, document);

    // Logs for debug
    console.log("[LocatorBuilder] Unique XPath:", result.unique);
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
    const indexedXpath = result.indexed || "";
    const listXpath = result.list || "";

    // --- Build POM snippets ---
    const uniqueSnippet = uniqueXpath
      ? `@FindBy(xpath = "${uniqueXpath}")\nprivate WebElement ${varName};`
      : "";

    const indexedSnippet = indexedXpath
      ? `@FindBy(xpath = "${indexedXpath}")\nprivate WebElement ${varName}Indexed;`
      : "";

    const listSnippet = listXpath
      ? `@FindBy(xpath = "${listXpath}")\nprivate List<WebElement> ${varName}List;`
      : "";

    // --- Return all three variants and snippets ---
    return {
      // raw xpaths
      xpathUnique: uniqueXpath,
      xpathIndexed: indexedXpath,
      xpathList: listXpath,

      // pom snippets
      pomUniqueSnippet: uniqueSnippet,
      pomIndexedSnippet: indexedSnippet,
      pomListSnippet: listSnippet,

      // variable name
      varName: varName
    };
  }

  return { buildPOM };

})();
