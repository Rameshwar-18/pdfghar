import {MergeOrder} from "@/components/MergeOrder";
import {startTool} from "@/lib/toolEvents";
import {useHindi} from "@/hindi";
import {ToolGuide} from "@/components/ToolGuide";
import { useTransfer } from "@/hooks/useTransfer";
import { useState, useCallback } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Download, Upload, File as FileIcon, X } from "lucide-react";
import { useDropzone, type Accept } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import { convertJPGToPDF, convertPDFToJPG, downloadFile, downloadMultipleFiles } from "@/lib/conversionUtils";
import { browserLimit, serverLimit } from "@/lib/uploads";
import { convertWithLibreOffice, type ConversionType } from "@/lib/libreofficeApi";
import type { PdfOperation } from "@/lib/pdfOperations";

interface ConversionToolProps {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
  pdfOperation?: PdfOperation;
  actionLabel?: string;
  rotateFiles?:boolean;
}

const ConversionTool = ({ title, description, inputFormat, outputFormat, pdfOperation, actionLabel, rotateFiles }: ConversionToolProps) => {
  const hi=useHindi();
  const [turns,setTurns]=useState<number[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState("");
  const [goal,setGoal]=useState("");
  const transfer = useTransfer(files);
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const getAcceptTypes = (format: string) => {
    if (format.includes('pdf')) return 'application/pdf';
    if (format.includes('docx') || format.includes('word')) return '.docx,.doc';
    if (format.includes('pptx') || format.includes('powerpoint')) return '.pptx,.ppt';
    if (format.includes('xlsx') || format.includes('excel')) return '.xlsx,.xls';
    if (format.includes('jpg') || format.includes('jpeg')) return 'image/jpeg,image/jpg';
    if (format.includes('html')) return '.html,.htm';
    return format;
  };

  const getFileTypesMap = (): Accept => {
    const accept = getAcceptTypes(inputFormat);
    if (accept.includes('application/pdf')) return { 'application/pdf': ['.pdf'] };
    if (accept.includes('.docx')) return { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/msword': ['.doc'] };
    if (accept.includes('.pptx')) return { 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'], 'application/vnd.ms-powerpoint': ['.ppt'] };
    if (accept.includes('.xlsx')) return { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'], 'application/vnd.ms-excel': ['.xls'] };
    if (accept.includes('image/jpeg')) return { 'image/jpeg': ['.jpg', '.jpeg'] };
    if (accept.includes('.html')) return { 'text/html': ['.html', '.htm'] };
    return { 'application/pdf': ['.pdf'] };
  };

  const isMultiple = inputFormat.includes('jpg') || inputFormat.includes('jpeg') || pdfOperation === 'merge';

  const maxFiles = pdfOperation === 'merge' ? 50 : isMultiple ? 10 : 1;
  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (!acceptedFiles.length) return;
    if (isMultiple && files.length + acceptedFiles.length > maxFiles) {
      toast({ title: "Too many files", description: `Select up to ${maxFiles} files.`, variant: "destructive" });
      return;
    }
    setPassword("");
    if(rotateFiles)setTurns(prev=>[...prev,...acceptedFiles.map(()=>0)]);
    setFiles(prev => isMultiple ? [...prev, ...acceptedFiles] : acceptedFiles);
  }, [files.length, isMultiple, maxFiles, toast,rotateFiles]);

  const getFileTypeLabel = () => {
    if (inputFormat.includes('docx') || inputFormat.includes('word')) return 'Word';
    if (inputFormat.includes('pptx') || inputFormat.includes('powerpoint')) return 'PowerPoint';
    if (inputFormat.includes('xlsx') || inputFormat.includes('excel')) return 'Excel';
    if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) return 'JPG';
    if (inputFormat.includes('html')) return 'HTML';
    return 'PDF';
  };

  const getConversionType = (): ConversionType | null => {
    if (inputFormat.includes('pdf') && outputFormat === 'DOCX') return 'pdf-to-docx';
    if (inputFormat.includes('pdf') && outputFormat === 'PPTX') return 'pdf-to-pptx';
    if (inputFormat.includes('pdf') && outputFormat === 'XLSX') return 'pdf-to-xlsx';
    if (inputFormat.includes('pdf') && outputFormat === 'PDF/A') return 'pdf-to-pdfa';
    if ((inputFormat.includes('docx') || inputFormat.includes('word')) && outputFormat === 'PDF') {
      const ext = files[0]?.name?.toLowerCase().split('.').pop();
      return ext === 'doc' ? 'doc-to-pdf' : 'docx-to-pdf';
    }
    if ((inputFormat.includes('pptx') || inputFormat.includes('powerpoint')) && outputFormat === 'PDF') {
      const ext = files[0]?.name?.toLowerCase().split('.').pop();
      return ext === 'ppt' ? 'ppt-to-pdf' : 'pptx-to-pdf';
    }
    if ((inputFormat.includes('xlsx') || inputFormat.includes('excel')) && outputFormat === 'PDF') {
      const ext = files[0]?.name?.toLowerCase().split('.').pop();
      return ext === 'xls' ? 'xls-to-pdf' : 'xlsx-to-pdf';
    }
    if (inputFormat.includes('html') && outputFormat === 'PDF') return 'html-to-pdf';
    return null;
  };

  const limit = getConversionType() ? serverLimit : browserLimit;
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: getFileTypesMap(),
    multiple: isMultiple,
    maxFiles,
    disabled: isProcessing,
    ...limit.options,
    noClick: true,
    noKeyboard: true,
  });

  const getSuccessMessage = (): string => {
    if (inputFormat.includes('pdf') && outputFormat === 'DOCX') return 'Converted PDF to Word document (DOCX)';
    if (inputFormat.includes('pdf') && outputFormat === 'PPTX') return 'Converted PDF to PowerPoint (PPTX)';
    if (inputFormat.includes('pdf') && outputFormat === 'XLSX') return 'Converted PDF to Excel (XLSX)';
    if (inputFormat.includes('pdf') && outputFormat === 'PDF/A') return 'Converted PDF to PDF/A';
    if (inputFormat.includes('docx') && outputFormat === 'PDF') return 'Converted Word document to PDF';
    if (inputFormat.includes('pptx') && outputFormat === 'PDF') return 'Converted PowerPoint to PDF';
    if (inputFormat.includes('xlsx') && outputFormat === 'PDF') return 'Converted Excel to PDF';
    if (inputFormat.includes('html') && outputFormat === 'PDF') return 'Converted HTML to PDF';
    return `Converted to ${outputFormat}`;
  };

  const getOutputDisplayName = (): string => {
    switch (outputFormat) {
      case "DOCX":
        return "Word";
      case "PPTX":
        return "PowerPoint";
      case "XLSX":
        return "Excel";
      case "PDF/A":
        return "PDF/A";
      case "JPG":
        return "JPG";
      case "PDF":
        return "PDF";
      default:
        return outputFormat;
    }
  };

  const getProcessingStatusText = (): string => {
    if (pdfOperation === "merge") return "Merging PDFs...";
    if (pdfOperation === "unlock") return "Unlocking PDF...";
    const input = getFileTypeLabel();
    const out = getOutputDisplayName();
    return `Converting ${input} to ${out}...`;
  };

  const handleConversion = async () => {
    if (files.length === 0) {
      toast({ title: "No files selected", description: "Please select files to convert", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    const finish=startTool(!getConversionType());
    try {
      if (pdfOperation) {
        const { executePdfOperation } = await import("@/lib/pdfOperations");
        await executePdfOperation(pdfOperation, files, { password, rotations:turns });
        setPassword("");
        toast({ title: "Success!", description: `${title} completed successfully!` });
        setFiles([]);setTurns([]);
      } else {
        const conversionType = getConversionType();
        if (conversionType) {
          const { blob, fileName } = await convertWithLibreOffice(files[0], conversionType, transfer.begin());
          downloadFile(blob, fileName);
          toast({ title: "Success!", description: getSuccessMessage() });
        } else if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) {
          const pdfBlob = goal?await (await import("@/lib/size")).targetPDF(files,Number(goal),false):await convertJPGToPDF(files);
          downloadFile(pdfBlob, 'converted.pdf');
          toast({ title: "Success!", description: `Converted ${files.length} image(s) to PDF` });
        } else if (inputFormat.includes('pdf') && outputFormat === 'JPG') {
          const imageBlobs = await convertPDFToJPG(files[0]);
          await downloadMultipleFiles(imageBlobs, 'converted');
          toast({ title: "Success!", description: `Converted ${imageBlobs.length} page(s) to JPG` });
        } else {
          throw new Error(`${title} is not supported yet.`);
        }
      }
      finish("success");
    } catch (error) {
      const reason = transfer.failed(error);
      finish(reason ? "failed" : "cancelled");
      if (!reason) return;
      toast({ title: "Operation failed", description: reason, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const canConvert = !!pdfOperation ||
    inputFormat.includes('jpg') || inputFormat.includes('jpeg') ||
    (inputFormat.includes('pdf') && outputFormat === 'JPG') ||
    getConversionType() !== null;

  const hasFiles = files.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText={getConversionType() ? transfer.message : getProcessingStatusText()} onCancel={getConversionType() ? transfer.cancel : undefined} />
      <Header />

      {/* Drag overlay */}
      {isDragActive && (
        <div className="fixed inset-0 z-40 bg-primary/5 border-4 border-dashed border-primary flex items-center justify-center">
          <div className="bg-card rounded-2xl p-10 shadow-2xl text-center">
            <FileIcon className="h-16 w-16 text-primary mx-auto mb-4 animate-bounce" />
            <p className="text-2xl font-bold text-primary">Drop your files here</p>
          </div>
        </div>
      )}

      <input aria-label={hi?"इनपुट फ़ाइल":"Choose input file"} {...getInputProps()} />

      {/* Main content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4">
        {!hasFiles ? (
          /* Upload state - clean centered layout like iLovePDF */
          <div className="w-full max-w-2xl text-center py-8 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              {hi?.[0]??title}
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">
              {hi?.[1]??description}
            </p>

            <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-3xl px-4 py-8 sm:px-16 sm:py-14 hover:border-primary/40 transition-smooth max-w-xl mx-auto">
              <div className="flex flex-col items-center gap-4">
                <Upload className="h-6 w-6 text-muted-foreground" />
                <button
                  type="button"
                  onClick={open}
                  className="inline-flex items-center justify-center w-full sm:w-auto sm:min-w-[360px] px-4 sm:px-12 py-4 rounded-lg bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-smooth shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/25 active:scale-[0.98]"
                >
                  {hi?"फ़ाइल चुनें":<>Select {getFileTypeLabel()} files</>}
                </button>
                <p className="text-muted-foreground text-sm">
                  {hi?"या यहाँ फ़ाइल डालें":<>or drop {getFileTypeLabel()}s here</>}
                </p>
                <p className="text-muted-foreground text-xs mt-1">Max file size: {limit.label} per file</p>
                {getConversionType() && <p className="text-xs text-muted-foreground max-w-sm">Temporary files are deleted after transfer. Abandoned files are cleaned up after one minute.</p>}
              </div>
            </div>
          </div>
        ) : (
          /* Files selected state */
          <div className="w-full max-w-2xl text-center py-8 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              {hi?.[0]??title}
            </h1>

            <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-3xl px-4 py-8 sm:px-16 sm:py-12 max-w-xl mx-auto">
              {/* File list */}
              <div className="space-y-2 mb-4">
                {rotateFiles ? <MergeOrder files={files} turns={turns} change={(next,angles)=>{setFiles(next);setTurns(angles)}} hi={!!hi}/> : files.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <FileIcon className="h-4 w-4 text-primary" />
                    </div>
                    <span className="flex-1 truncate font-medium text-foreground text-sm text-left">{file.name}</span>
                    <span className="text-muted-foreground text-xs shrink-0">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                    <button
                      type="button"
                      aria-label={"Remove file "+(index+1)} onClick={(e) => { e.stopPropagation(); setPassword(""); setFiles(prev => prev.filter((_, i) => i !== index)); }}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-smooth shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add more files */}
              <button
                type="button"
                onClick={open}
                className="text-primary text-sm font-medium hover:underline mb-5 block"
              >
                {hi?(isMultiple?"+ और फ़ाइलें जोड़ें":"फ़ाइल बदलें"):isMultiple ? "+ Add more files" : "Replace file"}
              </button>

              {pdfOperation === "unlock" && (
                <div className="text-left mb-5">
                  <label htmlFor="pdf-password" className="text-sm font-medium">{hi?"PDF पासवर्ड":"PDF password (if required)"}</label>
                  <input id="pdf-password" type="password" autoComplete="off" value={password}
                    onChange={event => setPassword(event.target.value)}
                    className="w-full mt-1 p-2 border rounded-md bg-background" />
                  <p className="text-xs mt-2 text-muted-foreground">
                    This creates an image-only copy on your device. Text selection, links, forms and signatures will be lost.
                  </p>
                </div>
              )}

              {inputFormat.includes("jpg")&&<label className="block mb-4">{hi?"अधिकतम KB (वैकल्पिक)":"Maximum KB for the PDF (optional)"}
                <input type="number" min="1" placeholder="e.g. 200" className="border rounded p-2 w-full" value={goal} onChange={e=>setGoal(e.target.value)}/>
                <small>Smaller targets can reduce detail.</small></label>}
              {/* Convert button */}
              {canConvert ? (
                <button
                  onClick={handleConversion}
                  disabled={isProcessing || (pdfOperation === 'merge' && files.length < 2)}
                  className="w-full flex items-center justify-center gap-2 px-4 sm:px-12 py-4 rounded-lg bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-smooth shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                {isProcessing ? (
                  "Processing..."
                ) : transfer.retry ? "Retry" : (
                  <>
                    <Download className="h-5 w-5" />
                    {hi?"बनाएँ और डाउनलोड करें":actionLabel || `Convert to ${outputFormat}`}
                  </>
                )}
              </button>
            ) : (
              <div className="p-3 bg-muted rounded-lg text-center">
                <p className="text-sm text-muted-foreground">
                  This conversion is not supported yet.
                </p>
              </div>
            )}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <ToolGuide/>
    </div>
  );
};

export default ConversionTool;
