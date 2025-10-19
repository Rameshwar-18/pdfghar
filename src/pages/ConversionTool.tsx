import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { convertJPGToPDF, convertPDFToJPG, downloadFile, downloadMultipleFiles } from "@/lib/conversionUtils";

interface ConversionToolProps {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
}

const ConversionTool = ({ title, description, inputFormat, outputFormat }: ConversionToolProps) => {
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const handleConversion = async () => {
    if (files.length === 0) {
      toast({
        title: "No files selected",
        description: "Please select files to convert",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);

    try {
      // JPG to PDF conversion
      if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) {
        const pdfBlob = await convertJPGToPDF(files);
        downloadFile(pdfBlob, 'converted.pdf');
        toast({
          title: "Success!",
          description: `Converted ${files.length} image(s) to PDF`,
        });
      }
      // PDF to JPG conversion
      else if (inputFormat.includes('pdf') && outputFormat === 'JPG') {
        const imageBlobs = await convertPDFToJPG(files[0]);
        await downloadMultipleFiles(imageBlobs, 'converted');
        toast({
          title: "Success!",
          description: `Converted ${imageBlobs.length} page(s) to JPG`,
        });
      }
      // Other conversions (Word, Excel, PowerPoint, HTML)
      else {
        toast({
          title: "Conversion not available",
          description: `${title} conversion requires server-side processing. This feature is under development.`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Conversion error:', error);
      toast({
        title: "Conversion failed",
        description: "An error occurred during conversion. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const canConvert = inputFormat.includes('jpg') || inputFormat.includes('jpeg') || 
                    (inputFormat.includes('pdf') && outputFormat === 'JPG');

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
                {title}
              </h1>
              <p className="text-xl text-muted-foreground">
                {description}
              </p>
            </div>

            <div className="bg-card rounded-2xl p-8 shadow-elegant space-y-6">
              <FileUpload
                onFilesSelected={setFiles}
                multiple={inputFormat.includes('jpg') || inputFormat.includes('jpeg')}
                maxFiles={inputFormat.includes('jpg') || inputFormat.includes('jpeg') ? 10 : 1}
                accept={inputFormat}
              />

              {files.length > 0 && (
                <div className="space-y-4">
                  <div className="text-sm text-muted-foreground">
                    {files.length} file(s) selected
                  </div>
                  
                  {canConvert ? (
                    <Button 
                      onClick={handleConversion} 
                      disabled={isProcessing}
                      className="w-full"
                      size="lg"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Converting...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Convert to {outputFormat}
                        </>
                      )}
                    </Button>
                  ) : (
                    <div className="p-4 bg-muted rounded-lg text-center">
                      <p className="text-sm text-muted-foreground">
                        {title} conversion requires additional processing libraries and backend support.
                        Currently available: JPG to PDF and PDF to JPG conversions.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ConversionTool;
