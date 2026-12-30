# Locator Tool (Chrome Extension)

A **Manifest V3** Chrome extension that opens a full interactive **Side Panel** for inspecting DOM elements and generating resilient **CSS selectors** and **XPath** locators for test automation (Playwright, Selenium, Appium).

## Features

- **Chrome Side Panel UI:** Dedicated inspection workspace (`panel.html`) without cluttering the target page
- **Smart CSS & XPath Builders:** Structural helpers, variant generators (`xpath/`), and smart selector naming (`NameGenerator.js`, `SmartCssBuilder.js`)
- **Live Overlay & One-Click Copy:** Highlights hovered DOM nodes and copies generated locators to the clipboard (`clipboardWrite`)

## Load Locally in Chrome

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this repository folder.
4. Click the **Locator Tool** toolbar icon to open the Side Panel.
