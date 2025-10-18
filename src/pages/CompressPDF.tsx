import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { compressPDF } from "@/lib/pdfUtils";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

const CompressPDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleCompress = async () => {
    if (!file) {
      toast.error("Please select a PDF file");
      return;
    }

    setIsProcessing(true);
    try {
      await compressPDF(file);
      toast.success("PDF compressed successfully!");
      setFile(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to compress PDF");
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
                Compress PDF
              </h1>
              <p className="text-xl text-muted-foreground">
                Reduce the file size of your PDF documents
              </p>
            </div>

            <div className="bg-card rounded-2xl p-8 shadow-elegant space-y-6">
              <FileUpload
                onFilesSelected={(files) => setFile(files[0])}
                multiple={false}
                maxFiles={1}
              />

              {file && (
                <div className="flex justify-center pt-4">
                  <Button
                    size="lg"
                    variant="gradient"
                    onClick={handleCompress}
                    disabled={isProcessing}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Compressing...
                      </>
                    ) : (
                      <>
                        <Download className="mr-2 h-5 w-5" />
                        Compress PDF
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-12 bg-card/50 rounded-xl p-6 backdrop-blur-sm">
              <h3 className="font-semibold mb-3">About PDF Compression</h3>
              <p className="text-muted-foreground text-sm">
                Our compression tool optimizes your PDF files while maintaining quality. 
                The actual compression ratio depends on your document's content and current compression level.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CompressPDF;
