const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Papa = require("papaparse");
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const stock = [
      ["Product", "StockBin", "Expected", "Description", "Batch"],
      ["6205", "1/AA01", "9", "Deep groove ball bearing", "B1"],
      ["Other", "1/AA01", "3", "Part", ""],
      ["Ref", "1/MAIN", "7", "Part", ""],
    ];
    await p.route("**/stock.js", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: "window.stock=" + JSON.stringify(stock),
      }),
    );
    await p.goto("http://127.0.0.1:4312");
    const click = (act) =>
      p
        .locator('[data-act="' + act + '"]')
        .first()
        .click();
    const shot = async (name) => {
      if (process.env.PREVIEW)
        await p.screenshot({ path: process.env.PREVIEW + name + ".png" });
    };
    await click("areas");
    await p.click('dialog [data-act="area:SKF Area"]');
    await click("visit:A");
    await click("bin:1/AA01");
    await p.fill("#name", "Sam");
    await p.click("#apply");
    await p.fill("#q0", "6");
    await click("note:0");
    assert.equal(await p.locator("[data-reason]").count(), 0);
    assert.equal(await p.inputValue('[data-note="0"]'), "");
    await p.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    );
    await shot("Change-bin");
    await click("move:0");
    await p.fill("#toBin", "NOT-A-BIN");
    assert(await p.isDisabled("#moveStock"));
    await p.fill("#toBin", "cd");
    await shot("Bin-search");
    await p.fill("#toBin", "cd24");
    await shot("Confirm-move");
    await p.click("#moveStock");
    await p.getByRole("heading", { name: "Bin CD24" }).waitFor();
    await p.reload();
    await p.locator("#q0").waitFor();
    assert.equal(await p.inputValue("#q0"), "6");
    assert.equal(await p.locator("h1").innerText(), "CD24");
    await click("note:0");
    assert.equal(await p.inputValue('[data-note="0"]'), "");
    await p.fill('[data-note="0"]', "Relocated");
    await click("move:0");
    await p.fill("#toBin", "1/MAIN");
    await p.click("#moveStock");
    await p.getByRole("heading", { name: "Bin MAIN" }).waitFor();
    assert.equal(await p.locator(".qty").count(), 1);
    await p.fill("#q0", "5");
    await click("complete");
    await click("warehouse");
    assert.equal(await p.locator('[data-act="visit:MAIN"]').count(), 0);
    await click("visit:A");
    await click("bin:1/AA01");
    assert.equal(await p.locator(".qty").count(), 1);
    await p.fill("#q1", "2");
    await click("complete");
    await click("settings");
    await click("moves");
    await shot("Transfers");
    await click("close");
    const files = [];
    p.on("download", (d) => files.push(d));
    await click("counts");
    await p.locator('[data-act^="resave:"]').waitFor();
    async function file(n) {
      for (let i = 0; !files[n] && i < 50; i++) await p.waitForTimeout(100);
      assert(files[n], "Missing download " + n);
      return fs.readFileSync(await files[n].path(), "utf8");
    }
    const counts = Papa.parse(await file(0), {
      header: true,
      skipEmptyLines: true,
    }).data;
    assert.deepEqual(
      counts.map((r) => [r.StockBin, r.QuantityCounted]),
      [
        ["1/AA01", "5"],
        ["1/AA01", "2"],
      ],
    );
    const csv = await file(1);
    const moves = Papa.parse(csv, { header: true, skipEmptyLines: true }).data;
    assert.equal(moves.length, 1);
    assert.deepEqual(Object.keys(counts[0]), [
      "Product",
      "StockBin",
      "QuantityCounted",
      "ProductBatch",
      "Reason",
    ]);
    assert.equal(counts[0].ProductBatch, "B1");
    assert.equal(counts[0].Reason, "");
    assert.deepEqual(Object.keys(moves[0]), [
      "Number",
      "Particulars",
      "Reason",
      "Product",
      "Quantity",
      "FromStockBin",
      "ToStockBin",
    ]);
    assert.deepEqual(Object.values(moves[0]), [
      "",
      "Stock Bin Transfer",
      "BT",
      "6205",
      "5",
      "1/AA01",
      "1/MAIN",
    ]);
    await p.locator('[data-act^="resave:"]').click();
    assert.equal(await file(2), csv);
    // Mimic Android accepting counts and cancelling the second save dialog.
    await p.evaluate(() => {
      window.saves = [];
      window.PDNative.isNative = true;
      window.PDNative.saveFile = async (file) => {
        window.saves.push(file);
        return { saved: window.saves.length !== 2 };
      };
    });
    await click("counts");
    await p.getByText("Transfer CSV retained").waitFor();
    await click("close");
    await p.locator('[data-act^="resave:"]').first().click();
    const saves = await p.evaluate(() => window.saves);
    assert.deepEqual(saves[1], saves[2]);
    assert.equal(saves[1].contents, csv);
    assert.equal(
      saves[1].name,
      saves[0].name.replace("HARMONIQ_counts", "transfers"),
    );
    await p.reload();
    await click("settings");
    await p.locator('[data-act^="resave:"]').first().click();
    assert.equal(await file(3), csv);
    assert.deepEqual(errors, []);
    console.log(
      "Move, reload, off-map isolation and paired count/transfer CSVs passed.",
    );
  } finally {
    await browser.close();
  }
})();
