const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: [],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (err) => {
      console.log(err);
      errors.push(err);
    });
    p.on("dialog", (d) => d.accept());
    await p.goto(process.env.TEST_URL || "http://127.0.0.1:4312");
    const click = (id) =>
      p
        .locator('[data-act="' + id + '"]')
        .first()
        .click();
    const text = (sel) => p.locator(sel).innerText();
    const file = async (act, path) => {
      await click(act);
      await p.locator("#file").setInputFiles(path);
      await p.waitForFunction(
        () =>
          document.querySelector("dialog h2")?.textContent !== "Reading file…",
      );
      console.log(await text("dialog"));
    };
    await click("settings");
    await file("import", process.argv[2]);
    assert.match(await text("dialog"), /11,248 products · 3,469 bins/);
    await click("apply");
    const choose = async (name) => {
      await click("areas");
      await p.locator('dialog [data-act="area:' + name + '"]').click();
    };
    const plan = [
      ["Belts", 252, 67],
      ["B-Belts", 251, 61],
      ["V-Belts", 468, 44],
      ["SKF", 2577, 1098],
      ["Pulleys and Chains", 461, 124],
      ["Bulk", 71, 24],
      ["Housings", 235, 111],
      ["Couplings", 118, 36],
      ["Gearbox Components", 71, 34],
      ["Miscellaneous", 6, 4],
      ["All", 4510, 1600],
    ];
    for (const [name, lines, locations] of plan) {
      await choose(name);
      const totals = await text(".area-info");
      assert.ok(
        totals.startsWith(
          lines.toLocaleString("en-AU") +
            " lines · " +
            locations.toLocaleString("en-AU") +
            " locations",
        ),
        totals,
      );
    }
    await choose("SKF");
    assert.match(await text(".choose-area"), /Priority 4 of 10/i);
    await click("visit:G");
    await p.waitForSelector("#shelves");
    assert.equal(await p.locator(".bin-tile").count(), 97);
    assert.equal(await p.locator('[data-act^="bin:1/GA"]').count(), 7);
    assert.equal(
      await p.locator(".level .slot").nth(5).getAttribute("class"),
      "slot gap",
    );
    await click("warehouse");
    await choose("Housings");
    await click("rack:R");
    await click("bin:1/RD04");
    await p.fill("#name", "Alex");
    await p.click("#apply");
    assert.equal(await p.locator(".outside").count(), 2);
    await p.locator(".qty").first().fill("17");
    await click("warehouse");
    await choose("Couplings");
    await click("rack:R");
    await click("bin:1/RD04");
    assert.equal(await p.locator(".outside").count(), 1);
    assert.equal(await p.locator(".qty").first().inputValue(), "17");
    await click("warehouse");
    await choose("SKF");
    await click("products");
    await p
      .locator("summary")
      .filter({ hasText: "ROLLING & SPLIT BEARINGS" })
      .click();
    await p
      .locator(".leaf")
      .filter({ hasText: "DEEP GROOVE BALL BEARINGS" })
      .click();
    assert.match(await text(".area-info"), /^389 lines/);
    await click("resetFilter");
    await click("rack:X");
    await p.waitForSelector("#shelves");
    await click("warehouse");
    await click("rack:A");
    await p.waitForSelector("#shelves");
    assert.equal(await p.locator(".bin-tile").count(), 153);
    assert.deepEqual(await p.locator(".level>span").allTextContents(), [
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
      "G",
    ]);
    assert.deepEqual(
      (await p.locator(".rail b").allTextContents()).slice(0, 3),
      ["01", "02", "03"],
    );
    // Sample the three coordinates in one animation frame.
    const [aa, right, down] = await p.evaluate(() =>
      ["AA01", "AA02", "AB01"].map((code) => {
        const { x, y } = document
          .querySelector('[data-act="bin:1/' + code + '"]')
          .getBoundingClientRect();
        return { x, y };
      }),
    );
    assert(
      aa.x < right.x && aa.y === right.y && aa.x === down.x && aa.y < down.y,
    );
    await click("pan:1");
    await p.waitForFunction(
      () => document.querySelector("#shelves").scrollLeft > 80,
    );
    await click("pan:-1");
    await click("operator");
    await p.fill("#name", "Tester");
    await p.click("#apply");
    await click("bin:1/AA01");
    const q = p.locator(".qty");
    await q.first().fill("12");
    await click("returnRack");
    await click("bin:1/AA01");
    await q.first().press("Enter");
    assert(await q.nth(1).evaluate((el) => el === document.activeElement));
    await click("complete");
    assert.equal(await q.first().getAttribute("readonly"), null);
    await p.reload();
    assert.equal(await q.first().inputValue(), "12");
    await q.nth(1).fill("0");
    assert.equal(await q.nth(1).inputValue(), "0");
    await click("undo");
    assert.equal(await q.nth(1).inputValue(), "");
    await click("add");
    await p.fill("#term", "6205");
    console.log(await p.locator("#results button").first().innerText());
    await p.locator("#results button").first().click();
    await p.fill("#foundQty", "4");
    await p.click("#addFound");
    assert.equal(await q.count(), 5);
    await q.last().fill("4");
    await p.locator('[data-act^="note:"]').last().click();
    await p.locator("[data-note]").last().fill("Cracked");
    await click("empty");
    await click("undo");
    assert.equal(await q.first().inputValue(), "12");
    await click("empty");
    await click("reopen");
    await q.first().fill("7");
    await click("complete");
    assert.equal(await q.first().getAttribute("readonly"), "");
    await click("settings");
    await file("assign", {
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Product,StockBin\n607-2RSH,1/AA01\nP,1/AA99"),
    });
    await click("apply");
    await click("settings");
    let backup;
    for (const kind of ["counts", "audit", "exceptions", "backup"]) {
      const event = p.waitForEvent("download");
      await click(kind);
      const path = await (await event).path(),
        data = fs.readFileSync(path, "utf8");
      console.log(kind, data.length);
      if (kind === "counts") assert.match(data, /607-2RSH,1\/AA01,7/);
      if (kind === "audit")
        assert.match(data, /Tester,.*1\/AA01,607-2RSH,,7,Complete/);
      if (kind === "exceptions") assert.match(data, /Unexpected.*Cracked/);
      if (kind === "backup")
        backup = {
          name: "backup.json",
          mimeType: "application/json",
          buffer: Buffer.from(data),
        };
    }
    await click("reset");
    await file("restore", backup);
    await click("apply");
    assert.equal(await q.first().inputValue(), "7");
    assert.equal(await q.count(), 5);
    await p.locator(".dock .primary").click();
    assert.equal(await text("h1"), "AA02");
    assert.equal(await p.locator("h1").getAttribute("aria-label"), "Bin AA02");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
