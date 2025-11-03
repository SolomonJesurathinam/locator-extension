// helpers.js
(function () {
window.SmartXpathCore = window.SmartXpathCore || {};
const { MAX_TEXT_LENGTH } = SmartXpathCore.constants;

function q(s) {
  s = String(s || '');
  if (s.indexOf("'") === -1) return `'${s}'`;
  if (s.indexOf('"') === -1) return `"${s}"`;
  const parts = s.split("'");
  return "concat(" + parts.map((p, i) => (i ? `,"'",` : "") + `'${p}'`).join("") + ")";
}

function normalizeText(s) {
  if (!s) return '';
  return String(s)
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMeaningfulText(s) {
  const t = normalizeText(s);
  if (!t || t.length > MAX_TEXT_LENGTH) return false;
  if (!/[a-zA-Z]/.test(t)) return false;
  if (/[{};=:#%]/.test(t) && !/[a-zA-Z]/.test(t)) return false;
  return true;
}

function looksDynamic(v) {
  if (!v) return false;
  const s = String(v).trim();
  if (/^[0-9]+$/.test(s)) return true;
  if (s.length >= 24 && /[0-9a-f]{8,}/i.test(s)) return true;
  if (/[_-]\d+$/.test(s)) return true;
  if (/(tmp|sess|guid|token|uid|rid|auto|gen|rand)/i.test(s)) return true;
  if (/^[a-z]{1,3}\d{2,}|^\d+[a-z]{2,}/i.test(s) && s.length < 10) return true;
  return false;
}

SmartXpathCore.helpers = { q, normalizeText, isMeaningfulText, looksDynamic };
})();

