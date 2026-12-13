import type { FileRejection } from "react-dropzone";
import { toast } from "@/hooks/use-toast";

function uploadLimit(mb: number) {
  return {
    label: mb + " MB",
    options: {
      maxSize: mb * 1024 * 1024,
      onDropRejected: (files: FileRejection[]) => onFilesRejected(files, mb),
    },
  };
}

export const browserLimit = uploadLimit(50);
export const serverLimit = uploadLimit(25);

// react-dropzone excludes rejected files from the accepted list.
function onFilesRejected(rejections: FileRejection[], mb: number) {
  const rejection = rejections[0];
  if (!rejection) return;
  const code = rejection.errors[0]?.code;
  const description = code === "file-too-large"
    ? "The maximum file size is " + mb + " MB."
    : code === "too-many-files"
      ? "Select fewer files and try again."
      : "This tool does not support that file format.";
  toast({ title: `Cannot add ${rejection.file.name}`, description, variant: "destructive" });
}
