import {
  createIcons,
  Warehouse,
  ClipboardList,
  Settings,
  ScanBarcode,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Check,
  Plus,
  Search,
  UserRound,
  MapPin,
  Undo2,
  ArrowRight,
  Box,
  Download,
  Upload,
  History,
  FileSpreadsheet,
  Database,
  Trash2,
  X,
  CloudCheck,
  Layers,
  PackageOpen,
  RotateCcw,
  CheckCheck,
} from "lucide";
import readXlsxFile from "read-excel-file";
import Papa from "papaparse";
import {
  key,
  short,
  valid,
  areas,
  normalizeAreas,
  assignments,
  plan,
  rackOf,
  shelfLayout,
  shelfPositions,
  isShelfCode,
  areaOf,
  shelfAddress,
  adjacentBin,
  fresh,
  done,
  group,
  parseCSV,
  preview,
  merge,
  restore,
  report,
  countingScope,
  isMappedBin,
  stockReviews,
  nonzero,
  identity,
  sourceBin,
  moveLine,
  resolveBin,
} from "./model.js";
import { openStore, persist } from "./storage.js";

const icons = {
  Warehouse,
  ClipboardList,
  Settings,
  ScanBarcode,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Check,
  Plus,
  Search,
  UserRound,
  MapPin,
  Undo2,
  ArrowRight,
  Box,
  Download,
  Upload,
  History,
  FileSpreadsheet,
  Database,
  Trash2,
  X,
  CloudCheck,
  Layers,
  PackageOpen,
  RotateCcw,
  CheckCheck,
};
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const paint = () => createIcons({ icons, attrs: { "stroke-width": 1.9 } });
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (act, text, style = "", attr = "") =>
  '<button type="button" data-act="' +
  esc(act) +
  '" class="' +
  style +
  '" ' +
  attr +
  ">" +
  text +
  "</button>";
const portable = window.portable;
const now = () => new Date().toISOString();
const time = (t) => new Date(t).toLocaleString("en-AU");
const count = (n) => n.toLocaleString("en-AU");
const catalogue = window.catalogue;
const locations = new Map(catalogue.map(([code, , bin]) => [key(code), bin]));
const families = new Map(
  window.families[1].map(([code, i]) => [code, window.families[0][i]]),
);
window.families = null;
const modal = $("modal");
let reference, searchList, stockByProduct;
let state,
  bins,
  ordered,
  navigable,
  index,
  byArea,
  byBin,
  matchingRows,
  visible,
  selected,
  mode,
  undo,
  toastTimer,
  importPlan;
let page = "warehouse",
  area = "",
  rack = "",
  bay;
const current = () => bins.get(state.activeBin) || [];
const completed = (b) => done(state, b);
const label = (b) => (bins.has(short(b)) ? b : short(b));
function toast(msg) {
  clearTimeout(toastTimer);
  $("toast").textContent = msg;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
}
function popup(title, body) {
  modal.innerHTML =
    '<div class="row"><h2>' +
    esc(title) +
    "</h2>" +
    btn("close", icon("x"), "plain", 'aria-label="Close"') +
    "</div>" +
    body;
  if (!modal.open) modal.showModal();
  paint();
}
function importSearchCodes(s, input) {
  const known = new Map(s.searchCodes || []);
  for (const r of input) {
    if (!nonzero(r) && !locations.has(key(r.product)))
      known.set(r.product, r.description);
  }
  s.searchCodes = [...known];
}
function reindex() {
  entries = null;
  const partition = countingScope(state, families);
  reference = partition.reference;
  bins = group(partition.active);
  stockByProduct = new Map();
  searchList = catalogue.slice();
  for (const r of state.rows) {
    const code = key(r.product);
    if (!stockByProduct.has(code)) {
      stockByProduct.set(code, []);
      if (!locations.has(code))
        searchList.push([r.product, r.description || "", r.bin]);
    }
    stockByProduct.get(code).push(r);
  }
  index = new Map(state.rows.map((r, i) => [r, i]));
  const collator = new Intl.Collator("en", { numeric: true });
  ordered = [...bins.keys()].sort((a, b) =>
    collator.compare(short(a), short(b)),
  );
  for (const [product, desc] of state.searchCodes || []) {
    if (!stockByProduct.has(key(product)) && !locations.has(key(product)))
      searchList.push([product, desc, ""]);
  }
  ({ byArea, byBin } = assignments(
    partition.active.filter((r) => isMappedBin(r.bin)),
    families,
  ));
  // Keep ordered limited to countable stock for Next and export.
  const enabled = new Set(state.countAreas ?? areas);
  const exact = new Set(state.onlyBins || []);
  const occupied = new Set(state.rows.map((r) => short(r.bin)));
  const candidates = new Set([...binCodes, ...ordered, ...exact]);
  if (isShelfCode(state.activeBin)) candidates.add(state.activeBin);
  for (const b of shelfPositions(candidates)) {
    const name = areaOf({ bin: b });
    if (
      occupied.has(short(b)) ||
      (exact.size ? !exact.has(b) : !enabled.has(name))
    )
      continue;
    bins.set(b, []);
    byArea.get(name).bins.add(b);
    byArea.get("All").bins.add(b);
    byBin.set(b, new Set([name]));
  }
  navigable = [...bins.keys()].sort((a, b) =>
    collator.compare(short(a), short(b)),
  );
  if (!area || !byArea.get(area)?.bins.size)
    area = areas.find((a) => byArea.get(a).bins.size) || "All";
}
function scope() {
  const section = byArea.get(area);
  matchingRows = new Set(section.lines.map((line) => line.row));
  visible = navigable.filter((b) => section.bins.has(b));
  if (!visible.some((b) => rackOf(b) === rack)) rack = rackOf(visible[0] || "");
  selected =
    page === "count" && !isMappedBin(state.activeBin)
      ? []
      : visible.filter((b) => rackOf(b) === rack);
}
function focusBin(b) {
  if (!byArea.get(area).bins.has(b)) {
    area = byBin.get(b)?.values().next().value || "All";
  }
  rack = rackOf(b);
}
function chooseArea(name) {
  modal.close();
  area = name;
  rack = "";

  render();
}
function areaMenu() {
  return (
    '<div class="areas">' +
    [
      ...plan,
      { name: "Other", title: "Other locations" },
      { name: "All", title: "All counting locations" },
    ]
      .filter(({ name }) => byArea.get(name).bins.size)
      .map(({ name, title, priority }) => {
        const section = byArea.get(name);
        return btn(
          "area:" + name,
          '<span class="number">' +
            (priority || icon(name === "All" ? "warehouse" : "layers")) +
            '</span><span class="area-title">' +
            esc(title || name) +
            "</span>" +
            (area === name ? icon("check") : icon("chevron-right")),
          "area-row " + (area === name ? "chosen" : ""),
          'aria-pressed="' +
            (area === name) +
            '" ' +
            (!section.bins.size ? "disabled" : ""),
        );
      })
      .join("") +
    "</div>"
  );
}
function openBin(b, after) {
  fromProducts = page === "directory" || !isMappedBin(b);
  if (!bins.has(b) && b && findBin(b) === b) {
    state.activeBin = b;
    undo = null;
    reindex();
  }
  if (!bins.has(b)) return toast("Bin is not in this assignment.");
  if (state.activeBin !== b) undo = null;
  state.activeBin = b;
  focusBin(b);

  persist(state);
  modal.close();
  go("count", after);
}
function go(to, after) {
  if (to !== "count") fromProducts = false;
  page = to;
  if (page === "count" && bins.has(state.activeBin)) {
    focusBin(state.activeBin);
  }
  if (page === "count" && !bins.has(state.activeBin)) {
    page = "warehouse";
    toast("Select a bin to start counting.");
  }
  render();
  window.scrollTo(0, page === "directory" ? directory.scroll : 0);
  if (page === "count" && !state.operator) operator(after);
  else after?.();
}
function render() {
  scope();
  $("header").innerHTML =
    `<div class="wrap"><img class="brand" src="Powerdrive_Logo.svg" alt="Powerdrive">
  <nav>${[
    ["warehouse", "Warehouse", "warehouse"],
    ["directory", "Products", "search"],
    ["count", "Counting", "clipboard-list"],
    ["settings", "Settings", "settings"],
  ]
    .map(([id, name, i]) =>
      btn(
        id,
        icon(i) + name,
        (page === "shelf" ? "warehouse" : page) === id ? "on" : "",
      ),
    )
    .join("")}</nav>
  ${btn("operator", icon("user-round") + "<span>" + esc(state.operator || "Set operator") + "</span>", "operator")}</div>`;
  if (portable)
    $("header").insertAdjacentHTML(
      "beforeend",
      `<div class="local-tools"><div class="wrap">
  <span>${icon("cloud-check")}Offline · Changes save in this browser. Save a copy to take your work to another computer.</span>
  ${btn("portable", icon("download") + "Save portable copy")}</div></div>`,
    );
  $("app").innerHTML =
    page === "warehouse"
      ? warehouse()
      : page === "shelf"
        ? shelfPage()
        : page === "count"
          ? countPage()
          : page === "directory"
            ? directoryPage()
            : settings();

  if (page === "count") enableBinSwipes(document.querySelector(".count-panel"));
  if (page === "directory") showProducts();
  else paint();
  if (page === "shelf") {
    $("shelves")?.addEventListener("scroll", shelfRange, { passive: true });
    shelfRange();
  }
}
function rackMap(active) {
  const block = (r, x, y, w = 164, h = 21) => {
    const enabled = active.has(r),
      on =
        r === rack &&
        enabled &&
        !!state.activeBin &&
        rackOf(state.activeBin) === r;

    return `<g class="rack ${on ? "selected" : enabled ? "enabled" : ""}" ${enabled ? 'data-act="rack:' + r + '" role="button" aria-label="Rack ' + r + '" tabindex="0"' : ""}>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>
    ${enabled && w > 100 ? [0.1, 0.2, 0.3, 0.7, 0.8, 0.9].map((t) => `<path d="M${x + t * w} ${y + 3}v${h - 6}"/>`).join("") : ""}
    <text x="${x + w / 2}" y="${y + h / 2 + 5}">${r}</text></g>`;
  };
  return `<svg class="map" viewBox="0 0 568 516" aria-label="Warehouse rack layout">
  ${block("HR", 72, 12, 120, 61)}<rect x="87" y="29" width="90" height="46" fill="var(--paper)" pointer-events="none"/>
  <text x="132" y="55" pointer-events="none">HR</text>
  ${block("W", 216, 12, 26, 61)}
  ${block("T", 6, 103, 31, 94)}${block("X", 3, 238, 51, 41)}${block("Y", 3, 317, 51, 41)}${block("Y", 3, 393, 51, 41)}
  ${["R", "P", "N", "K", "J", "I", "H", "G", "F", "E", "D", "C", "B", "A"].map((r, i) => block(r, 72, 87 + Math.floor(i / 2) * 56 + (i % 2) * 22, 174)).join("")}
  ${["S", "Q", "M", "BLK"].map((r, i) => block(r, 358, 87 + Math.floor(i / 2) * 56 + (i % 2) * 22, 195))}
  ${block("L", 286, 234, 24, 259)}${block("U", 345, 234, 24, 259)}${block("Z", 72, 480, 174, 19)}
  </svg>`;
}
function warehouse() {
  const meta = plan.find((p) => p.name === area);
  const name = meta ? area : "All counting locations";
  const racks = new Set(visible.map(rackOf));
  return `<div class="row heading"><h1>Warehouse</h1>
  ${btn("scan", icon("scan-barcode") + "Scan bin", "primary")}</div>
  <div class="layout">
  <section class="sidebar"><h2>Stocktake areas</h2>${areaMenu()}</section>
  <section class="floor"><div class="pad">
  ${btn("areas", "<span><small>" + (meta ? "Priority " + meta.priority + " of " + plan.length : "Stocktake area") + "</small><strong>" + esc(name) + "</strong></span>" + icon("chevron-down"), "choose-area", 'aria-label="Choose area: ' + esc(name) + '"')}
  <div class="area-info">${count(matchingRows.size)} lines · ${count(visible.length)} locations</div>
  </div>
  <div class="plan">${rackMap(racks)}</div>
  <div class="legend"><span>Last used</span><span>Assigned</span><span>Outside selection</span></div>
  </section>
  <section id="locations"><div class="pad"><div class="row"><h2>Choose a rack</h2>${icon("layers")}</div>
    <small>Tap a rack here or on the map to see its shelves.</small></div>
    <div class="rack-cards">${rackCards(racks)}</div></section></div>`;
}
function rackCards(racks) {
  return [...racks]
    .map((r) =>
      btn(
        "visit:" + r,
        esc(r),
        "rack-card",
        'aria-label="Rack ' + esc(r) + '"',
      ),
    )
    .join("");
}
function binTile(b) {
  const done = completed(b);
  const started = bins.get(b).some((r) => valid(r.qty));
  const status = !bins.get(b).length
    ? "No products"
    : done
      ? "Done"
      : started
        ? "Started"
        : "Open";
  return btn(
    "bin:" + b,
    "<b>" + esc(label(b)) + "</b><span>" + status + "</span>",
    "bin-tile " +
      (done ? "finished" : started ? "started" : "untouched") +
      (b === state.activeBin ? " recent" : ""),
  );
}
function shelfPage() {
  const bays = shelfLayout(selected);
  if (!bays.has(bay)) bay = bays.keys().next().value;
  const rows = bays.get(bay);
  if (!rows) return "<p>No assigned bins</p>" + btn("warehouse", "Warehouse");
  const letters = [...rows.keys()].sort();
  const last = Math.max(
    ...[...rows.values()].flatMap((slots) => [...slots.keys()]),
  );
  const positions = Array.from({ length: last }, (_, i) => i + 1);
  const grid = last
    ? `<div class="shelf-scroll" id="shelves" tabindex="0" aria-label="Rack ${esc(rack)} shelves">
    <div class="metal" style="--columns:${last}">
    <div class="rail"><span>#</span>${positions.map((n) => "<b>" + String(n).padStart(2, "0") + "</b>").join("")}</div>
    ${letters
      .map((letter) => {
        return (
          '<div class="level"><span>' +
          esc(letter) +
          "</span>" +
          positions
            .map((n) => {
              const slots = rows.get(letter).get(n);
              return slots
                ? '<div class="slot">' + slots.map(binTile).join("") + "</div>"
                : '<div class="slot gap" aria-hidden="true"></div>';
            })
            .join("") +
          "</div>"
        );
      })
      .join("")}</div></div>`
    : '<div id="shelves" class="ungrouped">' +
      rows.get("").get(0).map(binTile).join("") +
      "</div>";
  return `<div class="shelf-page">
    ${btn("warehouse", icon("chevron-left") + "Warehouse · " + esc(area), "plain return")}
    <div class="row"><h1>Rack ${esc(rack)}</h1>${btn("scan", icon("scan-barcode") + "Scan bin", "primary")}</div>
    ${bays.size > 1 ? '<div class="bays">' + [...bays.keys()].map((name) => btn("bay:" + name, esc(name || "Other codes"), name === bay ? "current" : "")).join("") + "</div>" : ""}
    <div class="shelf-tools"><span class="key open-key">Open</span><span class="key partial-key">Started</span><span class="key done-key">Done</span>
    ${btn("outstanding", "Open only", "toggle", 'aria-pressed="false"')}</div>
    ${grid}
    <div class="pan" hidden id="pan">${btn("pan:-1", icon("chevron-left"), "", 'aria-label="Previous columns"')}<span id="range"></span>${btn("pan:1", icon("chevron-right"), "", 'aria-label="Next columns"')}</div>
  </div>`;
}
function shelfRange() {
  const grid = $("shelves");
  if (!grid || !grid.classList.contains("shelf-scroll")) return;
  $("pan").hidden = grid.scrollWidth <= grid.clientWidth + 1;
  if ($("pan").hidden) return;
  const rect = grid.getBoundingClientRect();
  const edge = grid.querySelector(".rail span").getBoundingClientRect().right;
  const inView = [...grid.querySelectorAll(".rail b")].filter((el) => {
    const cell = el.getBoundingClientRect();
    return (
      cell.left + cell.width / 2 > edge &&
      cell.left + cell.width / 2 < rect.right
    );
  });
  $("range").textContent =
    "Columns " +
    inView[0]?.textContent +
    " – " +
    inView.at(-1)?.textContent +
    " of " +
    grid.querySelector(".rail").lastElementChild.textContent;
  $("pan").firstElementChild.disabled = grid.scrollLeft < 1;
  $("pan").lastElementChild.disabled =
    grid.scrollLeft + grid.clientWidth + 1 >= grid.scrollWidth;
}
window.addEventListener("resize", shelfRange);
function showRack(r, fromBin = false) {
  rack = r;
  bay = fromBin ? shelfAddress(state.activeBin).bay : undefined;
  function enter() {
    go("shelf");
    document
      .querySelector(".bays .current")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
    if (fromBin)
      document
        .querySelector(".recent")
        ?.scrollIntoView({ block: "center", inline: "center" });
  }
  if (
    !fromBin &&
    document.startViewTransition &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    document.startViewTransition(enter);
  } else enter();
}
function nextBin() {
  const from = visible.indexOf(state.activeBin);
  const pending = visible
    .slice(from + 1)
    .concat(visible.slice(0, from))
    .filter((b) => bins.get(b).length && !completed(b));
  if (pending.length)
    return pending.find((b) => rackOf(b) === rack) || pending[0];
  for (const name of areas) {
    const next = ordered.find(
      (b) => byArea.get(name).bins.has(b) && !completed(b),
    );
    if (next) return next;
  }
}
// Arrow names and animation offsets describe the destination on the shelf.
function swipeBar(b) {
  const directions = [
    ["left", -1, 0],
    ["right", 1, 0],
    ["up", 0, -1],
    ["down", 0, 1],
  ];
  const moves = directions
    .map(([name, dx, dy]) => {
      const target = adjacentBin(selected, b, dx, dy);
      return btn(
        target ? "bin:" + target : "",
        '<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" d="M16 1 31 22H23V31H9V22H1Z"/></svg>',
        "swipe-target",
        'data-direction="' +
          name +
          '" aria-label="Move ' +
          name +
          '"' +
          (target ? "" : " disabled"),
      );
    })
    .join("");
  return `<div class="bin-nav" role="group" aria-label="Bin navigation">
    <strong>Bin navigation</strong>
    <div class="directions">
      <h1 aria-live="polite" aria-label="Bin ${esc(label(b))}">${esc(label(b))}</h1>
      ${moves}
    </div>
    <small>Swipe or tap to change bin</small>
  </div>`;
}
function animateBin(direction) {
  const panel = document.querySelector(".count-panel");
  if (!panel || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const offset = {
    left: "-32px,0",
    right: "32px,0",
    up: "0,-32px",
    down: "0,32px",
  }[direction];
  if (offset) {
    panel.querySelector("section").animate(
      [
        { transform: "translate(" + offset + ")", opacity: 0.55 },
        { transform: "translate(0,0)", opacity: 1 },
      ],
      { duration: 200, easing: "ease-out" },
    );
  }
  panel
    .querySelector("h1")
    .animate(
      [{ backgroundColor: "#ff9c52" }, { backgroundColor: "transparent" }],
      { duration: 550, easing: "ease-out" },
    );
}
function enableBinSwipes(panel) {
  let start;
  panel.addEventListener(
    "touchstart",
    (e) => {
      start = null;
      if (
        e.touches.length !== 1 ||
        e.target.closest("input,button:not(.swipe-target)")
      )
        return;
      const { clientX, clientY } = e.touches[0];
      start = {
        x: clientX,
        y: clientY,
        time: e.timeStamp,
        vertical:
          e.target.closest(".bin-heading") ||
          document.documentElement.scrollHeight <= innerHeight,
      };
    },
    { passive: true },
  );
  function direction(touch) {
    const dx = start.x - touch.clientX,
      dy = start.y - touch.clientY;
    const x = Math.abs(dx),
      y = Math.abs(dy);
    if (Math.max(x, y) < 40 || Math.max(x, y) < 1.5 * Math.min(x, y)) return;
    if (y > x && !start.vertical) return;
    // Dragging the shelf left reveals the bin to the right, and likewise vertically.
    return x > y ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
  }
  const targets = [...panel.querySelectorAll(".swipe-target")];
  function highlight(name) {
    for (const t of targets)
      t.classList.toggle("aimed", t.dataset.direction === name);
  }
  panel.addEventListener(
    "touchmove",
    (e) => {
      if (start) highlight(direction(e.touches[0]));
    },
    { passive: true },
  );
  panel.addEventListener("touchcancel", () => {
    start = null;
    highlight();
  });
  panel.addEventListener(
    "touchend",
    (e) => {
      highlight();
      if (!start || e.touches.length || e.timeStamp - start.time > 900) return;
      const touch = e.changedTouches[0];
      const name = direction(touch);
      const tap =
        Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < 12;
      start = null;
      // Mobile browsers may suppress the synthetic click just after a swipe.
      if (!name) {
        const button = e.target.closest(".swipe-target:enabled");
        if (tap && button && e.cancelable) {
          e.preventDefault();
          button.click();
        }
        return;
      }
      if (e.cancelable) e.preventDefault();
      const target = targets.find((t) => t.dataset.direction === name);
      if (target && !target.disabled) target.click();
    },
    { passive: false },
  );
}

function centerProduct(field) {
  const article = field.closest("article");
  const list = article.parentElement;
  const viewport = window.visualViewport;
  const middle =
    (viewport?.offsetTop || 0) + (viewport?.height || innerHeight) / 2;
  const rect = article.getBoundingClientRect();
  const target = scrollY + rect.top + rect.height / 2 - middle;
  // Give edge rows room to reach the centre while keeping the dock visible.
  if (target < 0)
    list.style.marginTop =
      parseFloat(getComputedStyle(list).marginTop) - target + "px";
  const extra =
    target +
    innerHeight -
    (scrollY + document.body.getBoundingClientRect().bottom);
  if (extra > 0)
    list.style.marginBottom =
      (parseFloat(list.style.marginBottom) || 0) + extra + "px";
  window.scrollTo(0, Math.max(0, target));
}
function focusProduct(field) {
  field.focus({ preventScroll: true });
  centerProduct(field);
}
window.visualViewport?.addEventListener("resize", () => {
  const field = document.activeElement;
  if (field?.matches(".qty")) centerProduct(field);
});

const binCodes = new Set(window.stockBins);
const destinations = [...binCodes].sort(
  new Intl.Collator("en", { numeric: true }).compare,
);

function transferCount(row, destination, quantity) {
  const i = index.get(row);
  // Add product can target a shelf gap that isn't in the master directory.
  const codes =
    destination === state.activeBin && bins.has(destination)
      ? new Set([...binCodes, destination])
      : binCodes;
  moveLine(state, row, destination, codes, now(), quantity);
  undo = null;
  reindex();
  const target = key(row.bin);
  const visibleTarget = bins.get(target)?.includes(row);
  state.activeBin = visibleTarget ? target : "";
  persist(state, [i]);
  if (visibleTarget) {
    openBin(target, () => {
      $("q" + i)
        .closest("article")
        .classList.add("located");
      $("q" + i).scrollIntoView({ block: "center" });
    });
  } else {
    modal.close();
    go("warehouse");
  }
  toast(row.product + " moved to " + row.bin);
}

function chooseDestination(i) {
  const row = state.rows[i];
  if (!row || !current().includes(row) || completed(state.activeBin)) return;
  if (!row.originalBin && (!valid(row.qty) || +row.qty <= 0)) {
    focusProduct($("q" + i));
    return toast("Enter the quantity counted before moving stock.");
  }
  popup(
    "Change bin",
    `
    <div class="found-title"><strong>${esc(row.product)}</strong>
    <small>${esc(row.batch ? "Batch " + row.batch + " · " : "")}${esc(row.qty || "Uncounted")} in ${esc(row.bin)}</small></div>
    <label for="toBin" class="found-label">Destination bin</label>
    <input id="toBin" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Type a bin code, e.g. AA02">
    <div id="binMatches"></div>
    <p id="moveSummary" aria-live="polite"></p>
    <button class="primary wide" id="moveStock" disabled>Move entire count</button>`,
  );
  const input = $("toBin"),
    submit = $("moveStock"),
    matches = $("binMatches");
  function update() {
    const term = short(input.value);
    const target = resolveBin(input.value, binCodes);
    const original = sourceBin(row);
    const returning = target && short(target) === short(original);
    const options = destinations.filter(
      (b) => short(b).includes(term) && short(b) !== short(row.bin),
    );
    const starts = options.filter((b) => short(b).startsWith(term));
    const choices = [
      ...starts,
      ...options.filter((b) => !short(b).startsWith(term)),
    ].slice(0, 30);
    matches.innerHTML = choices
      .map((b) => btn("selectBin:" + b, esc(short(b)), "soft"))
      .join("");
    matches.scrollTop = 0;
    for (const button of matches.children)
      button.onclick = () => {
        input.value = button.dataset.act.slice("selectBin:".length);
        update();
        input.blur();
      };
    const error = !target
      ? term
        ? "Choose an exact bin code from the list."
        : count(binCodes.size) + " available bins"
      : short(target) === short(row.bin)
        ? "Choose a different bin."
        : !returning && (!valid(row.qty) || +row.qty <= 0)
          ? "Enter a positive count or return to the original bin."
          : "";
    submit.disabled = !!error;
    matches.hidden = !!target && !error;
    const other = (stockByProduct.get(key(row.product)) || []).find(
      (r) =>
        r !== row &&
        key(r.bin) === target &&
        key(r.product) === key(row.product) &&
        key(r.batch) === key(row.batch),
    );
    $("moveSummary").textContent =
      error ||
      [
        returning
          ? "Returning to the original bin cancels this transfer."
          : "HARMONiQ will count " +
            row.qty +
            " in " +
            original +
            ". The transfer file will move it to " +
            target +
            ".",
        other
          ? reference.has(other)
            ? "This bin already has backroom stock. Only move the counted quantity. Leave existing balances unchanged."
            : "This product is already here. Count the original and moved quantities separately."
          : "",
        completed(target) ? "This will reopen the destination." : "",
        "Complete the destination bin before export.",
      ]
        .filter(Boolean)
        .join(" ");
    submit.textContent = error
      ? "Move entire count"
      : returning
        ? "Return to " + target
        : "Move " + row.qty + " to " + target;
  }
  input.oninput = update;
  submit.onclick = () => transferCount(row, input.value);
  update();
  input.focus();
}

function showTransfers() {
  const moved = state.rows.filter((r) => r.originalBin);
  popup(
    "Bin transfers",
    `<p>Complete each destination to include its transfers. Import the original-bin counts before processing the transfer CSV.</p>
  ${moved.map((r) => btn("bin:" + key(r.bin), "<div><strong>" + esc(r.product) + " · " + esc(r.qty || "Uncounted") + "</strong><small>" + esc(r.originalBin) + " → " + esc(r.bin) + (r.batch ? " · " + esc(r.batch) : "") + "</small></div>" + (completed(key(r.bin)) ? (+r.qty > 0 ? "Ready" : "Zero") : "Open") + icon("chevron-right"), "location")).join("") || "<p>No moves recorded.</p>"}
  ${moved.length ? btn("transfers", "Export bin transfers", "primary wide") : ""}`,
  );
}

function countPage() {
  const b = state.activeBin,
    locked = completed(b),
    rows = current(),
    next = locked && nextBin();
  const canAdd =
    isMappedBin(b) &&
    !state.rows.some((r) => key(r.bin) === b && reference.has(r));
  const seen = new Set(),
    repeated = new Set();
  for (const r of rows) {
    const code = key(r.product);
    if (seen.has(code)) repeated.add(code);
    seen.add(code);
  }
  return `<div class="narrow count-panel">
  <div class="row bin-tools">${btn(fromProducts ? "directory" : "returnRack", icon("chevron-left") + (fromProducts ? "Products" : "Rack " + esc(rack)), "plain")}<small class="saved">${icon("cloud-check")}<span id="status">Saved offline</span></small>
  ${btn("scan", icon("scan-barcode") + "Scan barcode", "primary")}</div>
  <div class="bin-heading">${swipeBar(b)}</div>
  ${locked ? '<div class="bin-state"><span class="pill green">' + (state.completed[b].empty ? "Confirmed empty" : "Complete") + "</span></div>" : ""}
  ${rows.some((r) => !r.extra && !r.originalBin && !matchingRows.has(r)) ? '<p class="shared">This bin includes other products. Count every line to complete the bin across all areas.</p>' : ""}
  <section>${rows
    .map((r) => {
      const i = index.get(r);
      return `<article class="${!matchingRows.has(r) && !r.extra && !r.originalBin ? "outside" : ""}"><div class="line"><div><strong>${esc(r.product)}</strong>${r.extra ? ' <span class="pill amber">Unexpected</span>' : ""}
    <small>${esc(r.description)}</small>${r.batch && repeated.has(key(r.product)) ? "<small>Batch " + esc(r.batch) + "</small>" : ""}
    ${locked ? "" : `<div class="actions">${btn("note:" + i, icon("map-pin") + "Change bin" + icon("chevron-down"), r.note ? "plain has-note" : "plain", 'aria-expanded="false" aria-controls="note' + i + '"')}
    ${r.extra ? btn("remove:" + i, "Remove", "plain danger") : ""}</div>`}
    </div>
    <span class="count-entry">
    ${locked ? "" : btn("clear:" + i, "Clear", "plain clear-count", 'aria-label="Clear quantity for ' + esc(r.product) + '"')}
    <input class="qty" aria-describedby="expected${i}" aria-label="Quantity for ${esc(r.product)}" data-i="${i}" id="q${i}" inputmode="decimal" enterkeyhint="next" placeholder="—" value="${esc(r.qty)}" ${locked ? "readonly" : ""}>
    <span class="expected" id="expected${i}">Expected <b>${esc(r.expected || "—")}</b></span></span></div>
    ${r.originalBin ? '<p class="move-info">Moved from ' + esc(r.originalBin) + " · " + (locked ? "Ready for export" : "Complete this bin to export") + "</p>" : ""}
    ${repeated.has(key(r.product)) && rows.some((o) => o.originalBin && key(o.product) === key(r.product) && key(o.batch) === key(r.batch)) ? "<small>Count only this line. Exclude quantities on the other line.</small>" : ""}
    ${
      locked
        ? "<small>" + esc(r.note) + "</small>"
        : `
    <div id="note${i}" class="move-options" hidden>
    ${btn("move:" + i, icon("map-pin") + "Choose destination bin", "soft wide")}
    <input data-note="${i}" aria-label="Quick note (optional)" placeholder="Quick note (optional)" value="${esc(r.note)}"></div>`
    }
    </article>`;
    })
    .join("")}
    ${locked || !canAdd ? "" : btn("add", '<span class="add-symbol">' + icon("plus") + "</span><span><strong>Add product</strong><small>Search catalogue for bin " + esc(label(b)) + "</small></span>" + icon("chevron-right"), "add-product-card", 'aria-label="Add product"')}
  </section>
  ${
    rows.length
      ? `<div class="dock">${btn("undo", icon("undo-2") + "Undo", "plain", undo ? "" : "disabled")}
  ${
    locked
      ? btn("reopen", "Reopen", "soft") +
        (next
          ? btn(
              "bin:" + next,
              "Next · " + esc(label(next)) + icon("arrow-right"),
              "primary",
            )
          : ordered.some((b) => !completed(b))
            ? btn("warehouse", "Warehouse", "primary")
            : btn("settings", "Export", "primary"))
      : btn("empty", "Empty bin", "soft") +
        btn("complete", icon("check") + "Complete", "primary")
  }</div>`
      : ""
  }</div>`;
}
function audit(action, r = {}) {
  state.audit.push({
    action,
    by: state.operator,
    at: now(),
    bin: r.bin || state.activeBin,
    product: r.product || "",
    batch: r.batch || "",
    qty: r.qty ?? "",
    note: r.note || "",
  });
}
modal.addEventListener("close", () => {
  if (page === "count" && !state.operator && !modal.open)
    go(fromProducts ? "directory" : "warehouse");
});
function operator(after) {
  popup(
    "Set operator",
    '<p>Use your name or employee ID for the count audit.</p><input id="name" placeholder="Operator" maxlength="70" value="' +
      esc(state.operator) +
      '"><button id="apply" class="primary wide">Save operator</button>',
  );
  $("apply").onclick = () => {
    const name = $("name").value.trim();
    if (!name) {
      $("name").setCustomValidity("Enter your name or employee ID.");
      $("name").reportValidity();
      return;
    }
    state.operator = name;
    persist(state);
    modal.close();
    render();
    after?.();
  };
  $("name").focus();
}
function edit(i, q, typing = false) {
  const r = state.rows[i];
  if (!r || completed(state.activeBin) || key(r.bin) !== state.activeBin)
    return;
  if (q && (!/^\d*\.?\d*$/.test(q) || q.length > 24)) {
    $("q" + i).value = r.qty;
    return toast("Enter a non-negative number.");
  }
  if (!typing || undo?.typing !== i)
    undo = { i, prev: { ...r }, typing: typing ? i : null };
  Object.assign(r, { qty: q, enteredBy: state.operator, updatedAt: now() });
  audit(q ? "Quantity" : "Clear", r);
  persist(state, [i]);
  $("q" + i).value = q;
  document.querySelector("[data-act=undo]").disabled = false;
}
function finish(empty) {
  const b = state.activeBin,
    rows = current();
  if (!rows.length || completed(b)) return;
  const missing = rows.find((r) => !valid(r.qty));
  if (!empty && missing) {
    focusProduct($("q" + index.get(missing)));
    return toast("Resolve each line. Enter 0 for no stock.");
  }
  if (!state.operator) return operator(() => finish(empty));
  if (
    empty &&
    !confirm(
      "Confirm " +
        label(b) +
        " is physically empty? All " +
        rows.length +
        " quantities will be set to zero and the bin completed.",
    )
  )
    return;
  undo = { complete: true, prev: empty ? rows.map((r) => ({ ...r })) : null };
  const at = now();
  if (empty)
    for (const r of rows)
      Object.assign(r, { qty: "0", updatedAt: at, enteredBy: state.operator });
  state.completed[b] = { at, by: state.operator, empty };
  for (const r of rows) audit(empty ? "Empty bin" : "Complete", r);
  persist(state, empty ? rows.map((r) => index.get(r)) : []);

  render();
  window.scrollTo(0, 0);
}
function reverse() {
  if (!undo) return;
  const b = state.activeBin;
  let changed = [];
  if (undo.complete) {
    delete state.completed[b];
    if (undo.prev)
      current().forEach((r, i) => {
        Object.assign(r, undo.prev[i]);
        changed.push(index.get(r));
      });
    for (const r of current()) audit("Undo completion", r);
  } else {
    const r = state.rows[undo.i];
    r.qty = undo.prev.qty;
    r.enteredBy = state.operator;
    r.updatedAt = now();
    audit("Undo quantity", r);
    changed = [undo.i];
  }
  undo = null;
  persist(state, changed);
  render();
}
const directory = { text: "", filter: "all", offset: 0, scroll: 0 };
const pageSize = 40;
let entries,
  fromProducts = false;

// Share ranking with the in-bin picker. Also search descriptions from the
// current upload, which may differ from the static catalogue description.
function productMatches(text, filter = "all") {
  if (!entries) {
    const collator = new Intl.Collator("en", {
      numeric: true,
      sensitivity: "base",
    });
    entries = searchList
      .map(([product, description], i) => {
        const code = key(product);
        const rows = stockByProduct.get(code) || [];
        const active = rows.filter((r) => !reference.has(r));
        const words = key(
          [description, ...rows.map((r) => r.description)].join(" "),
        );
        return { i, code, words, active };
      })
      .sort((a, b) => collator.compare(a.code, b.code));
  }
  const q = key(text);
  const terms = q.split(/\s+/);
  const ranked = [[], [], [], []];
  for (const item of entries) {
    const { code, words, active } = item;
    if (filter === "assigned" && !active.length) continue;
    if (filter === "open" && !active.some((r) => !valid(r.qty))) continue;
    if (!q || code === q) ranked[0].push(item);
    else if (code.startsWith(q)) ranked[1].push(item);
    else if (code.includes(q)) ranked[2].push(item);
    else if (terms.every((t) => code.includes(t) || words.includes(t)))
      ranked[3].push(item);
  }
  return ranked.flat();
}

function directoryPage() {
  return `<div class="directory">
 <h1>Products</h1>
 <div class="finder">
 <label class="search">${icon("search")}<input id="productSearch" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search products" placeholder="Search product code or description" value="${esc(directory.text)}"></label>
 <div class="product-tabs">${[
   ["all", "All products"],
   ["assigned", "Counting bins"],
   ["open", "Uncounted"],
 ]
   .map(([id, title]) =>
     btn(
       "directoryFilter:" + id,
       title,
       "",
       'aria-pressed="' + (id === directory.filter) + '"',
     ),
   )
   .join("")}</div>
 </div>
 <div id="productList"></div></div>`;
}

function directoryResult({ i, code, active }) {
  const [product, description, recorded] = searchList[i];
  const back = (stockByProduct.get(code) || []).filter((r) => reference.has(r));
  const info = [];
  if (back.length) {
    const total = back.some((r) => !r.expected)
      ? "Unknown quantity"
      : back
          .reduce((n, r) => n + Number(r.expected), 0)
          .toLocaleString("en-AU", { maximumFractionDigits: 12 });
    info.push(total + " recorded in backroom");
  }
  if (!active.length && !back.length)
    info.push(
      recorded ? "Catalogue location · " + recorded : "No assigned bin",
    );
  const desc = active.find((r) => r.description)?.description || description;
  const rows = active.filter(
    (r) => directory.filter !== "open" || !valid(r.qty),
  );
  return `<article class="product-result"><div><strong>${esc(product)}</strong><small>${esc(desc)}</small>${info.map((t) => '<small class="reference">' + esc(t) + "</small>").join("")}</div>
 <div class="destinations">${
   rows
     .map((r) => {
       const b = key(r.bin);
       const status = valid(r.qty) ? "Counted " + esc(r.qty) : "Uncounted";
       return btn(
         "locate:" + index.get(r),
         "<span><b>" +
           esc(label(b)) +
           (r.batch ? " · " + esc(r.batch) : "") +
           "</b><small>" +
           status +
           (completed(b) ? " · Complete" : "") +
           "</small></span>" +
           icon("chevron-right"),
         "destination",
       );
     })
     .join("") || btn("foundAt:" + i, icon("plus") + "Found in bin", "plain")
 }</div></article>`;
}
function showProducts() {
  const items = productMatches(directory.text, directory.filter);
  directory.offset = Math.min(
    directory.offset,
    Math.max(0, Math.floor((items.length - 1) / pageSize) * pageSize),
  );
  const first = directory.offset,
    last = Math.min(items.length, first + pageSize);
  const pager =
    btn(
      "productPage:-1",
      icon("chevron-left"),
      "plain",
      'aria-label="Previous products" ' + (first ? "" : "disabled"),
    ) +
    btn(
      "productPage:1",
      icon("chevron-right"),
      "plain",
      'aria-label="Next products" ' + (last < items.length ? "" : "disabled"),
    );
  $("productList").innerHTML = items.length
    ? `<div class="row page-count"><span role="status">${count(first + 1)}–${count(last)} of ${count(items.length)} products</span><div>${pager}</div></div><section>${items.slice(first, last).map(directoryResult).join("")}</section>${items.length > pageSize ? '<div class="bottom-pager">' + pager + "</div>" : ""}`
    : '<p role="status">No matching products. Try another code or description, or select All products.</p>';
  paint();
}
function locate(row) {
  if (!row || reference.has(row)) return;
  directory.scroll = window.scrollY;
  openBin(key(row.bin), () => {
    const field = $("q" + index.get(row));
    field.closest("article").classList.add("located");
    focusProduct(field);
  });
}
function foundAt(i) {
  const [code] = searchList[i];
  const previous =
    bins.has(state.activeBin) && !completed(state.activeBin)
      ? label(state.activeBin)
      : "";
  popup(
    "Found in bin",
    `<p>Where did you find <b>${esc(code)}</b>?</p>
 <input id="foundBin" placeholder="Bin code" aria-label="Bin code" value="${esc(previous)}">
 <button class="primary wide" id="chooseBin">Review product</button>`,
  );
  const field = $("foundBin");
  field.focus();
  field.select();
  field.oninput = () => field.setCustomValidity("");
  field.onkeydown = (e) => {
    if (e.key === "Enter") $("chooseBin").click();
  };
  $("chooseBin").onclick = () => {
    const b = findBin(field.value);
    if (
      !b ||
      completed(b) ||
      !isMappedBin(b) ||
      state.rows.some((r) => key(r.bin) === b && reference.has(r))
    ) {
      field.setCustomValidity(
        b && completed(b)
          ? "Reopen this completed bin before adding stock."
          : "Choose a bin in your counting locations.",
      );
      field.reportValidity();
      return;
    }
    directory.scroll = window.scrollY;
    openBin(b, () => pick(i));
  };
}

let matches = [];
function searchProducts() {
  const q = key($("term").value);
  matches = q ? productMatches(q).map((item) => item.i) : [];
  results(0);
}
function results(start) {
  $("results").innerHTML =
    matches
      .slice(start, start + 40)
      .map((i) => {
        const [code, desc, location] = searchList[i];
        const moves = (stockByProduct.get(key(code)) || []).filter(
          (r) => r.originalBin,
        );
        const summary = moves.length
          ? moves
              .map((r) => (r.qty || "Uncounted") + " in " + r.bin)
              .join(" · ")
          : "Recorded location · " + (location || "Unknown");
        return btn(
          "pick:" + i,
          "<div><strong>" +
            esc(code) +
            "</strong><small>" +
            esc(desc) +
            "</small><small>" +
            esc(summary) +
            "</small></div>" +
            icon("plus"),
          "location",
        );
      })
      .join("") +
      (matches.length > start + 40
        ? btn("more:" + (start + 40), "More results", "wide")
        : "") ||
    "<p>" +
      ($("term").value
        ? "No matches"
        : "Search " + count(searchList.length) + " products") +
      "</p>";
  $("results").scrollTop = 0;
  paint();
}
function stockLine(r) {
  const hidden = reference.has(r);
  return `<div class="stock-line"><div><strong>${esc(r.bin)}</strong>
    <small>${hidden ? "Backroom" : "Counting area"}${r.batch ? " · Batch " + esc(r.batch) : ""}</small></div>
    <div><b>${esc(r.originalBin ? r.qty || "Uncounted" : r.expected || "Unknown")}</b><small>${r.originalBin ? "Moved" : "Recorded"}</small></div></div>`;
}
function pick(i, selected) {
  const [product, description, location] = searchList[i];
  const entries = stockByProduct.get(key(product)) || [];
  const source = entries.length === 1 ? entries[0] : selected;
  const target = state.activeBin;
  const here = source && short(source.bin) === short(target);
  const locked = source && completed(key(source.bin));
  const returning =
    source?.originalBin && short(source.originalBin) === short(target);
  const sourceLabel = (r) =>
    [
      label(key(r.bin)),
      r.batch && "Batch " + r.batch,
      r.originalBin && "from " + r.originalBin,
      valid(r.qty) ? "Counted " + r.qty : "Expected " + (r.expected || "—"),
    ]
      .filter(Boolean)
      .join(" · ");
  const chooser =
    entries.length > 1
      ? '<label class="found-label" for="sourceLine">Source bin and batch</label><select id="sourceLine"><option value="">Choose a stock line</option>' +
        entries
          .map(
            (r) =>
              '<option value="' +
              index.get(r) +
              '" ' +
              (r === source ? "selected" : "") +
              ">" +
              esc(sourceLabel(r)) +
              "</option>",
          )
          .join("") +
        "</select>"
      : "";
  const title =
    '<div class="found-title"><strong>' +
    esc(product) +
    "</strong><small>" +
    esc(description) +
    "</small></div>";
  let body = "";
  if (here) {
    body =
      "<p>Already listed in this bin.</p>" +
      btn(
        "existing:" + index.get(source),
        "Edit existing count",
        "primary wide",
      );
  } else if (locked) {
    body =
      "<p>Reopen " +
      esc(source.bin) +
      " before moving this count.</p>" +
      btn("bin:" + key(source.bin), "Open " + esc(source.bin), "primary wide");
  } else if (source || !entries.length) {
    const sameLot =
      source &&
      current().some(
        (r) =>
          key(r.product) === key(product) && key(r.batch) === key(source.batch),
      );
    const action = !source
      ? "Add product"
      : returning
        ? "Return to " + label(target)
        : "Move to " + label(target);
    body =
      (source
        ? stockLine(source)
        : "<p>No stock line in this upload. This will be added as unexpected stock.</p>" +
          (location
            ? "<small>Catalogue location · " + esc(location) + "</small>"
            : "")) +
      '<label class="found-label" for="foundQty">Quantity counted in ' +
      esc(label(target)) +
      "</label>" +
      '<input id="foundQty" inputmode="decimal" maxlength="24" placeholder="Enter quantity" autocomplete="off" value="' +
      esc(source?.qty || "") +
      '">' +
      (source
        ? '<p class="review-note">' +
          (returning
            ? "Returning to the original bin cancels this transfer."
            : "Move the entire line from " +
              esc(source.bin) +
              " to " +
              esc(target) +
              ". No count will remain on this line in " +
              esc(source.bin) +
              ".") +
          (sameLot ? " Keep the existing count in this bin separate." : "") +
          "</p>"
        : "") +
      '<button class="primary wide" id="addFound">' +
      esc(action) +
      "</button>";
  }
  popup(
    entries.length ? "Move product" : "Add product",
    title +
      chooser +
      body +
      '<button class="wide" id="backSearch">Back to search</button>',
  );
  if ($("sourceLine"))
    $("sourceLine").onchange = (e) =>
      pick(
        i,
        e.target.value === "" ? undefined : state.rows[Number(e.target.value)],
      );
  $("backSearch").onclick = () => {
    document.querySelector('[data-act="add"]').click();
    $("term").value = product;
    searchProducts();
  };
  const input = $("foundQty");
  if (!input) return;
  $("addFound").onclick = () => {
    const qty = input.value.trim();
    if (!valid(qty) || Number(qty) <= 0) {
      input.setCustomValidity("Enter a quantity greater than zero.");
      input.reportValidity();
      return;
    }
    if (state.activeBin !== target || completed(target)) return;
    if (source) return transferCount(source, target, qty);
    if (stockByProduct.has(key(product))) return;
    const r = {
      product,
      description,
      bin: current()[0]?.bin ?? target,
      foundInEmptyBin:
        !current().length || current().some((r) => r.foundInEmptyBin),
      batch: "",
      extra: true,
      atTransferBin:
        current().length > 0 &&
        current().every((r) => r.originalBin || r.atTransferBin),
      qty,
      updatedAt: now(),
      enteredBy: state.operator,
    };
    state.rows.push(r);
    audit("Add unexpected", r);
    persist(state, [state.rows.length - 1]);
    undo = null;
    reindex();
    modal.close();
    render();
    $("q" + index.get(r)).scrollIntoView({ block: "center" });
    toast(product + " added to " + label(state.activeBin));
  };
  input.oninput = () => input.setCustomValidity("");
  input.onkeydown = (e) => {
    if (e.key === "Enter") $("addFound").click();
  };
}
function chooseLocations() {
  const enabled = state.countAreas || areas;
  popup(
    "Counting locations",
    `
    <p>Choose which areas appear on the warehouse screen. Other stock stays available for backroom checks.</p>
    <div class="checks">${areas.map((name) => '<label><input type="checkbox" value="' + esc(name) + '" ' + (enabled.includes(name) ? "checked" : "") + ">" + esc(name) + "</label>").join("")}</div>
    <label class="found-label" for="onlyBins">Specific bins instead of areas (optional)</label>
    <textarea id="onlyBins" rows="3" placeholder="AA01, AA02, AB01">${esc((state.onlyBins || []).join(", "))}</textarea>
    <small>Enter exact bin codes separated by commas. Clear this field to use the selected areas.</small>
    <p id="scopeSummary"></p>
    <button id="saveScope" class="primary wide">Save locations</button>`,
  );
  let countAreas, onlyBins;
  const available = new Set(
    state.rows
      .filter((r) => !r.extra && isMappedBin(sourceBin(r)))
      .map((r) => key(sourceBin(r))),
  );
  for (const b of shelfPositions(binCodes)) available.add(b);
  function update() {
    countAreas = [...modal.querySelectorAll("input:checked")].map(
      (el) => el.value,
    );
    onlyBins = [
      ...new Set(
        $("onlyBins")
          .value.split(/[,;\n]/)
          .map(key)
          .filter(Boolean)
          .map((b) => (available.has(b) ? b : "1/" + b)),
      ),
    ];
    const unknown = onlyBins.filter(
      (b) => !available.has(b) && !isShelfCode(b),
    );
    const { active, reference: ref } = countingScope(
      { ...state, countAreas, onlyBins },
      families,
    );
    const worked = [...ref].find(
      (r) =>
        !reference.has(r) &&
        (r.extra || r.qty || r.note || completed(key(r.bin))),
    );
    const message = unknown.length
      ? "Unknown or off-map bin · " + unknown.join(", ")
      : !active.length && !onlyBins.length && !countAreas.length
        ? "Select at least one area or bin."
        : worked
          ? "Keep " + worked.bin + " visible. It already has counting work."
          : "";
    $("scopeSummary").textContent =
      message ||
      count(group(active).size) +
        " bins with products · " +
        count(ref.size) +
        " backroom lines";
    $("saveScope").disabled = !!message;
  }
  update();
  for (const el of modal.querySelectorAll("input,textarea"))
    el.oninput = update;
  $("saveScope").onclick = () => {
    // Newly included balances invalidate any previous transfer-only completion.
    const nextScope = countingScope(
      { ...state, countAreas, onlyBins },
      families,
    );
    for (const r of nextScope.active)
      if (reference.has(r)) delete state.completed[key(r.bin)];
    state.countAreas = countAreas;
    state.onlyBins = onlyBins;
    area = "";
    reindex();
    if (!bins.has(state.activeBin)) state.activeBin = "";
    undo = null;
    audit("Change counting locations", {
      note: (onlyBins.length ? onlyBins : countAreas).join(", "),
    });
    persist(state);
    modal.close();
    render();
  };
}
function reviews(exporting = false) {
  const checks = stockReviews(state, reference).sort(
    (a, b) => Number(b.blocking) - Number(a.blocking),
  );
  popup(
    "Location checks",
    `<p>${exporting ? "Export paused. " : ""}${checks.length ? "Verify the quantity still present at each recorded location. Only confirmed physical counts are exported." : "No unexpected stock needs checking."}</p>
  ${checks.map((check, i) => btn("review:" + i, "<div><strong>" + esc(check.found[0].product) + "</strong><small>" + esc(check.found.map((r) => r.qty + " in " + r.bin).join(", ")) + '</small></div><span class="pill ' + (check.ready ? "green" : "amber") + '">' + (check.ready ? "Verified" : check.open.length ? "Bins open" : "Check stock") + "</span>" + icon("chevron-right"), "location")).join("")}`,
  );
  for (const [i, el] of [
    ...modal.querySelectorAll('[data-act^="review:"]'),
  ].entries())
    el.onclick = () => reviewLot(checks[i]);
}
function reviewLot(check) {
  const { found, hidden, visible, open, stamp, verified } = check;
  const product = found[0];
  const all = [...found, ...visible];
  popup(
    "Check other locations",
    `
    <div class="found-title"><strong>${esc(product.product)}</strong><small>${esc(product.description)}${product.batch ? " · Batch " + esc(product.batch) : ""}</small></div>
    ${all.map((r) => btn("bin:" + key(r.bin), "<div>" + esc(r.bin) + "<small>" + (r.extra ? "Unexpected" : "Assigned") + "</small></div>" + esc(r.qty || "Uncounted") + " · " + (completed(key(r.bin)) ? "Complete" : "Open") + icon("chevron-right"), "location")).join("")}
    ${open.length ? '<p class="review-note">Finish the open bins above before confirming backroom quantities.</p>' : ""}
    ${hidden.length ? "<p>Physically check what remains in each backroom bin. Enter 0 only if you confirmed none remains.</p>" : ""}
    ${hidden.map((r, i) => stockLine(r) + (open.length ? "" : '<input class="remaining" aria-label="Remaining in ' + esc(r.bin) + '" inputmode="decimal" placeholder="Quantity remaining" maxlength="24" value="' + (verified ? esc(r.check.qty) : "") + '">')).join("")}
    ${!open.length && hidden.length ? '<p class="balance" id="combined"></p><button class="primary wide" id="verifyStock">Confirm physical counts</button>' : ""}
    <button id="allChecks" class="wide">All location checks</button>`,
  );
  $("allChecks").onclick = () => reviews();
  if (!$("verifyStock")) return;
  const fields = [...modal.querySelectorAll(".remaining")];
  function update() {
    const ok = fields.every((el) => valid(el.value));
    const total =
      all.reduce((sum, r) => sum + Number(r.qty), 0) +
      fields.reduce((sum, el) => sum + Number(el.value), 0);
    $("combined").textContent = ok
      ? "Combined count · " +
        total.toLocaleString("en-AU", { maximumFractionDigits: 12 })
      : "Enter each remaining quantity to see the total.";
    $("verifyStock").disabled = !ok;
  }
  fields.forEach((el) => (el.oninput = update));
  update();
  $("verifyStock").onclick = () => {
    if (!state.operator) return operator(() => reviewLot(check));
    hidden.forEach((r, i) => {
      r.check = { qty: fields[i].value, by: state.operator, at: now(), stamp };
      audit("Verify backroom", {
        ...r,
        qty: r.check.qty,
        note:
          "Recorded " +
          (r.expected || "unknown") +
          " · found at " +
          found.map((f) => f.bin).join(", "),
      });
    });
    persist(
      state,
      hidden.map((r) => index.get(r)),
    );
    render();
    reviews();
  };
}
const tools = [
  ["import", "upload", "Import stocktake", "Replace from HARMONiQ XLSX or CSV"],
  [
    "assign",
    "layers",
    "Import assignment",
    "Merge additional bins and products",
  ],
  [
    "counts",
    "file-spreadsheet",
    "Export counts",
    "Original bins plus a separate CSV for completed transfers",
  ],
  [
    "exceptions",
    "clipboard-list",
    "Export exceptions",
    "Unexpected, zero, open and noted lines",
  ],
  ["audit", "history", "Export audit", "Changes and completion by operator"],
  [
    "backup",
    "download",
    "Backup session",
    "Save all counts and history as JSON",
  ],
  ["restore", "database", "Restore session", "Load a Powerdrive backup"],
  [
    "reset",
    "trash-2",
    "Reset stocktake",
    "Remove all session data on this device",
  ],
];
function settings() {
  const moved = state.rows.filter((r) => r.originalBin);
  const pending = stockReviews(state, reference).filter((c) => !c.ready).length;
  return `<div class="narrow"><h1>Settings</h1><h2>Stocktake Management</h2>
  <p>${esc(state.filename || "No assignment")} · ${count(ordered.length)} counting bins · ${count(reference.size)} backroom lines</p>
  ${portable ? "<p>Use the same browser profile to resume. Clearing browser data removes local progress. Each portable HTML copy includes all inventory and progress at the time you save it. Copies work independently.</p>" : ""}
  <section class="stock-settings">
  ${btn("locations", icon("warehouse") + "<div><strong>Counting locations</strong><small>Choose visible areas or individual bins</small></div>" + icon("chevron-right"), "location")}
  ${btn("moves", icon("map-pin") + "<div><strong>Bin transfers</strong><small>" + moved.length + " moved lines · " + moved.filter((r) => !completed(key(r.bin))).length + " awaiting completion · Export CSV</small></div>" + icon("chevron-right"), "location")}
  ${btn("reviews", icon("clipboard-list") + "<div><strong>Location checks</strong><small>" + pending + " pending · verify stock found elsewhere</small></div>" + icon("chevron-right"), "location")}
  </section>
  <section>${tools.map(([id, i, title, desc]) => btn(id, icon(i) + "<div><strong>" + title + "</strong><small>" + desc + "</small></div>" + icon("chevron-right"), "location " + (id === "reset" ? "danger" : ""))).join("")}</section>
  <h2>Export history</h2><section>${
    state.history
      .slice()
      .reverse()
      .map(
        (h, j) =>
          "<article>" +
          esc(h.name) +
          "<small>" +
          esc(time(h.at)) +
          " · " +
          esc(h.by) +
          "</small>" +
          (h.transferCsv
            ? btn(
                "resave:" + (state.history.length - 1 - j),
                icon("download") + "Save transfer CSV",
                "soft wide",
              )
            : "") +
          "</article>",
      )
      .join("") || "<p>No files generated yet.</p>"
  }</section>
  <p>PD Warehouse Test · 2.0.2 · ${count(catalogue.length)} catalogue products</p></div>`;
}
async function download(type) {
  modal.close();
  const backup = type === "backup";
  if (
    (type === "counts" || type === "transfers") &&
    stockReviews(state, reference).some((c) => c.blocking)
  )
    return reviews(true);
  const matrix = backup ? null : report(state, type, locations, reference);
  if (type === "transfers" && matrix.length === 1)
    return toast("No completed positive transfers to export.");
  if (type === "counts") {
    const n = ordered.filter(completed).length;
    if (!n) return toast("Complete a bin before exporting counts.");
    if (
      n < ordered.length &&
      !confirm(
        "Export only the " +
          n +
          " completed bins out of " +
          ordered.length +
          "?",
      )
    )
      return;
  }
  const at = now(),
    name =
      "Powerdrive_" +
      (type === "counts" ? "HARMONIQ_" : "") +
      type +
      "_" +
      at.replace(/[:.]/g, "-") +
      (backup ? ".json" : ".csv");
  const contents = backup
    ? JSON.stringify(state)
    : Papa.unparse(matrix) + "\r\n";
  // Capture both files before invoking Android's asynchronous file picker.
  const transfers =
    type === "counts" ? report(state, "transfers", locations, reference) : null;
  const transferCsv =
    transfers?.length > 1 ? Papa.unparse(transfers) + "\r\n" : null;
  if (
    !(await saveFile(name, contents, backup ? "application/json" : "text/csv"))
  )
    return toast("Save cancelled.");
  state.history.push({ name, at, by: state.operator });
  if (transferCsv) {
    const entry = {
      name: transferName(at),
      at,
      by: state.operator,
      transferCsv,
    };
    state.history.push(entry);
    persist(state);
    render();
    if (portable)
      return popup(
        "Save the matching transfers",
        "<p>Your counts download has started. Save the transfer CSV too. Process it after importing the matching counts.</p>" +
          btn(
            "resave:" + (state.history.length - 1),
            icon("download") + "Save transfer CSV",
            "primary wide",
          ),
      );
    return saveTransfers(entry);
  }
  persist(state);
  render();
  toast("Generated " + name);
}
function transferName(at) {
  return "Powerdrive_transfers_" + at.replace(/[:.]/g, "-") + ".csv";
}
async function saveTransfers(entry) {
  modal.close();
  try {
    if (await saveFile(transferName(entry.at), entry.transferCsv, "text/csv"))
      return toast(
        "Generated transfer CSV. Process it after the matching counts.",
      );
  } catch {
    // A cancelled or failed second save must not lose the matching snapshot.
  }
  popup(
    "Transfer CSV retained",
    "<p>Save the matching transfer CSV from Export history before processing these counts.</p>",
  );
}
async function saveFile(name, contents, mimeType) {
  if (PDNative.isNative)
    return (await PDNative.saveFile({ name, contents, mimeType })).saved;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type: mimeType }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  return true;
}
function replace(s) {
  Object.assign(directory, { text: "", filter: "all", offset: 0, scroll: 0 });
  state = s;
  undo = null;

  area = rack = "";
  persist(state, "all");
  reindex();
  scope();
  modal.close();
  if (state.activeBin && bins.has(state.activeBin)) openBin(state.activeBin);
  else go(state.rows.length && navigable.length ? "warehouse" : "settings");
}
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    popup("Reading file…", "");
    if (mode === "restore") {
      const s = restore(JSON.parse(await file.text()), binCodes, families);
      importPlan = () => replace(s);
      popup(
        "Restore session",
        "<p>" +
          count(s.rows.length) +
          " lines · " +
          group(s.rows).size +
          " bins. This replaces all current work.</p>" +
          btn("apply", "Replace session", "primary wide"),
      );
      return;
    }
    const grid = /\.xlsx$/i.test(file.name)
      ? await readXlsxFile(file, { trim: true })
      : parseCSV(await file.text());
    const { rows: input, errors } = preview(grid);
    const rows = input.filter(nonzero);
    if (!rows.length && !errors.length)
      errors.push("No non-zero stock lines to import.");
    const adding = mode === "assign";
    const defaults = fresh();
    const selection = {
      countAreas: state.countAreas || defaults.countAreas,
      onlyBins: state.onlyBins || [],
    };
    const partition = countingScope({ ...selection, rows }, families);
    const existing = new Set(state.rows.map(identity));
    const extra = rows.filter((r) => !existing.has(identity(r))).length;
    importPlan = () => {
      if (errors.length) return;
      const s = adding
        ? state
        : {
            ...defaults,
            ...selection,
            operator: state.operator,
            history: state.history,
          };
      if (adding) merge(s, rows);
      else s.rows = rows;
      s.filename =
        adding && s.filename ? s.filename + " + " + file.name : file.name;
      importSearchCodes(s, input);
      s.importedAt = now();
      replace(s);
    };
    popup(
      "Import preview",
      `<p>${esc(file.name)}</p><h3>${count(rows.length)} products · ${count(group(rows).size)} bins</h3>
    <p>${count(input.length - rows.length)} zero lines excluded · ${count(partition.active.length)} counting lines · ${count(partition.reference.size)} backroom lines</p>
    ${!partition.active.length && partition.reference.size ? '<p class="review-note">No bins are visible with the current selection. Choose counting locations in Settings after import.</p>' : ""}
    <p>${errors.length} validation errors</p>${errors
      .slice(0, 20)
      .map((e) => "<small>" + esc(e) + "</small>")
      .join("")}
    ${
      errors.length
        ? ""
        : `<p>${adding ? extra + " new lines. Existing results are kept." : "This replaces the current stocktake and count audit."}</p>
    ${btn("apply", adding ? "Merge assignment" : "Replace stocktake", "primary wide")}`
    }`,
    );
  } catch (err) {
    popup("File could not be loaded", "<p>" + esc(err.message) + "</p>");
  }
};
function findBin(code) {
  const b = key(code);
  if (bins.has(b)) return b;
  const full = "1/" + short(b);
  if (bins.has(full)) return full;
  if (
    !isShelfCode(b) ||
    !byArea.get(areaOf({ bin: full })) ||
    state.rows.some((r) => short(r.bin) === short(b))
  )
    return null;
  const allowed = state.onlyBins?.length
    ? state.onlyBins.includes(full)
    : (state.countAreas ?? areas).includes(areaOf({ bin: full }));
  return allowed ? full : null;
}
async function scan() {
  if (PDNative.isNative) {
    try {
      const value = await PDNative.scanLocation((code) => !!findBin(code));
      if (value) openBin(findBin(value));
      return;
    } catch (err) {
      if (err.code === "CAMERA_PERMISSION")
        $("cameraSettingsBtn").hidden = false;
      toast(err.message);
    }
  }
  popup(
    "Find bin",
    '<input id="code" placeholder="Scan or type a bin code">' +
      btn("find", "Open bin", "primary wide"),
  );
  $("code").focus();
}
function back() {
  if (modal.open) {
    modal.close();
    return true;
  }
  if (page === "count") {
    if (fromProducts) go("directory");
    else showRack(rack, true);
    return true;
  }
  if (page !== "warehouse") {
    go("warehouse");
    return true;
  }
  return false;
}
window.stockBack = back;
document.addEventListener("click", async (e) => {
  const target = e.target.closest("[data-act]");
  if (!target) return;
  const [act, ...rest] = target.dataset.act.split(":"),
    arg = rest.join(":"),
    i = Number(arg);
  try {
    if (["warehouse", "directory", "count", "settings"].includes(act)) go(act);
    if (act === "portable" && portable) {
      const name =
        "Powerdrive_Stocktake_" + now().replace(/[:.]/g, "-") + ".html";
      await saveFile(name, portable.copyPage(state), "text/html;charset=utf-8");
      toast("Portable copy requested. Check Downloads before closing.");
    }
    if (act === "locate") locate(state.rows[i]);
    if (act === "foundAt") foundAt(i);
    if (act === "directoryFilter" || act === "productPage") {
      if (act === "directoryFilter") {
        directory.filter = arg;
        directory.offset = 0;
      } else directory.offset += i * pageSize;
      directory.scroll = 0;
      go("directory");
    }
    if (act === "operator") operator();
    if (act === "close") modal.close();
    if (act === "areas") popup("Stocktake areas", areaMenu());
    if (act === "area") chooseArea(arg);
    if (act === "rack" || act === "visit") showRack(arg);
    if (act === "returnRack") showRack(rack, true);
    if (act === "pan") {
      const grid = $("shelves");
      const width =
        grid.querySelector(".rail b").offsetWidth + (innerWidth < 780 ? 4 : 7);
      const step = Math.max(1, Math.floor((grid.clientWidth - 40) / width));
      grid.scrollBy({
        left: i * step * width,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
    if (act === "bay") {
      bay = arg;
      render();
      document
        .querySelector(".bays .current")
        ?.scrollIntoView({ block: "nearest", inline: "center" });
    }
    if (act === "outstanding") {
      const on = $("shelves").classList.toggle("open-only");
      target.setAttribute("aria-pressed", String(on));
      for (const t of $("shelves").querySelectorAll(".finished"))
        t.disabled = on;
    }
    if (act === "bin") openBin(arg, () => animateBin(target.dataset.direction));
    if (act === "scan") await scan();
    if (act === "find") openBin(findBin($("code").value));
    if (act === "undo") reverse();
    if (
      act === "reopen" &&
      confirm(
        "Reopen this bin for corrections? Complete it again before exporting.",
      )
    ) {
      delete state.completed[state.activeBin];
      undo = null;

      audit("Reopen");
      persist(state);
      render();
    }
    if (act === "complete" || act === "empty") finish(act === "empty");
    if (act === "clear") edit(i, "");
    if (act === "move") chooseDestination(i);
    if (act === "moves") showTransfers();
    if (act === "resave") await saveTransfers(state.history[i]);
    if (act === "note") {
      const notes = $("note" + i);
      notes.hidden = !notes.hidden;
      target.setAttribute("aria-expanded", String(!notes.hidden));
      if (!notes.hidden) notes.scrollIntoView({ block: "center" });
      else target.classList.toggle("has-note", !!state.rows[i].note);
    }
    if (
      act === "remove" &&
      state.rows[i]?.extra &&
      confirm("Remove this unexpected product?")
    ) {
      audit("Remove unexpected", state.rows[i]);
      state.rows.splice(i, 1);
      undo = null;
      persist(state, "all");
      reindex();
      if (!bins.has(state.activeBin)) {
        state.activeBin = "";
        persist(state);
        go("warehouse");
      } else render();
    }
    if (act === "add") {
      popup(
        "Add product",
        "<p>Adding inventory to bin <b>" +
          esc(label(state.activeBin)) +
          '</b></p><label class="search">' +
          icon("search") +
          '<input id="term" placeholder="Product code or description"></label><div id="results"></div>',
      );
      $("term").focus();
      searchProducts();
    }
    if (act === "locations") chooseLocations();
    if (act === "reviews") reviews();
    if (act === "existing") {
      modal.close();
      $("q" + i).focus();
    }
    if (act === "pick") pick(i);
    if (act === "more") results(i);
    if (["counts", "transfers", "exceptions", "audit", "backup"].includes(act))
      await download(act);
    if (["import", "assign", "restore"].includes(act)) {
      mode = act;
      $("file").value = "";
      $("file").accept = act === "restore" ? ".json" : ".xlsx,.csv";
      $("file").click();
    }
    if (act === "apply") importPlan();
    if (
      act === "reset" &&
      confirm(
        "Clear all bins, counts, operator and history? Back up first. This cannot be undone.",
      )
    )
      replace(fresh());
  } catch (err) {
    toast(err.message);
  }
});
document.addEventListener("focusout", (e) => {
  if (e.target.matches(".qty") && undo) undo.typing = null;
});
document.addEventListener("input", (e) => {
  const t = e.target,
    d = t.dataset;
  if (t.id === "productSearch") {
    directory.text = t.value;
    directory.offset = directory.scroll = 0;
    window.scrollTo(0, 0);
    showProducts();
  }
  if (t.id === "term") searchProducts();
  if (t.id === "name") t.setCustomValidity("");
  if (t.matches(".qty")) edit(+d.i, t.value, true);
  if (d.note) {
    const i = Number(d.note),
      r = state.rows[i];
    r.note = t.value;
    audit("Note", r);
    persist(state, [i]);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const t = e.target;
  if (t.matches(".rack"))
    t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  if (t.id === "productSearch") {
    e.preventDefault();
    const buttons = $("productList").querySelectorAll(".destination");
    if (
      buttons.length === 1 &&
      $("productList").querySelectorAll("article").length === 1
    )
      buttons[0].click();
    else t.blur();
  }
  if (t.id === "term" && matches.length) pick(matches[0]);
  if (t.id === "code") openBin(findBin(t.value));
  if (t.id === "name") $("apply").click();

  if (t.matches(".qty:not([readonly])")) {
    e.preventDefault();
    if (!valid(t.value))
      return toast("Enter a quantity, including 0 for no stock.");
    const next = t.closest("article").nextElementSibling?.querySelector(".qty");
    if (next) focusProduct(next);
    else document.querySelector("[data-act=complete]").focus();
  }
});
async function start() {
  state = await openStore(
    portable ? "pd-offline-" + portable.seed.id : undefined,
  );
  if (state?.countAreas) {
    const selected = normalizeAreas(state.countAreas);
    if (
      selected.some((name, i) => name !== state.countAreas[i]) ||
      selected.length !== state.countAreas.length
    ) {
      state.countAreas = selected;
      persist(state);
    }
  }
  if (!state && portable?.seed.state) {
    state = restore(portable.seed.state, binCodes, families);
    persist(state, "all");
  }
  if (portable) delete portable.seed.state;
  if (!state) {
    const { rows: input, errors } = preview(window.stock);
    const rows = input.filter(nonzero);
    if (errors.length) throw Error(errors[0]);
    state = { ...fresh(), filename: "Powerdrive · HARMONiQ", rows };
    importSearchCodes(state, input);
    persist(state, "all");
  }
  window.stock = null;
  reindex();
  scope();
  if (state.activeBin && bins.has(state.activeBin)) openBin(state.activeBin);
  else go(state.rows.length && navigable.length ? "warehouse" : "settings");
}
(portable ? portable.run(start) : start()).catch(
  (err) =>
    ($("app").textContent = "Could not open local session. " + err.message),
);
