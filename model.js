import Papa from "papaparse";

export const key = (v) =>
  String(v ?? "")
    .trim()
    .toUpperCase();
export const short = (bin) => key(bin).replace(/^1\//, "");
export const valid = (q) =>
  typeof q === "string" && /^\d+(?:\.\d+)?$/.test(q) && Number.isFinite(+q);

// A stocktake line keeps its import identity through every physical move.
export const sourceBin = (r) => r.originalBin || r.bin;
export const identity = (r) =>
  JSON.stringify([key(sourceBin(r)), key(r.product), key(r.batch)]);
export const fresh = () => ({
  version: 2,
  countAreas: [...areas],
  onlyBins: [],
  filename: "",
  operator: "",
  activeBin: "",
  rows: [],
  completed: {},
  history: [],
  audit: [],
});
export const done = (state, b) => !!state.completed[b];
export const rackOf = (b) =>
  short(b).match(/^(?:HR|BLK|MEZ|MAIN|UPSTAIRS|[A-Z]|\d+)/)?.[0] || "Other";
// Plan order is the warehouse walking priority. Group counts are staffing guidance.
export const plan = [
  ["Belts", "HR", "3"],
  ["B-Belts", "Y", "2"],
  ["V-Belts", "U", "1"],
  ["SKF", "A–I, X", "4–5"],
  ["Pulleys and Chains", "J, K, L", "1"],
  ["Bulk", "BLK", "2"],
  ["Housings", "M, P, Q, S, R", "2"],
  ["Couplings", "R, N", "1"],
  ["Gearbox Components", "Z", "1"],
  ["Miscellaneous", "T", "1"],
].map(([name, racks, groups], i) => ({ name, racks, groups, priority: i + 1 }));
export const areas = plan.map((x) => x.name);
function areaName(value) {
  const normalized = key(value);
  if (
    [
      "C-BELTS",
      "SKF, GREASE, TAPERLOCKS",
      "SKF, GREASE, TAPERLOCK",
      "GREASE",
      "TAPERLOCKS",
      "TAPERLOCK",
    ].includes(normalized)
  )
    return "SKF";
  return areas.find((a) => key(a) === normalized) || "";
}
// Keep explicit bin restrictions intact when upgrading saved area selections.
export function normalizeAreas(selected) {
  return [...new Set(selected.map((name) => areaName(name) || name))];
}
export function areaOf(row, family = []) {
  const explicit = !row.originalBin && areaName(row.area);
  if (explicit) return explicit;
  const code = short(row.bin);
  if (/^HR\d/.test(code)) return areas[0];
  if (/^Y[A-D]\d/.test(code)) return areas[1];
  if (/^U\d+$/.test(code)) return areas[2];
  if (/^[A-IX][A-Z]\d+$/.test(code)) return areas[3];
  if (/^[JKL][A-Z]\d/.test(code)) return areas[4];
  if (/^BLK/.test(code)) return areas[5];
  if (/^[MPQS][A-Z]\d/.test(code)) return areas[6];
  // R01... is a separate numbered aisle. RA...RE share two assignments.
  if (/^R[A-Z]\d/.test(code)) {
    const text = family.length ? family.join(" ") : row.description || "";
    return /\bCOUPLINGS?\b/i.test(text) ? areas[7] : areas[6];
  }
  if (/^N[A-Z]\d/.test(code)) return areas[7];
  if (/^Z[A-Z]\d/.test(code)) return areas[8];
  if (/^T[A-Z]\d/.test(code)) return areas[9];
  return "Other";
}

// Each planned line belongs to one area. Shared locations reference the same rows.
export function assignments(rows, families) {
  const byArea = new Map(
    [...areas, "Other", "All"].map((name) => [
      name,
      { bins: new Set(), lines: [] },
    ]),
  );
  const byBin = new Map();
  const planned = new Set(
    rows.filter((r) => !r.extra || r.originalBin).map((r) => key(r.bin)),
  );
  for (const row of rows) {
    // Keep the source accessible if its last planned line moved away.
    if (row.extra && !row.originalBin && planned.has(key(row.bin))) continue;
    const bin = key(row.bin);
    const family = families.get(key(row.product));
    const area = areaOf(row, family);
    const line = {
      row,
      bin,
      area,
      group: family?.[0] || "Unclassified",
      category: family?.[1] || "Unclassified",
    };
    for (const name of [area, "All"]) {
      const section = byArea.get(name);
      section.bins.add(bin);
      section.lines.push(line);
    }
    if (!byBin.has(bin)) byBin.set(bin, new Set());
    byBin.get(bin).add(area);
  }
  return { byArea, byBin };
}
export function group(rows) {
  const bins = new Map();
  for (const row of rows) {
    const b = key(row.bin);
    if (!bins.has(b)) bins.set(b, []);
    bins.get(b).push(row);
  }
  return bins;
}
export function parseCSV(text) {
  const parsed = Papa.parse(text, {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
  });
  if (parsed.errors.length) throw Error(parsed.errors[0].message);
  return parsed.data;
}
export function preview(grid) {
  const heads = (grid[0] || []).map((v) => key(v).replace(/[^A-Z0-9]/g, ""));
  const col = (...names) => heads.findIndex((h) => names.includes(h));
  const p = col("PRODUCT"),
    b = col("STOCKBIN"),
    d = col("DESCRIPTION"),
    batch = col("BATCH", "PRODUCTBATCH"),
    expected = col(
      "EXPECTED",
      "EXPECTEDQTY",
      "EXPECTEDQUANTITY",
      "QUANTITYEXPECTED",
      "EXPECTEDCOUNT",
    ),
    reason = col("REASON"),
    area = col("AREA", "STOCKTAKEAREA");
  if (p < 0 || b < 0) throw Error("Missing Product or Stock Bin column.");
  const rows = [],
    errors = [],
    seen = new Set();
  for (let i = 1; i < grid.length; i++) {
    const cell = (j) => String(grid[i][j] ?? "").trim();
    if (!grid[i].some((_, j) => cell(j))) continue;
    const row = {
      product: cell(p),
      bin: cell(b),
      batch: cell(batch),
      description: cell(d),
      expected: cell(expected),
      reason: cell(reason),
      area: areaName(cell(area)),
      qty: "",
    };
    const id = identity(row),
      bin = key(row.bin);
    let error = "";
    if (!row.product || !bin) error = "Missing product or bin";
    else if (seen.has(id)) error = "Duplicate product, batch and bin";
    else if (
      row.expected &&
      (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(row.expected) ||
        !Number.isFinite(+row.expected))
    )
      error = "Invalid expected quantity";
    else if (cell(area) && !row.area) error = "Unknown area";

    if (error) {
      errors.push("Row " + (i + 1) + " · " + error);
      continue;
    }

    seen.add(id);
    rows.push(row);
  }
  if (!rows.length) errors.push("No valid products");
  return { rows, errors };
}
export function merge(state, rows) {
  const known = new Map(state.rows.map((r) => [identity(r), r]));
  for (const row of rows) {
    const existing = known.get(identity(row));
    if (existing) {
      if (existing.extra) {
        Object.assign(existing, row, {
          bin: existing.bin,
          qty: existing.qty,
          extra: false,
        });
      }
      continue;
    }
    state.rows.push(row);
    delete state.completed[key(row.bin)];
  }
}
export function resolveBin(value, codes) {
  const code = key(value);
  if (codes.has(code)) return code;
  if (codes.has("1/" + code)) return "1/" + code;
}

export function moveLine(state, row, destination, codes, at) {
  if (!row || !state.rows.includes(row) || done(state, key(row.bin)))
    throw Error("Reopen the bin before moving stock.");
  const target = resolveBin(destination, codes);
  if (!target || short(target) === short(row.bin))
    throw Error("Choose a different valid bin.");
  const original = sourceBin(row);
  const returning = short(target) === short(original);
  if (!returning && (!valid(row.qty) || +row.qty <= 0))
    throw Error("Enter the full counted quantity before moving stock.");
  const from = row.bin;
  if (returning) {
    row.bin = original;
    delete row.originalBin;
  } else {
    row.originalBin = original;
    row.bin = target;
  }
  row.updatedAt = at;
  row.enteredBy = state.operator;
  delete state.completed[key(row.bin)];
  state.audit.push({
    action: "Change bin",
    by: state.operator,
    at,
    bin: from,
    product: row.product,
    batch: row.batch,
    qty: row.qty,
    note: "To " + row.bin + (row.note ? " · " + row.note : ""),
  });
}

export function restore(s, codes, families) {
  const bad = () => {
    throw Error("Invalid Powerdrive backup. Current session retained.");
  };
  if (
    !s ||
    ![1, 2].includes(s.version) ||
    !Array.isArray(s.rows) ||
    typeof s.operator !== "string" ||
    !s.completed ||
    typeof s.completed !== "object" ||
    Array.isArray(s.completed) ||
    typeof s.activeBin !== "string" ||
    typeof s.filename !== "string"
  )
    bad();
  if (s.version === 1) {
    if (!Array.isArray(s.exceptions)) bad();
    for (const e of s.exceptions)
      s.rows.push({
        ...e,
        extra: true,
        note: e.description,
        enteredBy: e.by,
        updatedAt: e.at,
      });
    s.history = [];
    s.audit = s.rows
      .filter((r) => r.qty !== "")
      .map((r) => ({
        at: r.updatedAt || s.importedAt || "",
        by: r.enteredBy || s.operator,
        bin: r.bin,
        product: r.product,
        batch: r.batch,
        qty: r.qty,
        action: "Restored v1 count",
        note: r.note,
      }));
    s.version = 2;
    delete s.exceptions;
  }
  if (
    ![s.history, s.audit].every(
      (list) =>
        Array.isArray(list) &&
        list.every(
          (x) => x && typeof x === "object" && typeof x.at === "string",
        ),
    )
  )
    bad();
  if (
    s.searchCodes !== undefined &&
    (!Array.isArray(s.searchCodes) ||
      s.searchCodes.some(
        (pair) =>
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          pair.some((field) => typeof field !== "string"),
      ))
  )
    bad();
  if (Array.isArray(s.countAreas)) s.countAreas = normalizeAreas(s.countAreas);
  if (
    s.countAreas !== undefined &&
    (!Array.isArray(s.countAreas) ||
      s.countAreas.some((a) => ![...areas, "Other"].includes(a)))
  )
    bad();
  if (
    s.onlyBins !== undefined &&
    (!Array.isArray(s.onlyBins) ||
      s.onlyBins.some((b) => typeof b !== "string"))
  )
    bad();
  const seen = new Set();
  for (const r of s.rows) {
    if (
      !r ||
      typeof r.bin !== "string" ||
      !key(r.bin) ||
      typeof r.product !== "string" ||
      !key(r.product) ||
      typeof r.qty !== "string" ||
      (r.qty !== "" && !valid(r.qty) && !/^\d*\.\d*$/.test(r.qty)) ||
      (r.originalBin !== undefined &&
        (typeof r.originalBin !== "string" ||
          !key(r.originalBin) ||
          short(r.originalBin) === short(r.bin) ||
          (codes && !codes.has(key(r.bin))))) ||
      seen.has(identity(r))
    )
      bad();
    for (const prop of [
      "batch",
      "description",
      "reason",
      "note",
      "area",
      "expected",
      "enteredBy",
      "updatedAt",
    ]) {
      if (r[prop] != null && typeof r[prop] !== "string") bad();
    }
    seen.add(identity(r));
  }
  const bins = group(s.rows);
  // Hidden balances in a transfer destination are not part of its completion.
  const activeBins = group(countingScope(s, families).active);
  if (s.activeBin && !bins.has(s.activeBin)) bad();
  for (const [b, c] of Object.entries(s.completed)) {
    if (
      !c ||
      typeof c.at !== "string" ||
      !bins.has(b) ||
      (activeBins.get(b) || bins.get(b)).some(
        (r) => !valid(r.qty) || (c.empty && +r.qty !== 0),
      )
    )
      bad();
  }
  return s;
}
// Imported balances are evidence, never physical counts. Keep the whole bin
// together if an area boundary runs through it (e.g. mixed R locations).
// Imported area labels and saved selections cannot create physical racks.
export const isMappedBin = (bin) => areaOf({ bin }) !== "Other";

export function countingScope(s, families = new Map()) {
  const enabled = new Set(normalizeAreas(s.countAreas ?? areas));
  const whitelist = new Set(s.onlyBins || []);
  const allowed = new Set();
  for (const r of s.rows) {
    const b = key(sourceBin(r));
    if (r.extra || !isMappedBin(b)) continue;
    const assigned = r.originalBin
      ? { ...r, bin: b, originalBin: undefined }
      : r;
    if (
      whitelist.size
        ? !whitelist.has(b)
        : !enabled.has(areaOf(assigned, families.get(key(r.product))))
    )
      continue;
    allowed.add(b);
  }
  const active = [],
    reference = new Set();
  for (const r of s.rows) {
    // Only the moved line travels into a hidden bin. Never expose its other balances.
    if (
      r.originalBin ||
      (r.extra && r.atTransferBin && isMappedBin(r.bin)) ||
      allowed.has(key(r.bin))
    )
      active.push(r);
    else reference.add(r);
  }
  return { active, reference };
}
export const productLot = (r) => JSON.stringify([key(r.product), key(r.batch)]);
export const nonzero = (r) => !r.expected || Number(r.expected) !== 0;

// One review per product and batch, even for finds on multiple shelves.
// A changed discovery, source list or physical count invalidates verification.
export function stockReviews(s, reference) {
  const lots = new Map();
  for (const row of s.rows) {
    const id = productLot(row);
    if (!lots.has(id)) lots.set(id, []);
    lots.get(id).push(row);
  }
  const reviews = [];
  for (const [id, rows] of lots) {
    const found = rows.filter(
      (r) => r.extra && valid(r.qty) && Number(r.qty) > 0,
    );
    const sources = rows.filter((r) => !r.extra && nonzero(r));
    if (!found.length || !sources.length) continue;
    const hidden = sources.filter((r) => reference.has(r));
    const visible = sources.filter((r) => !reference.has(r));
    const open = [...visible, ...found].filter(
      (r) => !done(s, key(r.bin)) || !valid(r.qty),
    );
    const stamp = JSON.stringify(
      [...found, ...sources].map((r) => [
        identity(r),
        r.bin,
        r.expected,
        r.qty,
        r.updatedAt,
        reference.has(r),
      ]),
    );
    const verified = hidden.every(
      (r) =>
        r.check?.stamp === stamp &&
        valid(r.check.qty) &&
        r.check.by &&
        r.check.at,
    );
    const ready = !open.length && verified;
    reviews.push({
      id,
      found,
      hidden,
      visible,
      open,
      stamp,
      verified,
      ready,
      blocking: !ready && found.some((r) => done(s, key(r.bin))),
    });
  }
  return reviews;
}

export function report(
  s,
  type,
  locations,
  reference = countingScope(s).reference,
) {
  const checks = stockReviews(s, reference);
  if (type === "counts" || type === "transfers") {
    if (checks.some((c) => c.blocking))
      throw Error("Verify stock in other locations before exporting.");
    const counted = (r) => done(s, key(r.bin)) && valid(r.qty);
    if (type === "transfers")
      return [
        [
          "Product",
          "ProductBatch",
          "FromStockBin",
          "ToStockBin",
          "Quantity",
          "Operator",
          "Timestamp",
          "Note",
        ],
        ...s.rows
          .filter((r) => r.originalBin && counted(r) && +r.qty > 0)
          .map((r) => [
            r.product,
            r.batch || "",
            r.originalBin,
            r.bin,
            r.qty,
            r.enteredBy,
            r.updatedAt,
            r.note || "",
          ]),
      ];
    const confirmed = new Set(
      checks.filter((c) => c.ready).flatMap((c) => c.hidden),
    );
    return [
      ["Product", "StockBin", "QuantityCounted", "ProductBatch", "Reason"],
      ...s.rows
        .filter((r) => (reference.has(r) ? confirmed.has(r) : counted(r)))
        .map((r) => [
          r.product,
          sourceBin(r),
          reference.has(r) ? r.check.qty : r.qty,
          r.batch || "",
          r.reason || "",
        ]),
    ];
  }
  if (type === "audit")
    return [
      [
        "Operator",
        "Timestamp",
        "StockBin",
        "Product",
        "ProductBatch",
        "QuantityCounted",
        "Action",
        "Note",
      ],
      ...s.audit.map((e) => [
        e.by,
        e.at,
        e.bin,
        e.product,
        e.batch,
        e.qty,
        e.action,
        e.note,
      ]),
    ];
  const reviewByLot = new Map(checks.map((c) => [c.id, c]));
  const out = [
    [
      "StockBin",
      "Product",
      "ProductBatch",
      "QuantityCounted",
      "Exception",
      "RecordedLocation",
      "Note",
      "Operator",
      "Timestamp",
      "Expected",
      "OtherLocations",
    ],
  ];
  for (const r of s.rows) {
    const check = reviewByLot.get(productLot(r));
    if (reference.has(r)) {
      if (check)
        out.push([
          r.bin,
          r.product,
          r.batch,
          check.verified ? r.check.qty : "",
          check.verified ? "Backroom verified" : "Backroom check required",
          r.bin,
          "",
          check.verified ? r.check.by : "",
          check.verified ? r.check.at : "",
          r.expected,
          check.found.map((f) => f.bin).join(" | "),
        ]);
      continue;
    }
    const flags = [
      r.extra && "Unexpected",
      r.originalBin && "Moved from " + r.originalBin,
      check && !check.ready && "Location check required",
      !valid(r.qty) ? "Uncounted" : +r.qty === 0 && "Zero",
      !done(s, key(r.bin)) && "Bin open",
      r.note && "Note",
    ].filter(Boolean);
    if (flags.length)
      out.push([
        r.bin,
        r.product,
        r.batch,
        r.qty,
        flags.join(" | "),
        locations.get(key(r.product)),
        r.note,
        r.enteredBy,
        r.updatedAt,
        r.expected,
        check
          ? [...check.hidden, ...check.visible]
              .map((x) => x.bin + " (" + (x.expected || "unknown") + ")")
              .join(" | ")
          : "",
      ]);
  }
  return out;
}

// Keep physical coordinates separate from the original HARMONiQ bin key.
// A position can contain several distinct codes, e.g. YA13 and YA13-TOP.
export function shelfAddress(bin) {
  const rack = rackOf(bin);
  const code = short(bin);
  const rest = code.slice(rack.length);
  const m = rest.match(/^(\d*)-?([A-Z])([0-9]+)(?:[-/A-Z].*)?$/);
  if (m && +m[3] > 0 && +m[3] <= 500) {
    return { bay: rack + m[1], letter: m[2], column: +m[3] };
  }
  if (/^\d+$/.test(rest) && +rest > 0 && +rest <= 500)
    return { bay: rack, letter: rack, column: +rest };
  return { bay: "", letter: "", column: 0 };
}
export function shelfLayout(keys) {
  const bays = new Map();
  for (const bin of keys) {
    const { bay, letter, column } = shelfAddress(bin);
    if (!bays.has(bay)) bays.set(bay, new Map());
    const rows = bays.get(bay);
    if (!rows.has(letter)) rows.set(letter, new Map());
    const slots = rows.get(letter);
    if (!slots.has(column)) slots.set(column, []);
    slots.get(column).push(bin);
  }
  return bays;
}

// Follow a row or column within the current selection, skipping shelf gaps.
export function adjacentBin(keys, current, dx, dy) {
  const origin = shelfAddress(current);
  if (!origin.column) return;
  let nearest,
    distance = Infinity;
  for (const bin of keys) {
    const slot = shelfAddress(bin);
    if (slot.bay !== origin.bay || rackOf(bin) !== rackOf(current)) continue;
    if (!slot.column || (!dx && slot.column !== origin.column)) continue;
    const rows = slot.letter.charCodeAt(0) - origin.letter.charCodeAt(0);
    // shelfAddress accepts columns 1–500. Order horizontally by row, then column.
    const offset = dx
      ? dx * (rows * 500 + slot.column - origin.column)
      : dy * rows;
    if (offset > 0 && offset < distance) {
      distance = offset;
      nearest = bin;
    }
  }
  return nearest;
}
