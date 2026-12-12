import type { FileRejection } from "react-dropzone";
import { toast } from "@/hooks/use-toast";

export const MAX_FILE_SIZE = 25 * 1024 * 1024;

// react-dropzone excludes rejected files from the accepted list.
export function onFilesRejected(rejections: FileRejection[]) {
  const rejection = rejections[0];
  if (!rejection) return;
  const code = rejection.errors[0]?.code;
  const description = code === "file-too-large"
    ? "The maximum file size is 25 MB."
    : code === "too-many-files"
      ? "Select fewer files and try again."
      : "This tool does not support that file format.";
  toast({ title: `Cannot add ${rejection.file.name}`, description, variant: "destructive" });
}
