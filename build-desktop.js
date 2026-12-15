// Build after prepare.py and npm run build. No server or Android plugins required.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) => readFileSync("dist/" + name, "utf8");
const data = (name, mime) =>
  "data:" + mime + ";base64," + readFileSync("dist/" + name).toString("base64");
const logo = data("Powerdrive_Logo.svg", "image/svg+xml");
const font = data("inter.woff2", "font/woff2");
const css =
  read("style.css").replace("url(inter.woff2)", "url(" + font + ")") +
  readFileSync("desktop.css", "utf8");
const script = (js) =>
  "<script>" +
  js
    .replace(/<\/script/gi, (match) => "<\\/" + match.slice(2))
    .replaceAll("<!--", "\\x3c!--") +
  "</script>";
const assets = ["catalogue", "families", "bins", "stock"]
  .map((name) => script(read(name + ".js")))
  .join("\n");
const app = read("app.js").replaceAll("Powerdrive_Logo.svg", logo);
const license = read("Inter-LICENSE.txt").replaceAll("*/", "* /");
const page = read("index.html")
  .replace(
    "<title>Powerdrive | Stocktake</title>",
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<title>Powerdrive | Offline stocktake</title>`,
  )
  .replace('href="Powerdrive_Logo.svg"', 'href="' + logo + '"')
  .replace(
    /    <link rel="stylesheet"[^]*?<\/head>/,
    () => `<style>/* ${license} */\n${css}</style></head>`,
  )
  .replace(
    /    <button id="cameraSettingsBtn"[^]*?<\/body>/,
    () => `
    <script type="application/json" id="portable-session">{"id":"warehouse-v2"}</script>
    ${assets}
    ${script(readFileSync("desktop.js", "utf8"))}
    ${script(app)}
  </body>`,
  );
writeFileSync("dist/Powerdrive_Warehouse_Offline.html", page);
