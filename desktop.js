// This script runs before app.js, while the document still contains its clean initial markup.
window.PDNative = { isNative: false };
window.portable = (() => {
  const node = document.getElementById("portable-session");
  const seed = JSON.parse(node.textContent);
  node.textContent = "";
  const marker = node.outerHTML;
  function copyPage(state) {
    const payload = JSON.stringify({
      id: crypto.randomUUID(),
      state,
    }).replaceAll("<", "\\u003c");
    const start = template.indexOf(marker);
    if (start < 0)
      throw Error("Could not create a copy. Use Backup session in Settings.");
    const offset = start + marker.indexOf(">") + 1;
    return template.slice(0, offset) + payload + template.slice(offset);
  }
  // Capture after the final script is parsed, before rendering any user data.
  let template;
  async function run(start) {
    template = "<!doctype html>\n" + document.documentElement.outerHTML;
    const lockName = "pd-offline-" + seed.id;
    if (!navigator.locks) return start();
    return navigator.locks.request(
      lockName,
      { ifAvailable: true },
      async (lock) => {
        if (!lock)
          throw Error(
            "This stocktake is already open. Close the other tab and refresh this page.",
          );
        await start();
        // Release on document destruction. Prevent competing writers to one session.
        return new Promise(() => {});
      },
    );
  }
  return { seed, run, copyPage };
})();
