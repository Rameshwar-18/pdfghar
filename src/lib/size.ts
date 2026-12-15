import { renderPdfPages } from "./conversionUtils";

export function bytes(kb: number) {
  if (!Number.isInteger(kb) || kb < 1 || kb > 50000)
    throw Error("Enter a whole size between 1 and 50,000 KB.");
  return kb * 1000;
}

export async function resize(
  source: Blob,
  budget: number,
  width = 0,
  height = 0,
  crop?: number,
) {
  const img = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  try {
    if (
      width &&
      height &&
      (!Number.isInteger(width) ||
        !Number.isInteger(height) ||
        Math.min(width, height) < 1 ||
        Math.max(width, height) > 4096)
    )
      throw Error("Use dimensions between 1 and 4096 pixels.");
    const ctx = canvas.getContext("2d")!;
    let factor = Math.min(1, 4096 / Math.max(img.width, img.height));
    for (let pass = 0; pass < 10; pass++) {
      const w = (canvas.width =
        width || Math.max(1, Math.round(img.width * factor)));
      const h = (canvas.height =
        height || Math.max(1, Math.round(img.height * factor)));
      const scale = (crop === undefined ? Math.min : Math.max)(
        w / img.width,
        h / img.height,
      );
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        img,
        ((w - img.width * scale) * (crop ?? 50)) / 100,
        ((h - img.height * scale) * (crop ?? 50)) / 100,
        img.width * scale,
        img.height * scale,
      );
      const encode = (quality: number) =>
        new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(Error("Image encoding failed."))),
            "image/jpeg",
            quality,
          ),
        );
      let low = 0.34,
        high = 0.96;
      const best = await encode(high);
      if (best.size <= budget) return best;
      let fit = await encode(low);
      if (fit.size <= budget) {
        for (let step = 0; step < 6; step++) {
          const q = (low + high) / 2,
            candidate = await encode(q);
          if (candidate.size <= budget) {
            fit = candidate;
            low = q;
          } else high = q;
        }
        return fit;
      }
      if (width || Math.max(w, h) < 96) break;
      factor *= Math.min(0.83, Math.sqrt(budget / fit.size) * 0.92);
    }
    throw Error(
      "Cannot fit this size. Increase the KB limit or use smaller dimensions.",
    );
  } finally {
    img.close();
    canvas.width = canvas.height = 0;
  }
}

export async function targetPDF(
  files: File[],
  kb: number,
  isPdf: boolean,
  signal?: AbortSignal,
) {
  const limit = bytes(kb);
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  let count = files.length;
  const check = () => {
    signal?.throwIfAborted();
  };
  const add = async (source: Blob, w: number, h: number, total = count) => {
    check();
    count = total;
    const budget = Math.floor((limit - 1200) / count) - 800;
    if (budget < 700) throw Error("Try fewer pages or a larger KB limit.");
    const jpg =
      source.type === "image/jpeg" && source.size <= budget
        ? source
        : await resize(source, budget);
    check();
    const image = await doc.embedJpg(await jpg.arrayBuffer());
    doc
      .addPage([w || image.width, h || image.height])
      .drawImage(image, { width: w || image.width, height: h || image.height });
  };
  if (isPdf) {
    if (files[0].size <= limit) {
      await PDFDocument.load(await files[0].arrayBuffer());
      return files[0];
    }
    await renderPdfPages(files[0], "", add);
  } else for (const file of files) await add(file, 0, 0);
  check();
  const output = new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
  check();
  if (output.size > limit)
    throw Error("This PDF needs a larger KB limit. Try removing pages.");
  return output;
}
