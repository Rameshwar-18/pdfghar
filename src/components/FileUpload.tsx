import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, File } from "lucide-react";
import { cn } from "@/lib/utils";

interface FileUploadProps {
  onFilesSelected: (files: File[]) => void;
  acceptedFileTypes?: Record<string, string[]>;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
}

export const FileUpload = ({ 
  onFilesSelected, 
  acceptedFileTypes,
  accept,
  multiple = true,
  maxFiles = 10
}: FileUploadProps) => {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    onFilesSelected(acceptedFiles);
  }, [onFilesSelected]);

  // Convert accept string to proper fileTypes format
  const getFileTypes = () => {
    if (acceptedFileTypes) return acceptedFileTypes;
    
    if (accept) {
      // Handle different accept formats
      if (accept.includes('application/pdf')) {
        return { 'application/pdf': ['.pdf'] };
      } else if (accept.includes('.docx')) {
        return { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/msword': ['.doc'] };
      } else if (accept.includes('.pptx')) {
        return { 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'], 'application/vnd.ms-powerpoint': ['.ppt'] };
      } else if (accept.includes('.xlsx')) {
        return { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'], 'application/vnd.ms-excel': ['.xls'] };
      } else if (accept.includes('image/jpeg')) {
        return { 'image/jpeg': ['.jpg', '.jpeg'] };
      } else if (accept.includes('.html')) {
        return { 'text/html': ['.html', '.htm'] };
      }
    }
    
    // Default to PDF
    return { 'application/pdf': ['.pdf'] };
  };

  const fileTypes = getFileTypes();

  const { getRootProps, getInputProps, isDragActive, acceptedFiles } = useDropzone({
    onDrop,
    accept: fileTypes,
    multiple,
    maxFiles
  });

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={cn(
          "border-2 border-dashed rounded-lg p-6 md:p-12 text-center cursor-pointer transition-smooth",
          "hover:border-primary hover:bg-primary/5",
          isDragActive ? "border-primary bg-primary/10 scale-[1.02]" : "border-border"
        )}
      >
        <input {...getInputProps({ accept: accept || 'application/pdf' })} />
        <div className="flex flex-col items-center gap-4">
          <div className="p-4 rounded-full bg-primary/10">
            {isDragActive ? (
              <File className="h-12 w-12 text-primary animate-bounce" />
            ) : (
              <Upload className="h-12 w-12 text-primary" />
            )}
          </div>
          {isDragActive ? (
            <p className="text-xl font-medium text-primary">Drop your files here</p>
          ) : (
            <>
              <div>
                <p className="text-xl font-medium mb-2">
                  Click to upload or drag and drop
                </p>
                <p className="text-sm text-muted-foreground">
                  {accept?.includes('.docx') ? 'Word documents (.docx, .doc)' :
                   accept?.includes('.pptx') ? 'PowerPoint files (.pptx, .ppt)' :
                   accept?.includes('.xlsx') ? 'Excel files (.xlsx, .xls)' :
                   accept?.includes('image/jpeg') ? 'Image files (.jpg, .jpeg)' :
                   accept?.includes('.html') ? 'HTML files (.html, .htm)' :
                   'PDF files only'} • Up to {maxFiles} files • Max 10MB each
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      
      {acceptedFiles.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="font-medium text-sm text-muted-foreground">Selected files:</p>
          {acceptedFiles.map((file, index) => (
            <div
              key={index}
              className="flex items-center gap-2 p-3 rounded-lg bg-secondary text-sm"
            >
              <File className="h-4 w-4 text-primary" />
              <span className="flex-1 truncate">{file.name}</span>
              <span className="text-muted-foreground">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
