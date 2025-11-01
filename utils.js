window.Utils = (function () {
  function toCamelCase(str) {
    return str
      .toLowerCase()
      .replace(/[^a-zA-Z0-9]+(.)/g, (m, chr) => chr.toUpperCase());
  }

  function getNameHint(el) {
    if (el.id && !/\d/.test(el.id)) return el.id;
    if (el.name) return el.name;
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label");
    if (el.innerText && el.innerText.trim().length < 20) {
      return el.innerText.trim().replace(/\s+/g, "_");
    }
    return el.tagName.toLowerCase();
  }

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).catch(err => console.error("Copy failed", err));
  }

  return { toCamelCase, getNameHint, copyToClipboard };
})();
