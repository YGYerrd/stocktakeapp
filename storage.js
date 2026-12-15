// One transaction per edit, so a quantity and its audit event survive together.
let db,
  logged = 0,
  pending = 0,
  failed = false;
export async function openStore(name = "powerdrive-warehouse") {
  if (window.portable) {
    window.addEventListener("beforeunload", (event) => {
      if (!pending && !failed) return;
      event.preventDefault();
      event.returnValue = true;
    });
  }
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    for (const name of ["meta", "rows", "audit"])
      req.result.createObjectStore(name);
  };
  db = await new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(["meta", "rows", "audit"]);
  const meta = tx.objectStore("meta").get(0),
    rows = tx.objectStore("rows").getAll(),
    audit = tx.objectStore("audit").getAll();
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
  logged = audit.result.length;
  return (
    meta.result && { ...meta.result, rows: rows.result, audit: audit.result }
  );
}
export function persist(state, changes = []) {
  const { rows, audit, ...meta } = state;
  pending++;
  const status = () => {
    const el = document.getElementById("status");
    if (el)
      el.textContent = failed
        ? "Save failed"
        : pending
          ? "Saving…"
          : "Saved offline";
  };
  status();
  const tx = db.transaction(["meta", "rows", "audit"], "readwrite");
  const records = tx.objectStore("rows"),
    events = tx.objectStore("audit");
  if (changes === "all") {
    records.clear();
    events.clear();
    logged = 0;
    rows.forEach((r, i) => records.put(r, i));
  } else
    for (const i of changes) {
      if (rows[i]) records.put(rows[i], i);
      else records.delete(i);
    }
  for (; logged < audit.length; logged++) events.put(audit[logged], logged);
  tx.objectStore("meta").put(meta, 0);
  tx.oncomplete = () => {
    pending--;
    status();
  };
  tx.onabort = () => {
    failed = true;
    status();
    const alert = document.getElementById("failure");
    alert.hidden = false;
    alert.textContent =
      "Storage failed. Back up this session in Settings before closing.";
  };
}
