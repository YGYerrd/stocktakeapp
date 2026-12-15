const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(4000);
    const stock = [
      ["Product", "StockBin", "Expected", "Description"],
      ...["0", "1", "27B2B", "MAIN", "MEZ01A01", "UPSTAIRS", "R27E01"].map(
        (code) => ["Back", "1/" + code, "4", "Part"],
      ),
      ...Array.from({ length: 8 }, (_, i) => [
        "P" + i,
        "1/AA01",
        "12",
        "Bearing " + i,
      ]),
      ...["AA02", "AB02", "AB01", "CD23", "CD24", "CE01", "CE02"].map(
        (code) => ["X", "1/" + code, "1", "Part"],
      ),
    ];
    for (const [name, data] of Object.entries({
      stock,
      catalogue: [],
      families: [[], []],
    })) {
      await p.route("**/" + name + ".js", (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: "window." + name + "=" + JSON.stringify(data),
        }),
      );
    }
    await p.route("**/bins.js", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: 'window.stockBins=["1/AA04"]',
      }),
    );
    await p.goto(process.env.TEST_URL || "http://127.0.0.1:4312");
    await p.click(".choose-area");
    await p.click('dialog [data-act="area:All"]');
    assert.deepEqual(await p.locator(".rack-card").allTextContents(), [
      "A",
      "C",
    ]);
    await p.click('[data-act="visit:A"]');
    await p.click('[data-act="bin:1/AA01"]');
    await p.fill("#name", "Tester");
    await p.click("#apply");
    const arrow = (name) => p.locator('[data-direction="' + name + '"]');
    assert.equal(await p.locator(".swipe-target").count(), 4);
    assert(await arrow("left").isDisabled());
    assert(await arrow("up").isDisabled());
    assert(await arrow("down").isEnabled());
    assert(await arrow("right").isEnabled());
    await arrow("down").tap();
    await p.getByRole("heading", { name: "Bin AB01" }).waitFor();
    assert(await arrow("down").isDisabled());
    await arrow("up").tap();
    await p.getByRole("heading", { name: "Bin AA01" }).waitFor();
    await arrow("right").tap();
    await p.getByRole("heading", { name: "Bin AA02" }).waitFor();
    await arrow("left").tap();
    await p.getByRole("heading", { name: "Bin AA01" }).waitFor();
    const nav = p.getByRole("group", { name: "Bin navigation" });
    assert.equal(await nav.locator("h1").count(), 1);
    await nav.getByText("Swipe or tap to change bin").waitFor();
    if (process.env.SWIPE_SCREENSHOT)
      await p.evaluate(() =>
        Promise.all(document.getAnimations().map((a) => a.finished)),
      );
    if (process.env.SWIPE_SCREENSHOT)
      await p.screenshot({ path: process.env.SWIPE_SCREENSHOT });
    const q = p.locator(".qty");
    const clear = p.getByRole("button", { name: "Clear quantity for P0" });
    const clearBox = await clear.boundingBox();
    const qtyBox = await q.first().boundingBox();
    assert(clearBox.x + clearBox.width <= qtyBox.x);
    assert(Math.abs(clearBox.y - qtyBox.y) < 6);
    await q.first().fill("5");
    await clear.tap();
    assert.equal(await q.first().inputValue(), "");
    assert.equal(
      await p.locator(".expected").first().innerText(),
      "Expected 12",
    );
    assert.equal(await p.getByText("Set zero").count(), 0);
    const note = p.locator('[data-act^="note:"]').first();
    await note.click();
    const text = p.locator("[data-note]").first();
    await text.fill("Check");
    await note.click();
    assert(await text.isHidden());
    await note.click();
    assert.equal(await text.inputValue(), "Check");
    await note.click();
    for (let i = 0; i < 7; i++) {
      await q.nth(i).fill("0");
      await q.nth(i).press("Enter");
      const offset = await p.evaluate(() => {
        const r = document.activeElement
          .closest("article")
          .getBoundingClientRect();
        return r.top + r.height / 2 - innerHeight / 2;
      });
      assert(Math.abs(offset) < 2, "centre offset " + offset);
    }
    const session = await p.context().newCDPSession(p);
    async function swipe(dx, dy, code) {
      const box = await p.locator(".bin-heading").boundingBox();
      const x = box.x + 115,
        y = box.y + box.height / 2;
      for (let i = 0; i <= 5; i++) {
        await session.send("Input.dispatchTouchEvent", {
          type: i === 0 ? "touchStart" : i === 5 ? "touchEnd" : "touchMove",
          touchPoints:
            i === 5 ? [] : [{ x: x + (dx * i) / 4, y: y + (dy * i) / 4 }],
        });
      }
      await p
        .getByRole("heading", { name: "Bin " + code, exact: true })
        .waitFor();
    }
    await swipe(-85, 0, "AA02");
    await swipe(0, -85, "AB02");
    await swipe(85, 0, "AB01");
    await swipe(0, 85, "AA01");
    assert.equal(await q.first().inputValue(), "0");
    assert.equal(await text.inputValue(), "Check");
    await p.click('[data-act="returnRack"]');
    await p.click('[data-act="bin:1/AA03"]');
    assert.equal(await q.count(), 0);
    assert.equal(await p.locator(".dock").count(), 0);
    await swipe(-85, 0, "AA04");
    await arrow("left").tap();
    await p.getByRole("heading", { name: "Bin AA03" }).waitFor();
    await p.reload();
    await p.click('[data-act="add"]');
    await p.fill("#term", "P0");
    await p.locator("#results button").first().click();
    await p.fill("#foundQty", "3");
    await p.click("#addFound");
    await p.reload();
    assert.equal(await q.first().inputValue(), "3");
    assert.match(await p.locator(".move-info").innerText(), /1\/AA01/);
    await p.click('[data-act="add"]');
    await p.fill("#term", "X");
    await p.locator("#results button").first().click();
    assert.equal(await p.locator("#addFound").count(), 0);
    await p.selectOption("#sourceLine", { index: 1 });
    assert.match(await p.locator("dialog").innerText(), /1\/AA02/);
    await p.fill("#foundQty", "2");
    await p.click("#addFound");
    await arrow("left").tap();
    await p.getByRole("heading", { name: "Bin AA02" }).waitFor();
    assert.equal(await q.count(), 0);
    await p.click('[data-act="warehouse"]');
    await p.click('[data-act="visit:C"]');
    await p.click('[data-act="bin:1/CD24"]');
    await swipe(-85, 0, "CE01");
    await swipe(85, 0, "CD24");
    await arrow("right").tap();
    await p.getByRole("heading", { name: "Bin CE01", exact: true }).waitFor();
    await arrow("left").tap();
    await p.getByRole("heading", { name: "Bin CD24", exact: true }).waitFor();
    const scan = p.getByRole("button", { name: "Scan barcode" });
    const add = p.getByRole("button", { name: "Add product", exact: true });
    assert.equal(await p.locator(".bin-tools [data-act=add]").count(), 0);
    assert.equal(
      await p
        .locator(
          ".count-panel section > article + .add-product-card:last-child",
        )
        .count(),
      1,
    );
    await scan.tap();
    await p.fill("#code", "AA03");
    await p.click('[data-act="find"]');
    await p.getByRole("heading", { name: "Bin AA03" }).waitFor();
    if (process.env.CARD_SCREENSHOT)
      await p.screenshot({ path: process.env.CARD_SCREENSHOT });
    await add.tap();
    await p.locator("#term").waitFor();
    await p.keyboard.press("Escape");
    await q.first().fill("1");
    await p.click('[data-act="complete"]');
    await p.locator('[data-act="reopen"]').waitFor();
    assert.equal(await add.count(), 0);
    assert(await scan.isVisible());
    p.once("dialog", (dialog) => dialog.accept());
    await p.click('[data-act="reopen"]');
    assert(await add.isVisible());
    console.log("Counting gestures, centring and notes passed.");
  } finally {
    await browser.close();
  }
})();
