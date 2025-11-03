// constants.js
window.SmartXpathCore = window.SmartXpathCore || {};

SmartXpathCore.constants = {
  MAX_TEXT_LENGTH: 60,
  ATTR_PRIORITY: [
    'name', 'id', 'class', 'data-testid', 'data-test',
    'aria-label', 'placeholder', 'title', 'role', 'type', 'value'
  ],
  ATTR_BLACKLIST: [
    'href', 'src', 'onclick', 'onload', 'tabindex',
    'width', 'height', 'style', 'size', 'maxlength'
  ]
};
