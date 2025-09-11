window.NameGenerator = (function () {
  // For now: hardcoded stub
  function generateName(xpath, css, pageName) {
    // In future, ML model will use xpath/css/pageName to suggest better names
    // For now, return dummy predictable names
    if (xpath.includes("textarea")) return "textareaField";
    if (css.includes("button")) return "submitButton";
    return "autoElement";
  }

  return { generateName };
})();
