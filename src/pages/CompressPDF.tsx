import {startTool} from "@/lib/toolEvents";
import {useHindi} from "@/hindi";
import {ToolGuide} from "@/components/ToolGuide";
import { useTransfer } from "@/hooks/useTransfer";
import { useState } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Download, Upload, File as FileIcon, X, CheckCircle2 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import { usePdfPreview } from "@/hooks/usePdfPreview";
import { serverLimit } from "@/lib/uploads";
import { postFile } from "@/lib/libreofficeApi";
import { downloadFile } from "@/lib/conversionUtils";

type CompressionLevel = "extreme" | "recommended" | "less";

const levels: { key: CompressionLevel; title: string; desc: string; ratio: number }[] = [
  { key: "extreme", title: "EXTREME COMPRESSION", desc: "Less quality, high compression", ratio: 0.30 },
  { key: "recommended", title: "RECOMMENDED COMPRESSION", desc: "Good quality, good compression", ratio: 0.55 },
  { key: "less", title: "LESS COMPRESSION", desc: "High quality, less compression", ratio: 0.78 },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface CompressionResult {
  originalSize: number;
  compressedSize: number;
  savingsPercent: string;
}

const CompressPDF = () => {
  const hi=useHindi();
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<CompressionLevel>("recommended");
  const [goal,setGoal]=useState("");
  const transfer = useTransfer(file);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const { toast } = useToast();

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDropAccepted: ([selected]) => {
      setFile(selected);
      setResult(null);
    },
    ...serverLimit.options,
    disabled: isProcessing,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
  });

  const { thumbnails: [thumbnail], error: previewError } = usePdfPreview(file, 1, 0.5);

  const handleCompress = async () => {
    if (!file) return;
    setIsProcessing(true);
    const finish=startTool(!!goal);
    try {
      if(goal){
        const {signal,update}=transfer.begin()
        update("Fitting pages to the KB limit…")
        const output=await (await import("@/lib/size")).targetPDF([file],Number(goal),true,signal)
        downloadFile(output,"compressed.pdf")
        setResult({originalSize:file.size,compressedSize:output.size,savingsPercent:((1-output.size/file.size)*100).toFixed(1)})
        toast({title:output===file?"Already within the limit":"Target met",description:output.size+" bytes"})
        finish("success");
        return
      }
      const response = await postFile("compress-pdf", file, { level }, transfer.begin());
      const originalSize = parseInt(response.headers.get("X-Original-Size") || "0", 10);
      const compressedSize = parseInt(response.headers.get("X-Compressed-Size") || "0", 10);
      const savings = response.headers.get("X-Savings-Percent") || "0";

      const blob = await response.blob();
      downloadFile(blob, response.headers.get("X-Original-Name") || "compressed.pdf");

      setResult({ originalSize, compressedSize, savingsPercent: savings });
      toast({ title: "Compression complete!", description: `${formatSize(originalSize)} → ${formatSize(compressedSize)} (${savings}% saved)` });
      finish("success");
    } catch (error) {
      const reason = transfer.failed(error);
      finish(reason ? "failed" : "cancelled");
      if (!reason) return;
      toast({ title: "Compression failed", description: reason, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText={transfer.message} onCancel={transfer.cancel} />
      <Header />

      {isDragActive && (
        <div className="fixed inset-0 z-40 bg-primary/5 border-4 border-dashed border-primary flex items-center justify-center">
          <div className="bg-card rounded-2xl p-10 shadow-2xl text-center">
            <Upload className="h-16 w-16 text-primary mx-auto mb-4 animate-bounce" />
            <p className="text-2xl font-bold text-primary">Drop your PDF here</p>
          </div>
        </div>
      )}

      <input aria-label={hi?"इनपुट फ़ाइल":"Choose input file"} {...getInputProps()} />
      {previewError && <p className="text-center text-destructive p-3" role="alert">{previewError}</p>}

      <main className="flex-1 flex flex-col items-center justify-center px-4">
        {!file ? (
          <div className="w-full max-w-2xl text-center py-8 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              {hi?.[0]??"Compress PDF"}
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">{hi?.[1]??"Reduce PDF file size while maintaining quality"}</p>
            <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-3xl px-4 py-8 sm:px-16 sm:py-14 hover:border-primary/40 transition-all max-w-xl mx-auto">
              <div className="flex flex-col items-center gap-4">
                <Upload className="h-6 w-6 text-muted-foreground" />
                <button
                  type="button"
                  onClick={open}
                  className="inline-flex items-center justify-center w-full sm:w-auto sm:min-w-[360px] px-4 sm:px-12 py-4 rounded-lg bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 active:scale-[0.98]"
                >
                  {hi?"फ़ाइल चुनें":"Select PDF files"}
                </button>
                <p className="text-muted-foreground text-sm">or drop PDFs here</p>
                <p className="text-muted-foreground text-xs mt-1">Max file size: {serverLimit.label} per file</p>
                <p className="text-xs text-muted-foreground max-w-sm">Temporary files are deleted after transfer. Abandoned files are cleaned up after one minute.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-4xl py-10 md:py-16">
            <div className="flex flex-col lg:flex-row gap-8">
              {/* Left: File preview */}
              <div className="flex-1">
                <div className="border rounded-xl p-6 bg-card">
                  <div className="flex items-start gap-4">
                    <div className="w-28 h-36 rounded-lg border bg-muted/30 overflow-hidden flex items-center justify-center shrink-0">
                      {thumbnail ? (
                        <img src={thumbnail} alt="PDF preview" className="w-full h-full object-contain" />
                      ) : (
                        <FileIcon className="h-10 w-10 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <p className="font-medium text-foreground text-sm truncate">{file.name}</p>
                      <p className="text-muted-foreground text-xs mt-1">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setFile(null); }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-all shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={open}
                    className="text-primary text-sm font-medium hover:underline mt-4 block"
                  >
                    Replace file
                  </button>
                </div>
              </div>

              {/* Right: Compression levels */}
              <div className="w-full lg:w-80 shrink-0">
                <h3 className="font-bold text-lg text-foreground mb-4">Compression level</h3>
                <div className="space-y-3">
                  {levels.map((l) => {
                    const estimatedSize = file ? file.size * l.ratio : 0;
                    return (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => { setGoal(""); setLevel(l.key); setResult(null); }}
                        className={`w-full text-left px-4 py-3.5 rounded-xl border-2 transition-all ${
                          !goal && level === l.key
                            ? "border-primary bg-primary/5"
                            : "border-transparent bg-muted/40 hover:bg-muted/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className={`text-sm font-bold ${
                              !goal && level === l.key ? "text-primary" : "text-foreground"
                            }`}>
                              {l.title}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">{l.desc}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {file && (
                              <span className={`text-xs font-semibold px-2 py-1 rounded-md ${
                                !goal && level === l.key
                                  ? "bg-primary/10 text-primary"
                                  : "bg-muted text-muted-foreground"
                              }`}>
                                ~{formatSize(estimatedSize)}
                              </span>
                            )}
                            {!goal && level === l.key && (
                              <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 space-y-2">
                  <label className="font-semibold block">Or set a maximum size (KB)
                  <input className="block mt-2 border rounded-lg p-2 w-full" type="number" min="1" placeholder="Optional" value={goal} onChange={e=>{setGoal(e.target.value);setResult(null)}}/>
                  </label>
                  <div className="flex gap-2">{[100,200,500].map(n=><button key={n} type="button" className="border rounded-lg p-2 text-primary" onClick={()=>{setGoal(String(n));setResult(null)}}>{n} KB</button>)}</div>
                  <p className="text-sm">KB mode works locally. When reduction is needed it makes image-only pages. Text selection, forms, links and signatures will be lost. Very small targets may fail.</p>
                </div>
                {result && (
                  <div className="mt-5 p-4 rounded-xl bg-green-500/10 border border-green-500/30">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                      <span className="text-sm font-bold text-green-600 dark:text-green-400">Compressed!</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Original</span>
                      <span className="font-medium text-foreground">{formatSize(result.originalSize)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                      <span>Compressed</span>
                      <span className="font-medium text-green-600 dark:text-green-400">{formatSize(result.compressedSize)}</span>
                    </div>
                    <div className="mt-2 w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full transition-all duration-700"
                        style={{ width: `${100 - parseFloat(result.savingsPercent)}%` }}
                      />
                    </div>
                    <p className="text-xs font-bold text-green-600 dark:text-green-400 mt-1.5 text-center">
                      {result.savingsPercent}% file size reduction
                    </p>
                  </div>
                )}

                <button
                  onClick={handleCompress}
                  disabled={isProcessing}
                  className="w-full mt-5 flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isProcessing ? (
                    "Compressing..."
                  ) : transfer.retry ? "Retry" : (
                    <>
                      <Download className="h-5 w-5" />
                      {hi?.[0]??"Compress PDF"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <ToolGuide/>
    </div>
  );
};

export default CompressPDF;
