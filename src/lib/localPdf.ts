import { renderPdfPages } from "./conversionUtils";

export async function protect(file: File, password: string) {
  if (
    password.length < 8 ||
    new TextEncoder().encode(password).length > 100 ||
    Array.from(password).some((c) => c.charCodeAt(0) < 32)
  )
    throw Error("Use at least 8 characters and at most 100 UTF-8 bytes.");
  const worker = new Worker("/protect-worker.js");
  const message = "Could not protect this PDF. Try an unlocked, valid PDF.";
  const buffer = await file.arrayBuffer();
  try {
    return await new Promise<Blob>((resolve, reject) => {
      worker.onerror = () => reject(Error(message));
      worker.onmessage = ({ data }) =>
        data?.length
          ? resolve(new Blob([data], { type: "application/pdf" }))
          : reject(Error(message));
      worker.postMessage({ buffer, password }, [buffer]);
    });
  } finally {
    worker.terminate();
  }
}

export async function recognise(file: File, update: (s: string) => void) {
  const { createWorker } = await import("tesseract.js");
  const base = location.origin + "/local/";
  const worker = await createWorker("eng", 1, {
    workerPath: base + "worker.min.js",
    corePath: base + "core.js",
    langPath: base.slice(0, -1),
    workerBlobURL: false,
    errorHandler: () =>
      update("Recognition failed. Please reload and try again."),
  });
  try {
    const pages: string[] = [];
    await renderPdfPages(file, "", async (image, _w, _h, total) => {
      update("Reading page " + (pages.length + 1) + " of " + total);
      pages.push((await worker.recognize(image)).data.text);
    });
    if (!pages.join("").trim())
      throw Error("No printed English text found. Try a clearer scan.");
    return new Blob([pages.join("\n\n")], { type: "text/plain" });
  } finally {
    await worker.terminate();
  }
}

export async function editPages(
  file: File,
  id: string,
  list: string,
  start: number,
) {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const count = doc.getPageCount();
  if (id === "number-pdf-pages") {
    doc.getPages().forEach((page, i) => {
      const { x, y, width: w, height: h } = page.getCropBox();
      const angle = ((page.getRotation().angle % 360) + 360) % 360;
      const [left, bottom] =
        angle === 90
          ? [w - 18, h / 2]
          : angle === 180
            ? [w / 2, h - 18]
            : angle === 270
              ? [18, h / 2]
              : [w / 2, 18];
      page.drawText(String(start + i), {
        x: x + left,
        y: y + bottom,
        size: 11,
        rotate: degrees(angle),
      });
    });
  } else {
    const order = list.split(",").map((n) => Number(n.trim()) - 1);
    const chosen = new Set(order);
    if (
      chosen.size !== order.length ||
      order.some((n) => !Number.isInteger(n) || n < 0 || n >= count)
    )
      throw Error("Use distinct page numbers from 1 to " + count + ".");
    const keep =
      id === "organize-pdf"
        ? order
        : doc.getPageIndices().filter((n) => !chosen.has(n));
    if (!keep.length || (id === "organize-pdf" && keep.length !== count))
      throw Error(
        "Keep at least one page. To reorder, list all " +
          count +
          " pages once.",
      );
    const output = await PDFDocument.create();
    for (const page of await output.copyPages(doc, keep)) output.addPage(page);
    return new Blob([new Uint8Array(await output.save())], {
      type: "application/pdf",
    });
  }
  return new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
}
