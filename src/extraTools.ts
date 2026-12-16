import { tools } from "./catalog";

export function card(id: string, description: string) {
  const t = tools[id];
  return {
    title: t.name,
    description,
    to: "/" + id,
  };
}
export const extraTools = [
  card("compress-image", "Reduce a JPG or PNG to a target file size in KB."),
  card("passport-photo", "Crop and resize a portrait for an application form."),
  card("resize-signature", "Fit a signature image to a required size and shape."),
  card("remove-pdf-pages", "Delete blank or unwanted pages from your PDF."),
  card("organize-pdf", "Reorder pages and save a new copy of your PDF."),
  card("number-pdf-pages", "Add page numbers starting at a number you choose."),
  card("protect-pdf", "Set a password to protect a copy of your PDF."),
  card("ocr-pdf", "Extract printed English text from scanned PDF pages."),
];
