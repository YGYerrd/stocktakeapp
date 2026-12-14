import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("dist", { recursive: true });
for (const path of [
  "Powerdrive_Logo.svg",
  "index.html",
  "native.js",
  "native.css",
  "style.css",
])
  copyFileSync(path, "dist/" + path);
copyFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "dist/inter.woff2",
);
copyFileSync(
  "node_modules/@fontsource-variable/inter/LICENSE",
  "dist/Inter-LICENSE.txt",
);
await build({
  entryPoints: ["app.js"],
  bundle: true,
  minify: true,
  outfile: "dist/app.js",
  target: "chrome95",
  legalComments: "eof",
});
