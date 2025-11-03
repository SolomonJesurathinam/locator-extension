// main.js
(function () {
  window.SmartXpathCore = window.SmartXpathCore || {};
  if (!SmartXpathCore.constants ||
      !SmartXpathCore.helpers ||
      !SmartXpathCore.xpathUtils ||
      !SmartXpathCore.structural ||
      !SmartXpathCore.builders ||
      !SmartXpathCore.variants) {
    console.warn('SmartXpathCore modules are not fully loaded. Ensure load order is correct.');
  }

  window.SmartXpathBuilder = {
    getXPathVariants: function (el, doc) {
      return SmartXpathCore.variants.getXPathVariants(el, doc);
    }
  };
})();
