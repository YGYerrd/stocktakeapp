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
      ...Array.from({ length: 8 }, (_, i) => [
        "P" + i,
        "1/AA01",
        "12",
        "Bearing " + i,
      ]),
      ...["AA02", "AB02", "AB01"].map((code) => [
        "X",
        "1/" + code,
        "1",
        "Part",
      ]),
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
    await p.goto("http://127.0.0.1:4312");
    await p.click(".rack-card");
    await p.click('[data-act="bin:1/AA01"]');
    await p.fill("#name", "Tester");
    await p.click("#apply");
    const q = p.locator(".qty");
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
    console.log("Counting gestures, centring and notes passed.");
  } finally {
    await browser.close();
  }
})();
