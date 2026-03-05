import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { convertJPGToPDF, convertPDFToJPG, downloadFile, downloadMultipleFiles } from "@/lib/conversionUtils";
import { databaseService } from "@/lib/databaseService";
import { convertWithLibreOffice, type ConversionType } from "@/lib/libreofficeApi";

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

  // Function to get proper accept types for file upload
  const getAcceptTypes = (format: string) => {
    if (format.includes('pdf')) return 'application/pdf';
    if (format.includes('docx') || format.includes('word')) return '.docx,.doc';
    if (format.includes('pptx') || format.includes('powerpoint')) return '.pptx,.ppt';
    if (format.includes('xlsx') || format.includes('excel')) return '.xlsx,.xls';
    if (format.includes('jpg') || format.includes('jpeg')) return 'image/jpeg,image/jpg';
    if (format.includes('html')) return '.html,.htm';
    return format;
  };

  // Determine the LibreOffice API conversion type from inputFormat & outputFormat
  const getConversionType = (): ConversionType | null => {
    if (inputFormat.includes('pdf') && outputFormat === 'DOCX') return 'pdf-to-docx';
    if (inputFormat.includes('pdf') && outputFormat === 'PPTX') return 'pdf-to-pptx';
    if (inputFormat.includes('pdf') && outputFormat === 'XLSX') return 'pdf-to-xlsx';
    if (inputFormat.includes('pdf') && outputFormat === 'PDF/A') return 'pdf-to-pdfa';
    if (inputFormat.includes('docx') && outputFormat === 'PDF') return 'docx-to-pdf';
    if (inputFormat.includes('pptx') && outputFormat === 'PDF') return 'pptx-to-pdf';
    if (inputFormat.includes('xlsx') && outputFormat === 'PDF') return 'xlsx-to-pdf';
    if (inputFormat.includes('html') && outputFormat === 'PDF') return 'html-to-pdf';
    return null;
  };

  // Friendly names for toast messages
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

  // Job type names for the database
  const getJobType = (): string => {
    const conversionType = getConversionType();
    if (conversionType) return conversionType.replace(/-/g, '_');
    if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) return 'jpg_to_pdf';
    if (inputFormat.includes('pdf') && outputFormat === 'JPG') return 'pdf_to_jpg';
    return 'unknown';
  };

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
    let jobId: string | undefined;

    try {
      const conversionType = getConversionType();

      // ─── LibreOffice API conversions ───────────────────────────
      if (conversionType) {
        // Create job in database
        jobId = await databaseService.createJob(
          getJobType(),
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type,
          }]
        );

        // Upload to Supabase Storage (for tracking)
        const filePath = await databaseService.uploadFile(files[0], jobId);
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Call LibreOffice API on Lightsail
        console.log(`Starting ${conversionType} conversion via LibreOffice API...`);
        const { blob, fileName } = await convertWithLibreOffice(files[0], conversionType);
        console.log(`Conversion complete: ${fileName} (${blob.size} bytes)`);

        // Update job status
        await databaseService.updateJobWithProcessingTime(jobId, 'completed', [{
          name: fileName,
          path: `libreoffice_${conversionType}`,
          size: blob.size,
        }]);

        // Trigger download
        downloadFile(blob, fileName);

        toast({
          title: "Success!",
          description: getSuccessMessage(),
        });

      // ─── Client-side: JPG → PDF ───────────────────────────────
      } else if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) {
        jobId = await databaseService.createJob(
          'jpg_to_pdf',
          files.map(file => ({
            name: file.name,
            path: '',
            size: file.size,
            mimeType: file.type,
          }))
        );

        for (const file of files) {
          const filePath = await databaseService.uploadFile(file, jobId);
          await databaseService.recordFileUpload(file.name, filePath, file.size, file.type);
        }

        const pdfBlob = await convertJPGToPDF(files);
        downloadFile(pdfBlob, 'converted.pdf');

        await databaseService.updateJobWithProcessingTime(jobId, 'completed', [{
          name: 'converted.pdf',
          path: 'jpg_to_pdf_output',
          size: pdfBlob.size,
        }]);

        toast({
          title: "Success!",
          description: `Converted ${files.length} image(s) to PDF`,
        });

      // ─── Client-side: PDF → JPG ───────────────────────────────
      } else if (inputFormat.includes('pdf') && outputFormat === 'JPG') {
        jobId = await databaseService.createJob(
          'pdf_to_jpg',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type,
          }]
        );

        const filePath = await databaseService.uploadFile(files[0], jobId);
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        const imageBlobs = await convertPDFToJPG(files[0]);
        await downloadMultipleFiles(imageBlobs, 'converted');

        await databaseService.updateJobWithProcessingTime(jobId, 'completed', imageBlobs.map((blob, index) => ({
          name: `converted_${index + 1}.jpg`,
          path: `pdf_to_jpg_output_${index + 1}`,
          size: blob.size,
        })));

        toast({
          title: "Success!",
          description: `Converted ${imageBlobs.length} page(s) to JPG`,
        });

      // ─── Unsupported ──────────────────────────────────────────
      } else {
        toast({
          title: "Conversion not available",
          description: `${title} conversion is not supported yet.`,
          variant: "destructive",
        });
      }

    } catch (error: any) {
      console.error('Conversion error:', error);
      
      if (typeof jobId !== 'undefined') {
        try {
          await databaseService.updateJobWithProcessingTime(
            jobId, 'failed', null, error?.message || 'Conversion failed'
          );
        } catch (dbError) {
          console.error('Error updating job status:', dbError);
        }
      }
      
      toast({
        title: "Conversion failed",
        description: error?.message || "An error occurred during conversion. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const canConvert = inputFormat.includes('jpg') || inputFormat.includes('jpeg') || 
    (inputFormat.includes('pdf') && outputFormat === 'JPG') ||
    getConversionType() !== null;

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
                accept={getAcceptTypes(inputFormat)}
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
                          Processing...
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
                        {title} conversion requires additional backend support.<br />
                        Currently available: JPG to PDF, PDF to JPG, and PDF to WORD conversions.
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
