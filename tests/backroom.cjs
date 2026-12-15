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
    assert.match(await body(), /Move the entire line from 1\/MAIN to 1\/AA01/);
    await p.fill("#foundQty", "4");
    await p.click("#addFound");
    await p.reload();
    await p.waitForSelector(".move-info");
    assert.equal(await p.locator(".move-info").count(), 1);
    assert.equal(
      await p.locator("article:has(.move-info) .qty").inputValue(),
      "4",
    );
    await act("complete");
    await act("settings");
    const transferEvent = p.waitForEvent("download", (d) =>
      d.suggestedFilename().includes("transfer"),
    );
    const countEvent = p.waitForEvent("download", (d) =>
      d.suggestedFilename().includes("counts"),
    );
    await act("counts");
    const download = async (event) => {
      return Papa.parse(fs.readFileSync(await (await event).path(), "utf8"), {
        header: true,
        skipEmptyLines: true,
      }).data.filter((r) => r.Product === "203KRR2_JP");
    };
    const counts = await download(countEvent);
    assert.deepEqual(
      counts.map((r) => [r.StockBin, r.QuantityCounted]),
      [["1/MAIN", "4"]],
    );
    const transfers = await download(transferEvent);
    assert.deepEqual(
      transfers.map((r) => [r.FromStockBin, r.ToStockBin, r.Quantity]),
      [["1/MAIN", "1/AA01", "4"]],
    );
    assert.deepEqual(errors, []);
    console.log("Backroom move, reload and paired exports passed.");
  } finally {
    await browser.close();
  }
})();
