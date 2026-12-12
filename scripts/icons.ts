/**
 * npm run icons
 *
 * Builds the raster icons from the BMV monogram in src/app/icon.svg (the
 * source of truth): favicon.ico with 16, 32 and 48 px (browsers and crawlers
 * that ask for /favicon.ico; Google wants a multiple of 48) and
 * apple-icon.png at 180 px, a full square because iOS rounds the corners
 * itself. Run it again after changing icon.svg.
 */
import { readFile, writeFile } from "node:fs/promises";

import sharp from "sharp";

const SOURCE = "src/app/icon.svg";
const VIEWBOX = 64;

/** Renders at 4x and scales down, for smooth edges at favicon sizes. */
async function png(svg: string, size: number): Promise<Buffer> {
  const density = (72 * size * 4) / VIEWBOX;
  return sharp(Buffer.from(svg), { density })
    .resize(size, size, { kernel: "lanczos3" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** An .ico file whose entries are PNGs (supported since Windows Vista and by every browser). */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt8(0, entry + 2);
    header.writeUInt8(0, entry + 3);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

async function main() {
  const svg = await readFile(SOURCE, "utf8");
  if (!/rx="13"/.test(svg)) throw new Error(`${SOURCE}: expected the tile's rx="13".`);
  const sizes = [16, 32, 48];
  const images = await Promise.all(
    sizes.map(async (size) => ({ size, data: await png(svg, size) })),
  );
  await writeFile("src/app/favicon.ico", ico(images));
  // Home screen icon: full square and the letters at 80%, so the rounded mask leaves a margin.
  const appleSvg = svg
    .replace('rx="13"', 'rx="0"')
    .replace(
      /<path [^>]*\/>/,
      (path) => `<g transform="translate(32 32) scale(.8) translate(-32 -32)">${path}</g>`,
    );
  await writeFile("src/app/apple-icon.png", await png(appleSvg, 180));
  console.log("src/app/favicon.ico (16, 32, 48 px) e src/app/apple-icon.png (180 px) gerados.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
