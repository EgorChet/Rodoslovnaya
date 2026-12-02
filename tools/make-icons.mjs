// Renders the app icons from one SVG. Run: node tools/make-icons.mjs (needs `sharp` from web/).
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(new URL("../web/package.json", import.meta.url));
const sharp = require("sharp");
const out = new URL("../web/public/", import.meta.url).pathname;

const glyph = (scale) => `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)"><g fill="none" stroke="#fffdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M32 43.5V40M18 40H46M18 40V36M46 40V36M18 28V24M11 24H25M11 24V20M25 24V20M46 28V24M39 24H53M39 24V20M53 24V20"/></g><g fill="#fffdf8"><circle cx="32" cy="48" r="4.5"/><circle cx="18" cy="32" r="4"/><circle cx="46" cy="32" r="4"/><circle cx="11" cy="16" r="4"/><circle cx="25" cy="16" r="4"/><circle cx="39" cy="16" r="4"/><circle cx="53" cy="16" r="4"/></g></g>`;
const svg = (rx, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="#a3431f"/>${glyph(scale)}</svg>`;

const jobs = [
  ["icon-192.png", 192, svg(15, 1)],
  ["icon-512.png", 512, svg(15, 1)],
  ["icon-maskable-512.png", 512, svg(0, 0.7)],
  ["apple-touch-icon.png", 180, svg(0, 0.85)],
];
for (const [name, size, s] of jobs) {
  writeFileSync(out + name, await sharp(Buffer.from(s), { density: 384 }).resize(size, size).png().toBuffer());
  console.log("wrote", name);
}
