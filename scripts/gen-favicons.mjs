// Generate favicons from the SDNV logo PNG.
// Strategy: the logo has a bright red/white/blue American-flag swoosh over
// "SUBLIIME DESIGN" text. At tiny sizes the text is unreadable, so we
// extend the canvas with the brand navy on all sides, downscale the logo
// inside the frame, and let the colors carry the brand recognition.

import sharp from "sharp";
import { mkdirSync, writeFileSync } from "fs";
import { join, dirname } from "path";

const SOURCE = "/tmp/claude-0/-home-claude/049c21b3-e336-5c86-ab84-e1c51c25ceeb/scratchpad/sdnv-logo.png";
const OUT_DIR = "/home/claude/sublime-design-nv/public";
const ICONS_DIR = join(OUT_DIR, "icons");

// Brand colors from the existing codebase
const NAVY = { r: 27, g: 42, b: 107, alpha: 1 }; // #1B2A6B

// Flatten onto navy, trim borders, center on a square with padding.
async function makeSquare(size, padRatio = 0.08) {
  const innerSize = Math.floor(size * (1 - padRatio * 2));
  // Trim the transparent padding around the original logo.
  const trimmed = await sharp(SOURCE)
    .ensureAlpha()
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();
  // Resize the trimmed logo to fit inside innerSize while keeping aspect.
  const inner = await sharp(trimmed)
    .resize(innerSize, innerSize, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .toBuffer();
  // Composite onto navy square
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: NAVY,
    },
  })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toBuffer();
}

async function run() {
  mkdirSync(ICONS_DIR, { recursive: true });

  const sizes = [
    { path: join(ICONS_DIR, "apple-touch-icon.png"), size: 180 },
    { path: join(ICONS_DIR, "icon-192.png"), size: 192 },
    { path: join(ICONS_DIR, "icon-512.png"), size: 512 },
    // Maskable needs extra padding for the circular crop
    { path: join(ICONS_DIR, "icon-512-maskable.png"), size: 512, padRatio: 0.18 },
    { path: join(OUT_DIR, "favicon-32.png"), size: 32 },
    { path: join(OUT_DIR, "favicon-16.png"), size: 16 },
  ];

  for (const spec of sizes) {
    const buf = await makeSquare(spec.size, spec.padRatio ?? 0.08);
    writeFileSync(spec.path, buf);
    console.log(`wrote ${spec.path}`);
  }

  // Also build a navy-background SVG favicon with a trimmed logo bitmap
  // embedded as base64 so it scales cleanly. ~15-25kb.
  const sized64 = await makeSquare(256, 0.08);
  const b64 = sized64.toString("base64");
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <image href="data:image/png;base64,${b64}" width="256" height="256" />
</svg>`;
  writeFileSync(join(OUT_DIR, "favicon.svg"), svg);
  console.log(`wrote ${join(OUT_DIR, "favicon.svg")} (${(svg.length / 1024).toFixed(1)} kb)`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
