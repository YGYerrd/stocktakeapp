const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e);
    });
    const click = (act) =>
      p
        .locator('[data-act="' + act + '"]')
        .first()
        .click();
    const search = (text) => p.fill("#productSearch", text);
    await p.goto("http://127.0.0.1:4312");
    await click("directory");
    const results = p.locator(".product-result");
    assert.equal(await results.count(), 40);
    assert.match(
      await p.locator(".page-count").innerText(),
      /63,\d{3}|62,\d{3}/,
    );
    const first = await results.first().innerText();
    await click("productPage:1");
    assert.notEqual(await results.first().innerText(), first);
    await search("608-2z");
    assert.equal(await results.first().locator("strong").innerText(), "608-2Z");
    await results.first().locator(".destination").first().click();
    await p.fill("#name", "Tester");
    await p.click("#apply");
    assert.equal(await p.locator("h1").innerText(), "AA01");
    assert.equal(await p.locator("h1").getAttribute("aria-label"), "Bin AA01");
    assert.equal(
      await p.locator(":focus").getAttribute("aria-label"),
      "Quantity for 608-2Z",
    );
    await p.locator(":focus").fill("0");
    await click("directory");
    assert.equal(await p.inputValue("#productSearch"), "608-2z");
    assert.match(await results.first().innerText(), /Counted 0/);
    await click("directoryFilter:open");
    assert(
      !(await results.locator("strong").allTextContents()).includes("608-2Z"),
    );
    await search("deep groove 620");
    await click("directoryFilter:assigned");
    assert((await results.count()) > 0);
    if (process.argv[2])
      await p.screenshot({ path: process.argv[2] + "/products.png" });
    await click("directoryFilter:all");
    await search("203KRR2_JP");
    assert.equal(await results.locator(".destination").count(), 0);
    assert.match(await results.first().innerText(), /15 recorded in backroom/);
    await results.first().locator("button").click();
    await p.fill("#foundBin", "MAIN");
    await p.click("#chooseBin");
    assert.equal(await p.locator("#foundBin").count(), 1);
    await p.fill("#foundBin", "AA01");
    await p.click("#chooseBin");
    assert.match(
      await p.locator("dialog").innerText(),
      /Move the entire line from 1\/MAIN to 1\/AA01/,
    );
    await p.fill("#foundQty", "3");
    await p.click("#addFound");
    assert.equal(await p.locator(".qty").last().inputValue(), "3");
    await click("directory");
    assert.match(await results.first().innerText(), /Counted 3/);
    await search("32315_TIM");
    assert.deepEqual(
      await results.first().locator(".destination b").allTextContents(),
      ["CD18", "CD19"],
    );
    await results.first().locator(".destination").nth(1).click();
    assert.equal(await p.locator("h1").innerText(), "CD19");
    assert.equal(await p.locator("h1").getAttribute("aria-label"), "Bin CD19");
    assert.equal(
      await p.locator(":focus").getAttribute("aria-label"),
      "Quantity for 32315_TIM",
    );
    await p.evaluate(() => window.stockBack());
    assert.equal(await p.inputValue("#productSearch"), "32315_TIM");
    await search("zzzzzzzzzzzzz");
    assert.match(
      await p.locator("#productList").innerText(),
      /No matching products/,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Products search, paging, direct focus, zero, location restrictions and adding a find passed",
    );
  } finally {
    await browser.close();
  }
})();
