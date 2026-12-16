import sharp from "sharp";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
export async function prepareAssets(dir) {
  await mkdir(dir, { recursive: true });
  await sharp("public/brand-logo.png")
    .resize(516)
    .webp({ quality: 90 })
    .toFile(dir + "/brand.webp");
  const icon = await sharp("public/Logo.jpg")
    .resize(192, 192, { fit: "contain", background: "#fff" })
    .png()
    .toBuffer();
  // Browsers and old bookmarks may still request the legacy icon paths.
  await writeFile(dir + "/icon.png", icon);
  await writeFile(dir + "/favicon.png", icon);
  // One PNG image in an ICO directory (6-byte header + 16-byte entry).
  const header = Buffer.from([0, 0, 1, 0, 1, 0, 192, 192, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0]);
  header.writeUInt32LE(icon.length, 14);
  await writeFile(dir + "/favicon.ico", Buffer.concat([header, icon]));
  await mkdir(dir + "/local", { recursive: true });
  for (const [src, file] of Object.entries({
    "@jspawn/qpdf-wasm/qpdf.js": "qpdf.js",
    "@jspawn/qpdf-wasm/qpdf.wasm": "qpdf.wasm",
    "tesseract.js/dist/worker.min.js": "worker.min.js",
    "tesseract.js-core/tesseract-core-lstm.wasm.js": "core.js",
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz":
      "eng.traineddata.gz",
    "@jspawn/qpdf-wasm/LICENSE": "qpdf-license.txt",
    "tesseract.js/LICENSE.md": "tesseract-license.txt",
  }))
    await copyFile("node_modules/" + src, dir + "/local/" + file);
}
if (process.argv[2] === "dev") await prepareAssets("node_modules/.pdfghar");
