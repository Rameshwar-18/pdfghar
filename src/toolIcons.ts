import {
  Archive, Droplets, Globe, ImageDown, Layers, ListOrdered, LockKeyhole,
  LockKeyholeOpen, Merge, Mountain, PenLine, RotateCw, ScanFace, ScanText,
  Scissors, Shrink, Trash2, Combine, type LucideIcon,
} from "lucide-react";

export interface DocumentSymbol {
  badge: LucideIcon | "W" | "X" | "P";
  color: string;
  fromPdf?: boolean;
}

const word = { badge: "W", color: "#2683bf" } as const;
const excel = { badge: "X", color: "#19ad5b" } as const;
const powerpoint = { badge: "P", color: "#da5606" } as const;
const image = { badge: Mountain, color: "#a153bb" };

export const toolIcons: Record<string, DocumentSymbol> = {
  "word-to-pdf": word,
  "pdf-to-word": { ...word, fromPdf: true },
  "excel-to-pdf": excel,
  "pdf-to-excel": { ...excel, fromPdf: true },
  "ppt-to-pdf": powerpoint,
  "pdf-to-ppt": { ...powerpoint, fromPdf: true },
  "jpg-to-pdf": image,
  "pdf-to-jpg": { ...image, fromPdf: true },
  "html-to-pdf": { badge: Globe, color: "#087eab" },
  "pdf-to-pdfa": { badge: Archive, color: "#4454c9", fromPdf: true },
  "merge-pdf": { badge: Merge, color: "#099878" },
  "split-pdf": { badge: Scissors, color: "#8453cc" },
  "compress-pdf": { badge: Shrink, color: "#137dcc" },
  "rotate-pdf": { badge: RotateCw, color: "#0099ad" },
  "rotate-and-merge-pdf": { badge: Combine, color: "#4f46e5" },
  "watermark-pdf": { badge: Droplets, color: "#9952b7" },
  "unlock-pdf": { badge: LockKeyholeOpen, color: "#d8760b" },
  "protect-pdf": { badge: LockKeyhole, color: "#087e6a" },
  "remove-pdf-pages": { badge: Trash2, color: "#e03653" },
  "organize-pdf": { badge: Layers, color: "#4759c8" },
  "number-pdf-pages": { badge: ListOrdered, color: "#bc591c" },
  "ocr-pdf": { badge: ScanText, color: "#166bb8", fromPdf: true },
  "compress-image": { badge: ImageDown, color: "#8a51b5" },
  "passport-photo": { badge: ScanFace, color: "#097e9b" },
  "resize-signature": { badge: PenLine, color: "#ce4477" },
};
