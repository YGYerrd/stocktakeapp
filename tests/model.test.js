import test from "node:test";
import assert from "node:assert/strict";
import {
  areaOf,
  plan,
  stockReviews,
  countingScope,
  shelfLayout,
  shelfPositions,
  adjacentBin,
  assignments,
  fresh,
  merge,
  moveLine,
  preview,
  parseCSV,
  report,
  restore,
  valid,
} from "../model.js";

const header = [
  "Product",
  "Stock Bin",
  "Description",
  "Batch",
  "Expected",
  "Area",
];
const row = ["6205", "1/AA01", "Deep groove bearing", "B1", 0];
const load = () => ({ ...fresh(), rows: preview([header, row]).rows });

test("HARMONiQ preview preserves codes and ignores unset actuals", () => {
  const { rows, errors } = preview(
    parseCSV(
      'Product,Stock Bin,Actual 1,Description\r\n001,1/AA01,0,"SKF, roller"',
    ),
  );
  assert.equal(errors.length, 0);
  assert.equal(rows[0].product, "001");
  assert.equal(rows[0].description, "SKF, roller");
  assert.equal(rows[0].qty, "");
  assert(!valid(""));
  assert(valid("0"));
  assert(!valid("-1"));
});
test("invalid rows, unknown areas and duplicate products are caught before merge", () => {
  const p = preview([
    header,
    row,
    row,
    ["", "A"],
    ["1", "A", "", "", "none"],
    [...row.slice(0, 3), "B2", 0, "SKF Area"],
    ["3", "1/AA01", "", "", 0, "Invalid"],
  ]);
  assert.equal(p.errors.length, 4);
  assert.equal(p.rows.length, 2);
});
test("the seven priorities assign each shelf in the warehouse plan", () => {
  const expected = [
    [1, "Wedge Belts", ["HR01F05", "WB01"]],
    [2, "B-Belts", ["YA01"]],
    [3, "V-Belts", ["U01"]],
    [4, "SKF Area", [..."ABCDEFGHIXLZ"].map((r) => r + "A01")],
    [5, "Pulleys", ["JA01", "KA01"]],
    [6, "Bulk", ["BLKA01"]],
    [7, "Housings, Couplings", [..."MQSNPRT"].map((r) => r + "A01")],
  ];
  assert.deepEqual(
    plan.map((p) => [p.priority, p.name]),
    expected.map(([priority, name]) => [priority, name]),
  );
  for (const [, name, bins] of expected)
    for (const code of bins) assert.equal(areaOf({ bin: "1/" + code }), name);
  for (const code of ["R01A01", "UPSTAIRS", "COUNTER"])
    assert.equal(areaOf({ bin: "1/" + code }), "Other");
  assert.equal(areaOf({ bin: "1/AA01", area: "V-Belts" }), "V-Belts");
});
test("mixed R bins use one area, count and export", () => {
  const s = fresh();
  s.rows = preview([header, ["P1", "1/RA02"], ["P2", "1/RA02"]]).rows;
  const { byArea, byBin } = assignments(s.rows, new Map());
  assert.deepEqual([...byBin.get("1/RA02")], ["Housings, Couplings"]);
  const { lines, bins } = byArea.get("Housings, Couplings");
  assert.equal(lines.length, 2);
  assert.equal(bins.size, 1);
  for (const line of lines) line.row.qty = "5";
  s.completed["1/RA02"] = { at: "now" };
  assert.deepEqual(
    report(s, "counts")
      .slice(1)
      .map((r) => r.slice(0, 3)),
    [
      ["P1", "1/RA02", "5"],
      ["P2", "1/RA02", "5"],
    ],
  );
});
test("assignment merge keeps existing counts and reopens only bins with new lines", () => {
  const state = load();
  state.rows[0].qty = "0";
  state.completed["1/AA01"] = { at: "now" };
  merge(state, preview([header, row, ["B", "1/AB02"]]).rows);
  assert.equal(state.rows.length, 2);
  assert.deepEqual(report(state, "counts")[1], [
    "6205",
    "1/AA01",
    "0",
    "B1",
    "",
  ]);
  merge(state, preview([header, ["X", "1/AA01"]]).rows);
  assert.equal(state.rows[0].qty, "0");
  assert.equal(report(state, "counts").length, 1);
  assert.match(report(state, "exceptions", new Map())[1][4], /Zero/);
});
test("backups refuse incomplete locked bins and keep in-progress decimal input", () => {
  const state = load();
  state.rows[0].qty = "3.";
  assert.equal(restore(state).rows[0].qty, "3.");
  state.completed["1/AA01"] = { at: "now" };
  assert.throws(() => restore(state));
});
test("legacy backup retains unexpected products and operator for audit", () => {
  const state = {
    ...load(),
    version: 1,
    operator: "Lee",
    exceptions: [{ product: "Y", bin: "1/AA01", qty: "2", by: "Lee" }],
  };
  const migrated = restore(state);
  assert.equal(migrated.rows[1].extra, true);
  assert.equal(migrated.audit[0].by, "Lee");
});

test("shelf coordinates preserve gaps, bay numbers and distinct codes at the same position", () => {
  const bins = [
    "1/AA01",
    "1/AA03",
    "1/AB01",
    "1/HR02D01-02",
    "1/YA13",
    "1/YA13-TOP",
    "1/U1",
    "1/U01",
    "1/MAIN",
  ];
  const layout = shelfLayout(bins);
  assert.deepEqual(layout.get("A").get("A").get(3), ["1/AA03"]);
  assert.equal(layout.get("A").get("A").has(2), false);
  assert.deepEqual(layout.get("A").get("B").get(1), ["1/AB01"]);
  assert.deepEqual(layout.get("HR02").get("D").get(1), ["1/HR02D01-02"]);
  assert.deepEqual(layout.get("Y").get("A").get(13), ["1/YA13", "1/YA13-TOP"]);
  assert.deepEqual(layout.get("U").get("U").get(1), ["1/U1", "1/U01"]);
  assert.deepEqual(layout.get("").get("").get(0), ["1/MAIN"]);
});

test("two finds share one verified backroom count, including a verified zero", () => {
  const state = fresh();
  state.rows = [
    { product: "P", bin: "1/MAIN", batch: "L", expected: "6", qty: "" },
    { product: "P", bin: "1/MAIN", batch: "B", expected: "19", qty: "" },
    { product: "P", bin: "1/AA01", batch: "L", qty: "2", extra: true },
    { product: "P", bin: "1/AB02", batch: "L", qty: "4", extra: true },
    { product: "Q", bin: "1/AA01", expected: "4", qty: "4" },
    { product: "R", bin: "1/AB02", expected: "3", qty: "3" },
  ];
  state.completed = { "1/AA01": { at: "1" }, "1/AB02": { at: "2" } };
  const { reference } = countingScope(state);
  assert.throws(() => report(state, "counts"), /Verify/);
  const [check] = stockReviews(state, reference);
  assert.equal(check.found.length, 2);
  assert.equal(check.hidden.length, 1);
  check.hidden[0].check = {
    stamp: check.stamp,
    by: "Lee",
    at: "now",
    qty: "0",
  };
  const copy = restore(JSON.parse(JSON.stringify(state)));
  const rows = report(copy, "counts")
    .slice(1)
    .filter((r) => r[0] === "P");
  assert.equal(rows.length, 3);
  assert.equal(
    rows.reduce((a, r) => a + Number(r[2]), 0),
    6,
  );
  assert.deepEqual(
    rows.filter((r) => r[1] === "1/MAIN"),
    [["P", "1/MAIN", "0", "L", ""]],
  );
  copy.rows[2].qty = "1";
  assert.throws(() => report(copy, "counts"), /Verify/);
});
test("source bins in the counting area must be completed before exporting a find", () => {
  const s = fresh();
  s.rows = [
    { product: "P", bin: "AA01", qty: "1", extra: true },
    { product: "Q", bin: "AA01", qty: "0" },
    { product: "P", bin: "AA02", qty: "9", expected: "10" },
  ];
  s.completed.AA01 = { at: "now" };
  assert.throws(() => report(s, "counts"), /Verify/);
  s.completed.AA02 = { at: "now" };
  assert.equal(report(s, "counts").length, 4);
});

test("swipes follow the selected shelf across rows without crossing bays", () => {
  const bins = [
    "1/HR1A02",
    "1/HR1B01",
    "1/HR1B02",
    "1/HR1B05",
    "1/HR1D02",
    "1/HR2B03",
  ];
  const move = (x, y) => adjacentBin(bins, bins[2], x, y);
  assert.equal(move(-1, 0), bins[1]);
  assert.equal(move(1, 0), bins[3]);
  assert.equal(move(0, -1), bins[0]);
  assert.equal(move(0, 1), bins[4]);
  assert.equal(adjacentBin(bins, bins[3], 1, 0), bins[4]);
  assert.equal(adjacentBin(["MAIN", "OTHER"], "MAIN", 1, 0), undefined);
});

test("off-map locations remain reference stock even with legacy overrides", () => {
  const bins = [
    "AA01",
    "0",
    "1",
    "27B2B",
    "MAIN",
    "MEZ01A01",
    "UPSTAIRS",
    "R27E01",
    "COUNTER",
  ];
  const rows = bins.map((b) => ({
    product: "P",
    bin: "1/" + b,
    area: "SKF Area",
  }));
  for (const onlyBins of [[], rows.map((r) => r.bin)]) {
    const state = fresh();
    state.countAreas.push("Other");
    const result = countingScope({ ...state, rows, onlyBins });
    assert.deepEqual(result.active, rows.slice(0, 1));
    assert.deepEqual([...result.reference], rows.slice(1));
  }
});

test("horizontal swipes follow shelf order in either direction", () => {
  const bins = ["CE04", "CD24", "CE01", "CD23", "DA01"];
  assert.equal(adjacentBin(bins, "CD24", 1, 0), "CE01");
  assert.equal(adjacentBin(bins, "CE01", -1, 0), "CD24");
  assert.equal(adjacentBin(bins, "CE04", 1, 0), undefined);
  assert.equal(adjacentBin(bins, "CD23", -1, 0), undefined);
});

const master = new Set(["1/AA01", "1/CD24", "1/MAIN", "1/CE01"]);
test("a counted lot moves in full while both source counts stay distinct", () => {
  const s = load();
  const a = s.rows[0];
  a.qty = "5.75";
  a.note = "New shelf";
  const b = { ...a, bin: "1/CD24", qty: "3" };
  s.rows.push(b);
  s.completed[b.bin] = { at: "earlier" };
  moveLine(s, a, "cd24", master, "first");
  assert.equal(s.completed[b.bin], undefined);
  assert.equal(a.bin, b.bin);
  assert.equal(report(s, "counts").length, 1);
  assert.equal(report(s, "transfers").length, 1);
  merge(s, preview([header, row]).rows);
  assert.equal(s.rows.length, 2);
  s.completed[b.bin] = { at: "now" };
  const copy = restore(JSON.parse(JSON.stringify(s)), master);
  assert.deepEqual(
    report(copy, "counts")
      .slice(1)
      .map((r) => r.slice(0, 4)),
    [
      ["6205", "1/AA01", "5.75", "B1"],
      ["6205", "1/CD24", "3", "B1"],
    ],
  );
  assert.deepEqual(report(copy, "transfers")[1], [
    "",
    "Stock Bin Transfer",
    "BT",
    "6205",
    "5.75",
    "1/AA01",
    "1/CD24",
  ]);
  assert.throws(() => moveLine(s, a, "CE01", master, "x"), /Reopen/);
});
test("hidden balances remain untouched on restore and a return cancels transfer", () => {
  const s = load();
  const a = s.rows[0];
  a.qty = "6";
  const hidden = { ...a, bin: "1/MAIN", qty: "", expected: "10" };
  s.rows.push(hidden);
  moveLine(s, a, "CD24", master, "first");
  moveLine(s, a, "MAIN", master, "second");
  assert.equal(s.audit.length, 2);
  s.completed[a.bin] = { at: "now" };
  const copy = restore(JSON.parse(JSON.stringify(s)), master);
  assert.deepEqual(report(copy, "counts")[1].slice(0, 3), [
    "6205",
    "1/AA01",
    "6",
  ]);
  assert.equal(report(copy, "counts").length, 2);
  assert.deepEqual(report(copy, "transfers")[1], [
    "",
    "Stock Bin Transfer",
    "BT",
    "6205",
    "6",
    "1/AA01",
    "1/MAIN",
  ]);
  assert(countingScope(s).reference.has(hidden));
  delete s.completed[a.bin];
  a.qty = "0";
  s.completed[a.bin] = { at: "later" };
  assert.equal(report(s, "transfers").length, 1);
  delete s.completed[a.bin];
  moveLine(s, a, "1/AA01", master, "return");
  assert.equal(a.originalBin, undefined);
  assert.equal(a.bin, "1/AA01");
  assert.equal(report(s, "transfers").length, 1);
});
test("invalid moves leave the count and audit unchanged", () => {
  const s = load(),
    a = s.rows[0];
  for (const qty of ["", "0", "1."]) {
    a.qty = qty;
    assert.throws(() => moveLine(s, a, "cd24", master, "now"), /quantity/);
  }
  a.qty = "7";
  for (const bin of ["XX00", "aa01", "1/AA01"])
    assert.throws(() => moveLine(s, a, bin, master, "now"), /different/);
  assert.equal(a.bin, "1/AA01");
  assert.equal(s.audit.length, 0);
});

test("old selections, backups and area overrides resolve to one SKF area", () => {
  const legacy = ["C-Belts", "SKF, Grease, Taperlocks"];
  const rows = preview([
    header,
    ["P", "1/GA01", "", "", 1, legacy[0]],
    ["Q", "1/AA01", "", "", 1, legacy[1]],
  ]).rows;
  assert.deepEqual(
    rows.map((r) => r.area),
    ["SKF Area", "SKF Area"],
  );
  rows[0].area = "C-Belts";
  rows[0].qty = "12";
  const state = { ...fresh(), rows, countAreas: legacy };
  assert.equal(
    countingScope({ ...state, countAreas: ["C-Belts"] }).active.length,
    2,
  );
  assert.equal(areaOf(rows[0]), "SKF Area");
  assert.deepEqual(restore(state).countAreas, ["SKF Area"]);
  assert.equal(state.rows[0].qty, "12");
  assert.deepEqual(countingScope({ ...state, onlyBins: ["1/GA01"] }).active, [
    rows[0],
  ]);
});

test("navigation fills shelf gaps without adding stock or crossing bays", () => {
  const positions = [
    ...shelfPositions([
      "1/AA01",
      "1/AA03",
      "1/AB03",
      "1/U03",
      "1/HR01B03",
      "1/HR02B01",
      "1/MAIN",
    ]),
  ];
  assert.equal(adjacentBin(positions, "1/AA01", 1, 0), "1/AA02");
  assert.equal(adjacentBin(positions, "1/AA02", 0, 1), "1/AB02");
  assert.ok(positions.includes("1/U02"));
  assert.ok(positions.includes("1/HR01B02"));
  assert.ok(!positions.includes("1/HR02B02"));
  assert.ok(!positions.includes("1/MAIN"));
  const state = load();
  state.activeBin = "1/AA02";
  assert.equal(restore(state).rows.length, 1);
});

test("a destination count moves the chosen source lot into an unlisted shelf bin", () => {
  const s = load();
  const source = s.rows[0];
  source.bin = "1/MAIN";
  source.note = "Checked";
  const other = { ...source, batch: "B2", qty: "8" };
  s.rows.push(other);
  const targets = new Set([...master, "1/GA06"]);
  assert.throws(
    () => moveLine(s, source, "GA06", targets, "time", "0"),
    /quantity/,
  );
  assert.equal(source.qty, "");
  moveLine(s, source, "GA06", targets, "time", "3");
  assert.equal(s.rows.length, 2);
  assert.equal(other.bin, "1/MAIN");
  assert.equal(source.note, "Checked");
  assert.equal(s.audit[0].qty, "3");
  s.completed["1/GA06"] = { at: "now" };
  const copy = restore(JSON.parse(JSON.stringify(s)), master);
  assert.deepEqual(
    report(copy, "counts")
      .slice(1)
      .map((r) => r.slice(0, 4)),
    [["6205", "1/MAIN", "3", "B1"]],
  );
  assert.deepEqual(report(copy, "transfers")[1], [
    "",
    "Stock Bin Transfer",
    "BT",
    "6205",
    "3",
    "1/MAIN",
    "1/GA06",
  ]);
});

test("count export keeps optional batch and reason separate from transfer defaults", () => {
  const s = load();
  const line = s.rows[0];
  line.qty = "3";
  line.reason = "Recount";
  moveLine(s, line, "CD24", master, "now");
  s.completed[line.bin] = { at: "now" };
  assert.deepEqual(report(s, "counts"), [
    ["Product", "StockBin", "QuantityCounted", "ProductBatch", "Reason"],
    ["6205", "1/AA01", "3", "B1", "Recount"],
  ]);
  assert.equal(report(s, "transfers")[1][2], "BT");
});
