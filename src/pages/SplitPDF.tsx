import {startTool} from "@/lib/toolEvents";
import {useHindi} from "@/hindi";
import {ToolGuide} from "@/components/ToolGuide";
import { useTransfer } from "@/hooks/useTransfer";
import { useState, useEffect } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Upload, Scissors, Plus, Trash2, X, File as FileIcon, Loader2 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import { usePdfPreview } from "@/hooks/usePdfPreview";
import { serverLimit } from "@/lib/uploads";
import { postFile } from "@/lib/libreofficeApi";
import { downloadFile } from "@/lib/conversionUtils";

type SplitMode = "range" | "pages";
type RangeMode = "custom" | "fixed";

interface PageRange {
  from: number;
  to: number;
}

const SplitPDF = () => {
  const hi=useHindi();
  const [file, setFile] = useState<File | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>("range");
  const [rangeMode, setRangeMode] = useState<RangeMode>("custom");
  const [ranges, setRanges] = useState<PageRange[]>([{ from: 1, to: 1 }]);
  const [fixedSize, setFixedSize] = useState(1);
  const [mergeRanges, setMergeRanges] = useState(false);
  const transfer = useTransfer(file);
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDropAccepted: ([selected]) => {
      setFile(selected);
      setOffset(0);
      setMergeRanges(false);
    },
    ...serverLimit.options,
    disabled: isProcessing,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
  });

  const [offset, setOffset] = useState(0);
  const { thumbnails, pageCount, error: previewError } = usePdfPreview(file, 20, 0.3, offset);
  useEffect(() => {
    setRanges([{ from: 1, to: pageCount || 1 }]);
  }, [file, pageCount]);

  const getFinalRanges = (): PageRange[] => {
    if (splitMode === "pages") {
      return Array.from({ length: pageCount }, (_, i) => ({ from: i + 1, to: i + 1 }));
    }
    if (rangeMode === "fixed") {
      const r: PageRange[] = [];
      for (let i = 1; i <= pageCount; i += fixedSize) {
        r.push({ from: i, to: Math.min(i + fixedSize - 1, pageCount) });
      }
      return r;
    }
    return ranges;
  };

  const addRange = () => {
    setRanges(prev => [...prev, { from: 1, to: pageCount || 1 }]);
  };

  const removeRange = (index: number) => {
    setRanges(prev => prev.filter((_, i) => i !== index));
  };

  const updateRange = (index: number, field: "from" | "to", value: number) => {
    setRanges(prev => prev.map((r, i) =>
      i === index ? { ...r, [field]: Math.max(1, Math.min(value, pageCount || 1)) } : r
    ));
  };

  const handleSplit = async () => {
    if (!file) return;
    const finalRanges = getFinalRanges();
    if (!finalRanges.length) {
      toast({ title: "No ranges", description: "Please add at least one page range.", variant: "destructive" });
      return;
    }

    if (!pageCount || finalRanges.some(r => r.from < 1 || r.from > r.to || r.to > pageCount)) {
      toast({ title: "Invalid page range", description: "Check the first and last page of each range.", variant: "destructive" });
      return;
    }
    const merge = splitMode === "range" && rangeMode === "custom" && mergeRanges && finalRanges.length > 1;
    setIsProcessing(true);
    const finish=startTool();
    try {
      const response = await postFile("split-pdf", file, {
        ranges: JSON.stringify(finalRanges), mergeRanges: String(merge),
      }, transfer.begin());
      const blob = await response.blob();
      downloadFile(blob, response.headers.get("X-Original-Name") || (blob.type === "application/zip" ? "split.zip" : "split.pdf"));
      toast({ title: "Split complete!", description: `Created ${merge ? 1 : finalRanges.length} PDF file(s).` });
      finish("success");
    } catch (error) {
      const reason = transfer.failed(error);
      finish(reason ? "failed" : "cancelled");
      if (!reason) return;
      toast({ title: "Split failed", description: reason, variant: "destructive" });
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

      <main className="flex-1 flex flex-col items-center justify-center px-4">
        {!file ? (
          <div className="w-full max-w-2xl text-center py-8 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              {hi?.[0]??"Split PDF"}
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">{hi?.[1]??"Split a PDF document into multiple files"}</p>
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
          <div className="w-full max-w-5xl py-8 md:py-12">
            {/* Range label */}
            {splitMode === "range" && rangeMode === "custom" && (
              <div className="text-center mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Range {ranges.length > 1 ? `1-${ranges.length}` : "1"}
                </p>
              </div>
            )}

            <div className="flex flex-col lg:flex-row gap-8">
              {/* Left: Page thumbnails */}
              <div className="flex-1 min-w-0">
                <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-6">
                  {pageCount > 20 && (
                    <div className="flex items-center justify-between pb-4 text-sm">
                      <button disabled={!offset} className="text-primary disabled:opacity-50" onClick={() => setOffset(offset - 20)}>Previous</button>
                      <span>{offset + 1}–{Math.min(pageCount, offset + 20)} of {pageCount}</span>
                      <button disabled={offset + 20 >= pageCount} className="text-primary disabled:opacity-50" onClick={() => setOffset(offset + 20)}>Next</button>
                    </div>
                  )}
                  {previewError ? <p role="alert">{previewError}</p> : thumbnails.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                      {thumbnails.map((thumb, i) => {
                        const pageNum = offset + i + 1;
                        const isHighlighted = splitMode === "pages" || rangeMode === "fixed" || ranges.some(r => pageNum >= r.from && pageNum <= r.to);
                        return (
                          <div key={i} className="flex flex-col items-center gap-1.5">
                            <div
                              className={`rounded-lg border-2 overflow-hidden shadow-sm transition-all ${
                                isHighlighted
                                  ? "border-primary ring-2 ring-primary/20"
                                  : "border-gray-200 dark:border-gray-700 opacity-50"
                              }`}
                            >
                              <img
                                src={thumb}
                                alt={`Page ${pageNum}`}
                                className="w-full h-auto"
                              />
                            </div>
                            <span className={`text-xs font-medium ${
                              isHighlighted ? "text-foreground" : "text-muted-foreground"
                            }`}>
                              {pageNum}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-16">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      <span className="ml-3 text-muted-foreground">Loading pages...</span>
                    </div>
                  )}
                </div>

                {/* File info */}
                <div className="flex items-center gap-3 mt-4 px-1">
                  <FileIcon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground truncate">{file.name}</span>
                  <span className="text-xs text-muted-foreground">({pageCount} pages)</span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setFile(null); }}
                    className="ml-auto text-muted-foreground hover:text-red-500 transition-all"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Right: Split options */}
              <div className="w-full lg:w-80 shrink-0">
                <h3 className="font-bold text-xl text-foreground mb-5">Split</h3>

                {/* Split mode tabs */}
                <div className="flex rounded-xl border overflow-hidden mb-5">
                  {(["range", "pages"] as SplitMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSplitMode(mode)}
                      className={`flex-1 py-3 text-sm font-semibold capitalize transition-all ${
                        splitMode === mode
                          ? "bg-primary text-white"
                          : "bg-muted/30 text-muted-foreground hover:bg-muted/60"
                      }`}
                    >
                      {mode === "range" ? "Range" : "Pages"}
                    </button>
                  ))}
                </div>

                {splitMode === "range" && (
                  <>
                    {/* Range mode toggle */}
                    <p className="text-sm font-medium text-muted-foreground mb-2">Range mode:</p>
                    <div className="flex rounded-xl border overflow-hidden mb-5">
                      {(["custom", "fixed"] as RangeMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setRangeMode(mode)}
                          className={`flex-1 py-2.5 text-sm font-semibold capitalize transition-all ${
                            rangeMode === mode
                              ? "bg-primary text-white"
                              : "bg-muted/30 text-muted-foreground hover:bg-muted/60"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    {rangeMode === "custom" ? (
                      <>
                        {/* Custom ranges */}
                        <div className="space-y-3 mb-4">
                          {ranges.map((range, index) => (
                            <div key={index}>
                              <div className="flex items-center gap-2 mb-1.5">
                                <Scissors className="h-3.5 w-3.5 text-primary" />
                                <span className="text-xs font-semibold text-foreground">Range {index + 1}</span>
                                {ranges.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeRange(index)}
                                    className="ml-auto text-muted-foreground hover:text-red-500 transition-all"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground w-16">from page</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={pageCount}
                                  value={range.from}
                                  onChange={(e) => updateRange(index, "from", parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-1.5 text-sm text-center border rounded-lg bg-background text-foreground"
                                />
                                <span className="text-xs text-muted-foreground">to</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={pageCount}
                                  value={range.to}
                                  onChange={(e) => updateRange(index, "to", parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-1.5 text-sm text-center border rounded-lg bg-background text-foreground"
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Add range */}
                        <button
                          type="button"
                          onClick={addRange}
                          className="flex items-center gap-2 text-primary text-sm font-medium hover:underline mb-4"
                        >
                          <Plus className="h-4 w-4" />
                          Add Range
                        </button>

                        {/* Merge checkbox */}
                        {ranges.length > 1 && (
                          <label className="flex items-center gap-2 mb-5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mergeRanges}
                              onChange={(e) => setMergeRanges(e.target.checked)}
                              className="w-4 h-4 rounded border-gray-300 text-primary accent-primary"
                            />
                            <span className="text-sm text-muted-foreground">Merge all ranges in one PDF file</span>
                          </label>
                        )}
                      </>
                    ) : (
                      /* Fixed range size */
                      <div className="mb-5">
                        <p className="text-sm text-muted-foreground mb-2">Split every</p>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={pageCount}
                            value={fixedSize}
                            onChange={(e) => setFixedSize(Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-20 px-3 py-2 text-sm text-center border rounded-lg bg-background text-foreground"
                          />
                          <span className="text-sm text-muted-foreground">page(s)</span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {splitMode === "pages" && (
                  <p className="text-sm text-muted-foreground mb-5">
                    Each page will be extracted as a separate PDF file. Total: <strong>{pageCount} file(s)</strong>
                  </p>
                )}

                {/* Split button */}
                <button
                  onClick={handleSplit}
                  disabled={isProcessing || !pageCount}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isProcessing ? (
                    "Splitting..."
                  ) : transfer.retry ? "Retry" : (
                    <>
                      <Scissors className="h-5 w-5" />
                      {hi?.[0]??"Split PDF"}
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

export default SplitPDF;
