import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { mergePDFs } from "@/lib/pdfUtils";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

const MergePDF = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleMerge = async () => {
    if (files.length < 2) {
      toast.error("Please select at least 2 PDF files to merge");
      return;
    }

    setIsProcessing(true);
    try {
      await mergePDFs(files);
      toast.success("PDFs merged successfully!");
      setFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to merge PDFs");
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
                Merge PDF Files
              </h1>
              <p className="text-xl text-muted-foreground">
                Combine multiple PDF documents into one
              </p>
            </div>

            <div className="bg-card rounded-2xl p-8 shadow-elegant space-y-6">
              <FileUpload
                onFilesSelected={setFiles}
                multiple={true}
                maxFiles={10}
              />

              {files.length > 0 && (
                <div className="flex justify-center pt-4">
                  <Button
                    size="lg"
                    variant="gradient"
                    onClick={handleMerge}
                    disabled={isProcessing || files.length < 2}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Merging...
                      </>
                    ) : (
                      <>
                        <Download className="mr-2 h-5 w-5" />
                        Merge {files.length} Files
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-12 grid md:grid-cols-3 gap-6 text-center">
              <div>
                <div className="text-3xl font-bold text-primary mb-2">1</div>
                <p className="text-muted-foreground">Upload PDF files</p>
              </div>
              <div>
                <div className="text-3xl font-bold text-primary mb-2">2</div>
                <p className="text-muted-foreground">Files are merged</p>
              </div>
              <div>
                <div className="text-3xl font-bold text-primary mb-2">3</div>
                <p className="text-muted-foreground">Download result</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MergePDF;
