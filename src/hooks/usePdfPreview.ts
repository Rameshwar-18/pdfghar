import { useEffect, useState } from "react";
import { type PDFDocumentLoadingTask } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";



export function usePdfPreview(file: File | null, limit: number, scale: number, offset = 0) {
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    setPageCount(0);
  }, [file]);

  useEffect(() => {
    setThumbnails([]);
    setError("");
    if (!file) return;
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;

    async function preview(source: File) {
      try {
        const {getDocument,GlobalWorkerOptions}=await import("pdfjs-dist");
        GlobalWorkerOptions.workerSrc = worker;
        const data = await source.arrayBuffer();
        if (cancelled) return;
        task = getDocument({ data });
        const pdf = await task.promise;
        if (cancelled) return;
        setPageCount(pdf.numPages);
        const thumbs: string[] = [];
        for (let n = offset + 1; n <= Math.min(pdf.numPages, offset + limit); n++) {
          if (cancelled) return;
          const page = await pdf.getPage(n);
          if (cancelled) return;
          const size = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(scale, 640 / Math.max(size.width, size.height)) });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          try {
            await page.render({ canvas, viewport }).promise;
            if (cancelled) return;
            thumbs.push(canvas.toDataURL("image/jpeg", 0.85));
            if (thumbs.length === 1) setThumbnails([...thumbs]);
          } finally {
            page.cleanup();
            canvas.width = canvas.height = 0;
          }
        }
        if (!cancelled) setThumbnails(thumbs);
      } catch {
        if (!cancelled) setError("Cannot preview this PDF. Check that it opens without a password.");
      } finally {
        if (!cancelled) {
          const completed = task;
          task = undefined;
          await completed?.destroy();
        }
      }
    }
    void preview(file);
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [file, limit, scale, offset]);

  return { thumbnails, pageCount, error };
}
