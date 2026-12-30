const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const LocatorBuilder = require("../locatorBuilder.js");

test("manifest.json is valid Manifest V3 and registers SmartCssBuilder.js", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.side_panel.default_path, "panel.html");
  const resources = manifest.web_accessible_resources[0].resources;
  assert.ok(resources.includes("SmartCssBuilder.js"));
  assert.ok(resources.includes("locatorBuilder.js"));
});

test("buildPlaywrightLocator prioritizes testId, aria-label, placeholder, and role", () => {
  const makeEl = (attrs, tagName = "button", text = "Submit") => ({
    tagName,
    innerText: text,
    getAttribute: (k) => attrs[k] ?? null,
  });

  assert.equal(
    LocatorBuilder.buildPlaywrightLocator(makeEl({ "data-testid": "login-btn" }), "#btn", "//button"),
    "page.getByTestId('login-btn')"
  );
  assert.equal(
    LocatorBuilder.buildPlaywrightLocator(makeEl({ "aria-label": "Close dialog" }), "#x", "//button"),
    "page.getByLabel('Close dialog')"
  );
  assert.equal(
    LocatorBuilder.buildPlaywrightLocator(makeEl({ placeholder: "Search docs" }, "input", ""), "input", "//input"),
    "page.getByPlaceholder('Search docs')"
  );
  assert.equal(
    LocatorBuilder.buildPlaywrightLocator(makeEl({}, "button", "Checkout Now"), ".btn", "//button"),
    "page.getByRole('button', { name: 'Checkout Now' })"
  );
  assert.equal(
    LocatorBuilder.buildPlaywrightLocator(makeEl({}, "div", ""), "#card > span", "//div"),
    "page.locator('#card > span')"
  );
});

test("formatExportClass generates valid Playwright, Selenium, and Cypress Page Objects", () => {
  const pw = LocatorBuilder.formatExportClass(["get loginBtn() {\n  return this.page.getByTestId('login');\n}"], "playwright", "login page");
  assert.ok(pw.includes("export class LoginPage"));
  assert.ok(pw.includes("import { Page } from '@playwright/test';"));

  const sel = LocatorBuilder.formatExportClass(['@FindBy(xpath = "//button")\nprivate WebElement loginBtn;'], "selenium", "LoginPage");
  assert.ok(sel.includes("public class LoginPage"));
  assert.ok(sel.includes("PageFactory.initElements"));

  const cy = LocatorBuilder.formatExportClass(["loginBtn() {\n  return cy.get('#login');\n}"], "cypress", "LoginPage");
  assert.ok(cy.includes("export class LoginPage"));
});

test("scoreLocator ranks data-testid/role higher than deep indexed XPaths", () => {
  const high = LocatorBuilder.scoreLocator("page.getByTestId('submit-order')");
  const role = LocatorBuilder.scoreLocator("page.getByRole('button', { name: 'Pay' })");
  const low = LocatorBuilder.scoreLocator("//div[1]/div[2]/ul/li[4]/button[1]");
  assert.equal(high.tier, "Resilient");
  assert.ok(high.score >= 95);
  assert.equal(role.tier, "Resilient");
  assert.equal(low.tier, "Brittle");
  assert.ok(low.score < 55);
});
