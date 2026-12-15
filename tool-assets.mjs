import sharp from "sharp";
import { mkdir, copyFile } from "node:fs/promises";
export async function prepareAssets(dir) {
  await mkdir(dir, { recursive: true });
  await sharp("public/brand-logo.png")
    .resize(516)
    .webp({ quality: 90 })
    .toFile(dir + "/brand.webp");
  await sharp("public/Logo.jpg")
    .resize(192, 192, { fit: "contain", background: "#fff" })
    .png()
    .toFile(dir + "/icon.png");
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
