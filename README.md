<div align="center">

# Locator Tool v3.5 (Chrome Side Panel Extension)

**Manifest V3 Chrome Side Panel companion generating flake-scored locators & ready-to-paste Page Objects for Playwright, Selenium (Java), Cypress, Smart CSS, and XPath.**

![CI](https://github.com/SolomonJesurathinam/locator-extension/actions/workflows/ci.yml/badge.svg)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?style=flat-square)
![Playwright](https://img.shields.io/badge/Playwright-POM_+_Locators-2EAD33?style=flat-square)
![Selenium](https://img.shields.io/badge/Selenium-@FindBy_Java-43B02A?style=flat-square)
![Cypress](https://img.shields.io/badge/Cypress-cy.get-17202C?style=flat-square)

</div>

---

## Workflow

```mermaid
flowchart LR
    Click["Click Any Element in Chrome"] --> Core["SmartXpathCore + SmartCssBuilder"]
    Core --> Score["Stability Scorer (0-100 · Resilient/Brittle)"]
    Score --> Tabs["Framework Tabs<br/>Playwright · Selenium · Cypress"]
    Tabs --> Eval["Live CSS / XPath Match Evaluator"]
    Tabs --> Export["1-Click Export Page Object (.ts / .java / .js)"]
```

---

## Standout Features (v3.5)

- **Multi-Framework Tabs (`All` · `Playwright` · `Selenium` · `Cypress`):** Generates `page.getByTestId` / `getByRole` / `getByLabel`, `cy.get(...)`, and Selenium `@FindBy` snippets simultaneously
- **Locator Stability Score (`0–100`):** Color-coded *Resilient / Moderate / Brittle* badge on every snippet so teams stop committing fragile indexed XPaths
- **Live CSS / XPath Match Evaluator:** Paste or tweak any selector in the Side Panel to test uniqueness (`1 unique match ✓`) and pulse-highlight matched DOM nodes live
- **1-Click Export POM (`Export POM`):** Downloads collected locators directly as a typed `.ts` (Playwright), `.java` (Selenium), or `.js` (Cypress) Page Object class

## Load Locally in Chrome

1. Open `chrome://extensions/` and enable **Developer mode**.
2. Click **Load unpacked** and pick this folder.
3. Click the **Locator Tool** toolbar icon → **Start** → click any element (hold `` ` `` backtick to click normally without capturing).

## Run Unit Tests

```bash
node --test tests/locator-extension.test.js
```
