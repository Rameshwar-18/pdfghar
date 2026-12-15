import {
  ImageDown,
  ScanFace,
  PenLine,
  FileMinus2,
  Layers,
  ListOrdered,
  LockKeyhole,
  ScanText,
  type LucideIcon,
} from "lucide-react";
import { tools } from "./catalog";
function item(id: string, icon: LucideIcon, category: string, color: string) {
  const t = tools[id];
  return {
    title: t.name,
    description: t.description,
    to: "/" + id,
    icon,
    category: [category],
    color,
  };
}
export const extraTools = [
  item("compress-image", ImageDown, "image", "#087e80"),
  item("passport-photo", ScanFace, "image", "#2563eb"),
  item("resize-signature", PenLine, "image", "#7c3aed"),
  item("remove-pdf-pages", FileMinus2, "organize", "#e24739"),
  item("organize-pdf", Layers, "organize", "#0891b2"),
  item("number-pdf-pages", ListOrdered, "organize", "#c65c19"),
  item("protect-pdf", LockKeyhole, "security", "#15803d"),
  item("ocr-pdf", ScanText, "convert", "#1d4ed8"),
];
