// Renders the app icons from one SVG. Run: node tools/make-icons.mjs (needs `sharp` from web/).
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(new URL("../web/package.json", import.meta.url));
const sharp = require("sharp");
const out = new URL("../web/public/", import.meta.url).pathname;

const glyph = (scale) => `<g transform="translate(32 32) scale(${scale * 1.9}) translate(-12 -12)" fill="none" stroke="#fffdf8" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.8V12M6 12h12M6 12V8.2M18 12V8.2M12 15.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM6 3.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM18 3.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z"/></g>`;
const svg = (rx, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="#a3431f"/>${glyph(scale)}</svg>`;

const jobs = [
  ["icon-192.png", 192, svg(15, 1)],
  ["icon-512.png", 512, svg(15, 1)],
  ["icon-maskable-512.png", 512, svg(0, 0.72)],
  ["apple-touch-icon.png", 180, svg(0, 0.86)],
];
for (const [name, size, s] of jobs) {
  writeFileSync(out + name, await sharp(Buffer.from(s), { density: 384 }).resize(size, size).png().toBuffer());
  console.log("wrote", name);
}
