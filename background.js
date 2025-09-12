chrome.action.onClicked.addListener((tab) => {
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: [
      "utils.js",
      "locatorBuilder.js",
      "overlay.js",
      "ui.js",
      "locator.js",
      "NameGenerator.js",
      "SmartXpathBuilder.js",
      "SmartCssBuilder.js"
    ]
  });
});
