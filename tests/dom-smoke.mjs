/**
 * Real Headless Chromium DOM Smoke Test for Locator Extension v3.5.
 * Injects the actual extension scripts into a live browser DOM and verifies
 * Smart CSS, Unique XPath, Playwright, Cypress, Selenium POM, and Stability Score.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const scriptsToInject = [
  'utils.js',
  'SmartCssBuilder.js',
  'NameGenerator.js',
  'xpath/constants.js',
  'xpath/helpers.js',
  'xpath/xpath-utils.js',
  'xpath/structural-helpers.js',
  'xpath/xpath-builders.js',
  'xpath/variant-generator.js',
  'xpath/main.js',
  'locatorBuilder.js',
];

const html = `<!doctype html>
<html lang="en">
<body>
  <main>
    <h1>Sign In</h1>
    <form id="login-form">
      <input id="email" type="email" placeholder="Work Email" aria-label="Email Address" />
      <button data-testid="submit-login" class="primary-btn">Sign In</button>
    </form>
  </main>
</body>
</html>`;

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setContent(html);

  for (const script of scriptsToInject) {
    await page.addScriptTag({ path: path.join(rootDir, script) });
  }

  const result = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="submit-login"]');
    const pom = window.LocatorBuilder.buildPOM(btn, 'LoginPage');
    const score = window.LocatorBuilder.scoreLocator(pom.playwrightLocator);
    const cssMatches = pom.cssSelector ? document.querySelectorAll(pom.cssSelector).length : 0;
    const xpathSnap = pom.xpathUnique
      ? document.evaluate(pom.xpathUnique, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null).snapshotLength
      : 0;
    return { pom, score, cssMatches, xpathSnap };
  });

  console.log('Browser DOM Smoke Result:', JSON.stringify(result, null, 2));
  assert.equal(result.pom.playwrightLocator, "page.getByTestId('submit-login')");
  assert.equal(result.score.tier, 'Resilient');
  assert.ok(result.score.score >= 95);
  assert.equal(result.cssMatches, 1, 'Smart CSS selector must uniquely match 1 element');
  assert.equal(result.xpathSnap, 1, 'Unique XPath must uniquely match 1 element');
  assert.ok(result.pom.cypressLocator.startsWith("cy.get('"));
  assert.ok(result.pom.pomUniqueSnippet.includes('@FindBy(xpath ='));
  console.log('✅ Real Chromium DOM smoke test PASSED!');
} finally {
  await browser.close();
}
