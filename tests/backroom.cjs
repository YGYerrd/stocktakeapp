const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Papa = require("papaparse");
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e);
    });
    p.on("dialog", (d) => d.accept());
    await p.goto("http://127.0.0.1:4312");
    const act = (id) =>
      p
        .locator('[data-act="' + id + '"]')
        .first()
        .click();
    const body = () => p.locator("dialog").innerText();
    await act("settings");
    await act("locations");
    await p.fill("#onlyBins", "AA01, AA02");
    await p.click("#saveScope");
    await act("warehouse");
    assert.deepEqual(await p.locator(".rack-card").allTextContents(), ["A"]);
    assert.doesNotMatch(
      await p.locator("main").innerText(),
      /total bins complete/,
    );
    assert.equal(await p.locator("progress").count(), 0);
    await act("visit:A");
    await p.locator(".bin-tile").first().waitFor();
    assert.equal(await p.locator("progress").count(), 0);
    assert.equal(await p.locator(".bin-tile").count(), 2);
    await act("bin:1/AA01");
    await p.fill("#name", "Tester");
    await p.click("#apply");
    const qty = p.locator(".qty");
    for (let i = 0; i < (await qty.count()); i++) await qty.nth(i).fill("1");
    await act("add");
    await p.fill("#term", "203KRR2_JP");
    await p.locator("#results button").first().click();
    assert.match(await body(), /15 recorded in the backroom/);
    await p.fill("#foundQty", "4");
    await p.locator("#foundQty").blur();
    if (process.argv[2])
      await p.screenshot({ path: process.argv[2] + "/add.png" });
    await p.click("#addFound");
    assert.equal(await qty.last().inputValue(), "4");
    await act("complete");
    await p.reload();
    await act("settings");
    let downloads = 0;
    p.on("download", () => downloads++);
    await act("counts");
    assert.match(await body(), /Export paused/);
    await act("review:0");
    assert.equal(await p.locator(".remaining").inputValue(), "");
    assert(await p.locator("#verifyStock").isDisabled());
    await p.fill(".remaining", "11");
    assert.match(await body(), /Combined count · 15/);
    await p.locator(".remaining").blur();
    if (process.argv[2])
      await p.screenshot({ path: process.argv[2] + "/review.png" });
    assert.equal(downloads, 0);
    await p.click("#verifyStock");
    assert.match(await body(), /Verified/);
    await act("close");
    await p.reload();
    await act("settings");
    const evt = p.waitForEvent("download");
    await act("counts");
    const data = Papa.parse(fs.readFileSync(await (await evt).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
    assert.deepEqual(
      data
        .filter((r) => r.Product === "203KRR2_JP")
        .map((r) => [r.StockBin, r.QuantityCounted])
        .sort(),
      [
        ["1/AA01", "4"],
        ["1/MAIN", "11"],
      ],
    );
    assert.equal(data.filter((r) => r.StockBin === "1/MAIN").length, 1);
    await act("count");
    await act("reopen");
    await qty.last().fill("5");
    await act("complete");
    await act("settings");
    await act("counts");
    assert.match(await body(), /Export paused/);
    assert.equal(downloads, 1);
    assert.deepEqual(errors, []);
    console.log(
      "Backroom verification, reload, CSV totals and correction checks passed.",
    );
  } finally {
    await browser.close();
  }
})();
