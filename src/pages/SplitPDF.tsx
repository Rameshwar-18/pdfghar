import { useState, useEffect } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { splitPDF, getPDFPageCount } from "@/lib/pdfUtils";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SplitPDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [pageRange, setPageRange] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const loadPageCount = async () => {
      if (file) {
        try {
          const count = await getPDFPageCount(file);
          setPageCount(count);
        } catch (error) {
          toast.error("Failed to read PDF file");
        }
      }
    };
    loadPageCount();
  }, [file]);

  const handleSplit = async () => {
    if (!file) {
      toast.error("Please select a PDF file");
      return;
    }

    if (!pageRange) {
      toast.error("Please specify page range (e.g., 1-3 or 1,3,5)");
      return;
    }

    setIsProcessing(true);
    try {
      // Parse page range (e.g., "1-3" or "1,3,5")
      const pages: number[] = [];
      const parts = pageRange.split(',');
      
      for (const part of parts) {
        if (part.includes('-')) {
          const [start, end] = part.split('-').map(n => parseInt(n.trim()) - 1);
          for (let i = start; i <= end; i++) {
            if (i >= 0 && i < pageCount) pages.push(i);
          }
        } else {
          const page = parseInt(part.trim()) - 1;
          if (page >= 0 && page < pageCount) pages.push(page);
        }
      }

      if (pages.length === 0) {
        toast.error("No valid pages specified");
        return;
      }

      await splitPDF(file, pages);
      toast.success("PDF split successfully!");
      setFile(null);
      setPageRange("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to split PDF");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 gradient-hero">
        <div className="container mx-auto px-4 py-12">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8 transition-smooth">
            <ArrowLeft className="h-4 w-4" />
            Back to all tools
          </Link>

          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-12">
              <h1 className="text-4xl md:text-5xl font-bold mb-4">
                Split PDF File
              </h1>
              <p className="text-xl text-muted-foreground">
                Extract specific pages from your PDF document
              </p>
            </div>

            <div className="bg-card rounded-2xl p-8 shadow-elegant space-y-6">
              <FileUpload
                onFilesSelected={(files) => setFile(files[0])}
                multiple={false}
                maxFiles={1}
              />

              {file && pageCount > 0 && (
                <div className="space-y-4 pt-4">
                  <div className="text-center p-4 bg-secondary rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      This PDF has <span className="font-bold text-primary">{pageCount}</span> pages
                    </p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="pageRange">Page Range</Label>
                    <Input
                      id="pageRange"
                      placeholder="e.g., 1-3 or 1,3,5"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                    />
                    <p className="text-sm text-muted-foreground">
                      Enter page numbers or ranges separated by commas
                    </p>
                  </div>

                  <div className="flex justify-center pt-4">
                    <Button
                      size="lg"
                      variant="gradient"
                      onClick={handleSplit}
                      disabled={isProcessing || !pageRange}
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                          Splitting...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-5 w-5" />
                          Split PDF
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default SplitPDF;
