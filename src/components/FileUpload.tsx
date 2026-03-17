import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, File, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface FileUploadProps {
  onFilesSelected: (files: File[]) => void;
  acceptedFileTypes?: Record<string, string[]>;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  accentColor?: string;
}

export const FileUpload = ({
  onFilesSelected,
  acceptedFileTypes,
  accept,
  multiple = true,
  maxFiles = 10,
  accentColor,
}: FileUploadProps) => {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    onFilesSelected(acceptedFiles);
  }, [onFilesSelected]);

  const getFileTypes = () => {
    if (acceptedFileTypes) return acceptedFileTypes;
    if (accept) {
      if (accept.includes('application/pdf')) return { 'application/pdf': ['.pdf'] };
      if (accept.includes('.docx')) return { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/msword': ['.doc'] };
      if (accept.includes('.pptx')) return { 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'], 'application/vnd.ms-powerpoint': ['.ppt'] };
      if (accept.includes('.xlsx')) return { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'], 'application/vnd.ms-excel': ['.xls'] };
      if (accept.includes('image/jpeg')) return { 'image/jpeg': ['.jpg', '.jpeg'] };
      if (accept.includes('.html')) return { 'text/html': ['.html', '.htm'] };
    }
    return { 'application/pdf': ['.pdf'] };
  };

  const { getRootProps, getInputProps, isDragActive, acceptedFiles } = useDropzone({
    onDrop,
    accept: getFileTypes(),
    multiple,
    maxFiles
  });

  const getFileTypeLabel = () => {
    if (accept?.includes('.docx')) return 'Word documents (.docx, .doc)';
    if (accept?.includes('.pptx')) return 'PowerPoint files (.pptx, .ppt)';
    if (accept?.includes('.xlsx')) return 'Excel files (.xlsx, .xls)';
    if (accept?.includes('image/jpeg')) return 'Image files (.jpg, .jpeg)';
    if (accept?.includes('.html')) return 'HTML files (.html, .htm)';
    return 'PDF files only';
  };

  const color = accentColor || 'hsl(217 91% 50%)';

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={cn(
          "relative border-2 border-dashed rounded-2xl p-8 md:p-14 text-center cursor-pointer transition-all duration-200",
          isDragActive
            ? "border-primary bg-primary/5 scale-[1.01]"
            : "border-border hover:border-primary/40 hover:bg-muted/30"
        )}
      >
        <input {...getInputProps({ accept: accept || 'application/pdf' })} />
        <div className="flex flex-col items-center gap-5">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center transition-smooth"
            style={{
              backgroundColor: isDragActive ? color : color + '15',
              color: isDragActive ? 'white' : color,
            }}
          >
            {isDragActive ? (
              <File className="h-8 w-8 animate-bounce" />
            ) : (
              <Upload className="h-8 w-8" />
            )}
          </div>

          {isDragActive ? (
            <p className="text-xl font-semibold text-primary">Drop your files here</p>
          ) : (
            <div>
              <button
                type="button"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-base mb-3 hover:opacity-90 transition-smooth shadow-lg"
                style={{ backgroundColor: color }}
              >
                <Upload className="h-4 w-4" />
                Select Files
              </button>
              <p className="text-muted-foreground text-sm">
                or drag and drop files here
              </p>
              <p className="text-muted-foreground/60 text-xs mt-2">
                {getFileTypeLabel()} · Up to {maxFiles} files · Max 10MB each
              </p>
            </div>
          )}
        </div>
      </div>

      {acceptedFiles.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="font-medium text-sm text-muted-foreground">Selected files:</p>
          {acceptedFiles.map((file, index) => (
            <div
              key={index}
              className="flex items-center gap-3 p-3 rounded-xl bg-muted/50 border text-sm"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: color + '15', color: color }}
              >
                <File className="h-4 w-4" />
              </div>
              <span className="flex-1 truncate font-medium">{file.name}</span>
              <span className="text-muted-foreground text-xs">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
