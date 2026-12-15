const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { pathToFileURL } = require("node:url");
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pd-desktop-"));
  const main = path.join(tmp, "Stocktake.html");
  fs.copyFileSync("dist/Powerdrive_Warehouse_Offline.html", main);
  const errors = [];
  let ctx, p;
  async function open(profile, file) {
    ctx = await chromium.launchPersistentContext(path.join(tmp, profile), {
      executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
      offline: true,
      viewport: { width: 1366, height: 850 },
      acceptDownloads: true,
    });
    p = ctx.pages()[0];
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.error(m.text());
    });
    p.on("dialog", (d) => d.accept());
    p.on("request", (r) => {
      if (!r.url().startsWith("file:") && !r.url().startsWith("data:"))
        errors.push(r.url());
    });
    await p.goto(pathToFileURL(file).href);
    await p.waitForSelector('[data-act="portable"]');
  }
  const click = (act) =>
    p
      .locator('[data-act="' + act + '"]')
      .first()
      .click();
  async function save(act) {
    const event = p.waitForEvent("download");
    await click(act);
    const d = await event;
    const dest = path.join(tmp, d.suggestedFilename());
    await d.saveAs(dest);
    return dest;
  }
  try {
    await open("original", main);
    if (process.env.DESKTOP_SCREENSHOT)
      await p.screenshot({ path: process.env.DESKTOP_SCREENSHOT });
    const other = await ctx.newPage();
    await other.goto(pathToFileURL(main).href);
    await other.getByText(/already open/).waitFor({ timeout: 5000 });
    await other.close();
    await click("settings");
    if (process.argv[2]) {
      await click("import");
      await p.locator("#file").setInputFiles(process.argv[2]);
      await p.getByText(/11,234 products/).waitFor({ timeout: 30000 });
      await click("apply");
    }
    await click("settings");
    await click("import");
    await p.locator("#file").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Product,StockBin,Expected\n6205,1/AA01,9\n6206,1/AA01,1",
      ),
    });
    await click("apply");
    await click("areas");
    await p.click('dialog [data-act="area:SKF Area"]');
    await click("visit:A");
    await click("bin:1/AA01");
    await p.fill("#name", "Tester");
    await p.click("#apply");
    await p.fill("#q0", "7");
    await p.fill("#q1", "0");
    await click("note:0");
    const note = "Checked </script><script>window.injected=1</script> $&";
    await p.fill('[data-note="0"]', note);
    await p.getByText("Saved offline", { exact: true }).waitFor();
    await ctx.close();
    const renamed = path.join(tmp, "Renamed.html");
    fs.renameSync(main, renamed);
    await open("original", renamed);
    assert.equal(await p.inputValue("#q0"), "7");
    assert.equal(await p.inputValue("#q1"), "0");
    await click("note:0");
    await click("move:0");
    await p.fill("#toBin", "cd24");
    await p.click("#moveStock");
    await click("complete");
    const copy = await save("portable");
    await ctx.close();
    await open("another", copy);
    assert.equal(await p.inputValue("#q0"), "7");
    assert.equal(await p.locator("h1").innerText(), "CD24");
    assert.equal(await p.evaluate(() => window.injected), undefined);
    await click("settings");
    const counts = await save("counts");
    assert.match(fs.readFileSync(counts, "utf8"), /6205,1\/AA01,7/);
    const event = p.waitForEvent("download");
    await p.locator('dialog [data-act^="resave:"]').click();
    assert.match(
      fs.readFileSync(await (await event).path(), "utf8"),
      /,Stock Bin Transfer,BT,6205,7,1\/AA01,1\/CD24/,
    );
    for (const type of ["audit", "exceptions"])
      assert(fs.readFileSync(await save(type), "utf8").includes("6205"));
    const backup = JSON.parse(fs.readFileSync(await save("backup"), "utf8"));
    assert.equal(backup.rows[0].note, note);
    assert.equal(backup.rows[1].qty, "0");
    const copy2 = await save("portable");
    await ctx.close();
    await open("third", copy2);
    assert.equal(await p.inputValue("#q0"), "7");
    assert.deepEqual(errors, []);
    console.log(
      "Offline launch, tab lock, restart, rename, portable copies, imports, CSVs and backup passed",
    );
  } finally {
    await ctx?.close();
  }
})();
