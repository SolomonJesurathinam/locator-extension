chrome.action.onClicked.addListener(async (tab) => {
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: [
      "utils.js",
      "locatorBuilder.js",
      "overlay.js",
      "ui.js",
      "locator.js",
      "NameGenerator.js",
      "xpath/constants.js",
      "xpath/helpers.js",
      "xpath/xpath-utils.js",
      "xpath/structural-helpers.js",
      "xpath/xpath-builders.js",
      "xpath/variant-generator.js",
      "xpath/main.js"
    ]
  });

});
