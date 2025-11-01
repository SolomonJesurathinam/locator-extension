window.NameGenerator = (function () {
  // For now: hardcoded stub
  function generateName(xpath, pageName) {
    // In future, ML model will use xpath/css/pageName to suggest better names
    // For now, return dummy predictable names
    if (xpath.includes("textarea")) return "textareaField";
    return "autoElement";
  }

  return { generateName };
})();
