window._SmartXpath = window._SmartXpath || {};

(function (ns) {
  ns.MAX_TEXT_LENGTH = 60;
  ns.ATTR_PRIORITY = [
    'name', 'id', 'class', 'data-testid', 'data-test',
    'aria-label', 'placeholder', 'title', 'role', 'type', 'value'
  ];
  ns.ATTR_BLACKLIST = [
    'href', 'src', 'onclick', 'onload', 'tabindex',
    'width', 'height', 'style', 'size', 'maxlength'
  ];
})(window._SmartXpath);
