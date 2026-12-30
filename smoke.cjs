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
    const backgroundVideo = page.locator("#cgl-liquid-background video");
    await backgroundVideo.evaluate((video) => {
      video.muted = false;
      video.volume = 0.5;
    });
    await page.waitForFunction(
      () => {
        const v = document.querySelector("#cgl-liquid-background video");
        return v.defaultMuted && v.muted && v.volume === 0;
      },
      null,
      { timeout: 2000 },
    );
    await page.waitForTimeout(650);
    if (process.argv.includes("--snapshot")) await page.screenshot({ path: "preview.png" });
    await page.mouse.move(1345, 803);
    await page.waitForTimeout(260);
    await page.locator("#toggle").click({ timeout: 2000 });
    assert.equal(await page.locator("#panel").isVisible(), true);
    const tone = page.locator("#toneMode");
    assert.equal(await tone.inputValue(), "auto");
    const autoColor = await page.locator("#toneHex").inputValue();
    assert.match(autoColor, /^#[0-9A-F]{6}$/);
    const bg = () =>
      page.locator(".composer-surface-chrome").evaluate((e) => getComputedStyle(e).backgroundColor);
    await page.evaluate(() => {
      const pane = document.createElement("main");
      pane.id = "palette-test";
      pane.hidden = true;
      pane.innerHTML = `
        <div class="command-menu-dialog" role="dialog"><div class="unified-search-surface" cmdk-root><input role="combobox"></div></div>
        <div class="bg-surface-elevated-secondary"><div data-mention-list-scroll-area><div class="sticky x--suggestion-menu-header-background"></div></div></div>
        <aside class="x--app-shell-panel-background"><div class="px-panel bg-surface">
          <div class="controlSurface-test x--color-background-viewer-control"><input role="combobox"></div>
          <button class="bg-secondary-soft rounded-2xl"></button>
        </div></aside>
        <div class="group/tab"><button role="tab" aria-selected="true"></button></div>`;
      document.body.append(pane);
    });
    const checkTint = async () => {
      const colors = await page.evaluate(() => {
        const pane = document.querySelector("#palette-test");
        const bg = (q) => getComputedStyle(pane.querySelector(q)).backgroundColor;
        const root = getComputedStyle(document.documentElement);
        return {
          panel: root.getPropertyValue("--tide-panel").replaceAll(" ", ""),
          bright: root.getPropertyValue("--tide-bright").replaceAll(" ", ""),
          input: bg(".unified-search-surface input"),
          surfaces: [".command-menu-dialog", ".bg-surface-elevated-secondary", ".sticky", "aside"].map(
            bg,
          ),
          fields: [".controlSurface-test", ".rounded-2xl", '[class~="group/tab"]'].map(bg),
        };
      });
      assert.equal(colors.input, "rgba(0, 0, 0, 0)");
      for (const value of colors.surfaces)
        assert.ok(value.replaceAll(" ", "").startsWith("rgba(" + colors.panel + ","), value);
      for (const value of colors.fields)
        assert.ok(value.replaceAll(" ", "").startsWith("rgba(" + colors.bright + ","), value);
      return colors.panel;
    };
    const autoPanel = await checkTint();
    const reply = page.locator('[data-markdown-text-style="assistant-message"]');
    const checkReply = async () => {
      const metrics = await reply.evaluate((el) => {
        const style = getComputedStyle(el);
        const rgb = (str) => str.match(/[\d.]+/g).map(Number);
        const [r, g, b, a] = rgb(style.backgroundColor);
        // Composite against a white wallpaper, the brightest possible backdrop.
        const luminance = (channels) =>
          channels.reduce((sum, value, i) => {
            const x = value / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        const white = [r, g, b].map((v) => v * a + 255 * (1 - a));
        return {
          contrast: (luminance(rgb(style.color)) + 0.05) / (luminance(white) + 0.05),
          overflow: el.scrollWidth - el.clientWidth,
          filter: style.backdropFilter,
        };
      });
      assert.ok(metrics.contrast >= 4.5);
      assert.ok(metrics.overflow <= 1);
      assert.match(metrics.filter, /blur/);
      console.log("Reply contrast over white", metrics.contrast.toFixed(2));
    };
    await checkReply();
    const beforeColor = await bg();
    await tone.selectOption("manual");
    await page.locator("#toneHex").fill("CC3355");
    await page.locator("#toneHex").press("Enter");
    assert.equal(await page.locator("#toneHex").inputValue(), "#CC3355");
    await checkReply();
    await page.waitForTimeout(450);
    assert.notEqual(await bg(), beforeColor);
    assert.notEqual(await checkTint(), autoPanel);
    await page.locator("#palette-test").evaluate((el) => el.remove());
    await page.locator("#swatches button").nth(1).click();
    assert.equal(await page.locator("#toneHex").inputValue(), "#67C8A2");
    await page.reload();
    await page.waitForTimeout(400);
    assert.equal(await tone.inputValue(), "manual");
    assert.equal(await page.locator("#toneHex").inputValue(), "#67C8A2");
    await page.mouse.move(300, 300);
    await page.mouse.move(1345, 803);
    await page.locator("#toggle").click({ timeout: 3000 });
    await tone.selectOption("auto");
    assert.equal(await page.locator("#toneHex").inputValue(), autoColor);
    console.log("Auto/custom, presets and persistence passed", autoColor);

    if (process.argv.includes("--snapshot")) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: "appearance.png" });
    }
    await page.mouse.move(70, 180);
    await page.waitForTimeout(90);
    const lensX = () =>
      page.locator("aside.app-shell-left-panel").evaluate((el) => el.style.getPropertyValue("--lens-x"));
    assert.ok(await lensX());
    const preset = page.locator("#presets button");
    assert.equal(await preset.count(), 5);
    for (const [i, radius] of [22, 18, 10, 26, 24].entries()) {
      await preset.nth(i).click();
      assert.equal(await preset.nth(i).getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("#radius").inputValue(), String(radius));
    }
    const sampleLight = async (color) => {
      await page.evaluate(async (color) => {
        const bg = document.querySelector("#cgl-liquid-background");
        const img = bg.querySelector("img") || new Image();
        const canvas = document.createElement("canvas");
        const c = canvas.getContext("2d");
        c.fillStyle = color;
        c.fillRect(0, 0, canvas.width, canvas.height);
        img.src = canvas.toDataURL();
        await img.decode();
        bg.prepend(img);
        document.dispatchEvent(new Event("visibilitychange"));
      }, color);
      await page.waitForTimeout(400);
      return reply.evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--t2-local")));
    };
    const dark = await sampleLight("black"),
      bright = await sampleLight("white");
    console.log("Adaptive opacity", dark, bright);
    assert.ok(bright > dark && dark >= 0.72);
    assert.equal(await page.locator("#toneHex").inputValue(), "#F19DB6");
    await page.locator('[aria-controls="glass"]').click();
    await page.locator("#adaptive").uncheck();
    assert.equal(await sampleLight("black"), 0);
    await page.locator("#radius").fill("16");
    await page.locator("#motion").uncheck();
    assert.equal(await page.locator("html").getAttribute("data-tide-motion"), null);
    await page.locator("#glow").uncheck();
    assert.equal(await page.locator("html").getAttribute("data-tide-glow"), null);
    await page.mouse.move(70, 180);
    await page.waitForTimeout(90);
    assert.equal(await lensX(), "");
    await page.locator('[aria-controls="wall"]').click();
    assert.ok(await page.locator("#file").isVisible());
    await page.evaluate(() => document.querySelector("#cgl-liquid-background img").remove());
    await page.locator("#reset").click();
    await page.locator('[aria-controls="looks"]').click();
    assert.equal(await page.locator("#radius").inputValue(), "20");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(120);
    assert.equal(await page.locator("html").getAttribute("data-tide-motion"), null);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(400);
    const fade = await page.evaluate(async () => {
      const box = document.createElement("div");
      box.className = "thread-scroll-container";
      box.style.cssText = "position:fixed;top:0;left:0;height:360px;width:300px;overflow:auto;padding-top:32px";
      box.innerHTML = '<div class="scrollColumn-test" style="height:900px"></div><div class="footer-test" style="position:sticky;bottom:0"><div class="ComposerLayoutRoot-test" style="height:80px"></div></div>';
      document.body.append(box);
      const col = box.firstElementChild;
      const marks = [];
      for (const y of [0, 140, 0]) {
        box.scrollTop = y;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        marks.push([parseFloat(col.style.getPropertyValue("--tide-top")), getComputedStyle(col).maskImage]);
      }
      box.remove();
      return marks;
    });
    for (const [i, expected] of [-32, 108, -32].entries()) {
      assert.ok(Math.abs(fade[i][0] - expected) < 1);
      assert.match(fade[i][1], /0\.88/);
    }
    const chrome = await page.evaluate(() => {
      const frame = document.createElement("div");
      frame.className = "shell-debug-panel-margins";
      frame.setAttribute("data-app-shell-frame", "");
      frame.style.cssText = "position:fixed;inset:0;--radius-xl-base:12px;background:white";
      frame.innerHTML = `
        <div class="h-(--app-shell-application-menu-height)" style="height:36px">
          <button>Menu</button><button disabled>Forward</button>
        </div>
        <div data-app-shell-workspace-row style="display:flex;height:300px">
          <aside class="app-shell-left-panel" data-cgl-lens style="width:120px"></aside>
          <div data-app-shell-surface-backing style="border-radius:12px 0 0 12px"></div><main data-app-shell-main-surface style="flex:1;border-radius:12px 0 0 12px"></main>
        </div>`;
      document.body.append(frame);
      const bar = frame.firstElementChild;
      const bounds = (q) => {
        const rect = frame.querySelector(q).getBoundingClientRect();
        return [rect.top, rect.bottom];
      };
      const result = {
        joints: ["aside", "[data-app-shell-surface-backing]", "main"].map(q =>
          getComputedStyle(frame.querySelector(q)).borderRadius),
        sidebar: bounds("aside"),
        main: bounds("main"),
        background: getComputedStyle(bar).backgroundColor,
        label: getComputedStyle(bar.firstElementChild).color,
        disabled: getComputedStyle(bar.lastElementChild).opacity,
      };
      frame.remove();
      return result;
    });
    assert.deepEqual(chrome.sidebar, chrome.main);
    assert.deepEqual(chrome.joints, ["0px 0px 0px 12px", "0px", "0px"]);
    assert.ok(chrome.background.endsWith("0.81)"));
    assert.equal(chrome.label, "rgb(245, 248, 252)");
    assert.equal(chrome.disabled, "0.54");
    const pages = await page.evaluate(() => {
      const demo = document.createElement("main");
      demo.innerHTML = `
        <div data-app-shell-inline-page-header>
          <div data-sticky data-expand-search><div class="border"><input class="bg-transparent"></div></div>
          <div class="grid @min-[581px]/page-grid:grid-cols-2"><div id="plugin"></div></div>
          <ul class="grid auto-rows-fr"><li><button class="border-dashed"></button></li></ul>
          <div class="bg-surface"></div>
        </div>
        <div data-composer-rail-item data-composer-utility-rail></div>
        <div class="HomeComposer-test" data-composer-layout>
          <div data-composer-body style="background:#333"></div>
        </div>`;
      document.body.append(demo);
      const colors = [
        "[data-sticky]",
        ".border",
        "#plugin",
        ".border-dashed",
        ".bg-surface",
        "[data-composer-utility-rail]",
        "[data-composer-body]",
      ].map(
        (q, i) => getComputedStyle(demo.querySelector(q), i === 0 ? "::before" : null).backgroundColor,
      );
      demo.remove();
      return colors;
    });
    assert.equal(pages.pop(), "rgba(0, 0, 0, 0)");
    for (const color of pages) assert.match(color, /^rgba\(\d+, \d+, \d+, 0\.[1-9]/);
    const project = await page.evaluate(() => {
      const dialog = document.createElement("section");
      dialog.setAttribute("role", "dialog");
      dialog.innerHTML =
        '<form><div class="border"><input class="bg-transparent"></div><div class="divide-y bg-primary-soft"></div></form>';
      document.body.append(dialog);
      const colors = ["input", ".border", ".divide-y"].map(
        (q) => getComputedStyle(dialog.querySelector(q)).backgroundColor,
      );
      dialog.remove();
      return colors;
    });
    assert.equal(project[0], "rgba(0, 0, 0, 0)");
    assert.notEqual(project[0], project[1]);
    assert.equal(project[1], project[2]);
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
    const materials = await page.evaluate(() => {
      const fixture = document.createElement("main");
      fixture.innerHTML = `
        <div class="command-menu-dialog" role="dialog"><div cmdk-root style="backdrop-filter:blur(24px)"><div role="listbox"></div></div></div>
        <div class="composer-attachment-surface">
          <span class="composer-attachment-surface absolute inset-0 pointer-events-none ring-inset"></span>
          <button class="rounded-full bg-surface-elevated-secondary"></button>
        </div>
        <div class="annotationTheme-test bg-surface-elevated-secondary" role="toolbar"></div>
        <div class="group/summary-panel bg-surface-elevated-secondary"></div>
        <div class="bg-[var(--app-shell-panel-background)]"><div class="px-panel bg-surface" style="background:black"></div></div>
        <div class="controlSurface-test x--color-background-viewer-control"></div>
        <div role="alertdialog"></div><div data-sonner-toast></div>
        <div role="listbox"></div>`;
      document.body.append(fixture);
      const style = (q) => getComputedStyle(fixture.querySelector(q));
      const result = {
        clear: ["[cmdk-root]", "[role=listbox]", ".ring-inset", ".px-panel"].map((q) => [
          style(q).backgroundColor,
          style(q).backdropFilter,
        ]),
        glass: [
          ".command-menu-dialog",
          "button",
          "[role=toolbar]",
          '[class*="summary-panel"]',
          '[class*="--app-shell-panel-background"]',
          "[role=alertdialog]",
          "[data-sonner-toast]",
          ":scope > [role=listbox]",
        ].map((q) => style(q).backdropFilter),
        viewer: style('[class*="controlSurface-"]').getPropertyValue(
          "--color-background-viewer-control",
        ),
      };
      fixture.remove();
      return result;
    });
    for (const [color, filter] of materials.clear) {
      assert.equal(color, "rgba(0, 0, 0, 0)");
      assert.equal(filter, "none");
    }
    assert.ok(materials.glass.every((filter) => filter.includes("blur")));
    assert.ok(materials.viewer.replaceAll(" ", "").includes(autoPanel));

    await page.setViewportSize({ width: 480, height: 720 });
    await page.waitForTimeout(300);
    await checkReply();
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
