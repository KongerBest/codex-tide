const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 820 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(process.cwd() + "/preview.html").href);
    await page.waitForSelector("#cgl-liquid-style", { state: "attached", timeout: 4000 });
    await page.waitForTimeout(650);
    await page.screenshot({ path: "preview.png" });
    await page.mouse.move(1345, 803);
    await page.waitForTimeout(260);
    await page.locator("#toggle").click({ timeout: 2000 });
    assert.equal(await page.locator("#panel").isVisible(), true);
    await page.locator("#close").click();
    const checks = await page.evaluate(() => {
      const block = document.createElement("div");
      block.innerHTML =
        '<div role="dialog"></div><div role="menu"></div><div role="listbox"></div><div role="tooltip"></div><div data-composer-rail-item><div class="vertical-scroll-fade-mask min-h-token-button-composer"></div></div><main><header class="header-test pointer-events-none x--app-shell-content-fade" style="background-image:linear-gradient(black,black)"></header><div class="messaging-root messaging-embedded"><div class="conversation-footer"><div class="composer-wrap" style="border-bottom:14px solid black"></div></div></div></main>';
      document.body.append(block);
      return [...block.children]
        .slice(0, 5)
        .map((e) => getComputedStyle(e).backdropFilter)
        .concat(
          getComputedStyle(block.querySelector("header")).backgroundImage,
          getComputedStyle(block.querySelector(".composer-wrap")).borderBottomColor,
        );
    });
    console.log(checks);
    assert.ok(checks.slice(0, 5).every((x) => x.includes("blur")));
    assert.equal(checks[5], "none");
    assert.equal(checks[6], "rgba(0, 0, 0, 0)");
    await page.setViewportSize({ width: 480, height: 720 });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
    assert.equal(
      await page.evaluate(() => {
        window.__cglLiquidGlass.dispose();
        return !document.querySelector("#cgl-liquid-style,#cgl-liquid-controls,#cgl-liquid-background");
      }),
      true,
    );
    assert.deepEqual(errors, []);
    console.log("demo passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
