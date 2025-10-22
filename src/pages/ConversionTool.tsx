import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { convertJPGToPDF, convertPDFToJPG, downloadFile, downloadMultipleFiles } from "@/lib/conversionUtils";
import { databaseService } from "@/lib/databaseService";
import html2pdf from 'html2pdf.js';

declare global {
  interface Window {
    ConvertApi: any;
  }
}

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
    return format; // fallback to original format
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
      if (inputFormat.includes('pdf') && outputFormat === 'DOCX') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pdf_to_docx',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );


        // Use ConvertAPI for real conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        const result = await convertApi.convert('pdf', 'docx', params);
        
        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted PDF to Word document (DOCX)`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('pdf') && outputFormat === 'PPTX') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pdf_to_pptx',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for PDF to PowerPoint conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        console.log('PDF to PPTX conversion started with API secret:', apiSecret ? 'Present' : 'Missing');
        
        if (!apiSecret) {
          throw new Error('ConvertAPI secret is not configured');
        }
        
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        
        console.log('Converting PDF to PPTX...');
        const result = await convertApi.convert('pdf', 'pptx', params);
        console.log('Conversion result:', result);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted PDF to PowerPoint (PPTX)`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('pdf') && outputFormat === 'XLSX') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pdf_to_xlsx',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for PDF to Excel conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        console.log('PDF to XLSX conversion started with API secret:', apiSecret ? 'Present' : 'Missing');
        
        if (!apiSecret) {
          throw new Error('ConvertAPI secret is not configured');
        }
        
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        
        console.log('Converting PDF to XLSX...');
        const result = await convertApi.convert('pdf', 'xlsx', params);
        console.log('Conversion result:', result);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted PDF to Excel (XLSX)`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('pdf') && outputFormat === 'PDF/A') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pdf_to_pdfa',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for PDF to PDF/A conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        console.log('PDF to PDF/A conversion started with API secret:', apiSecret ? 'Present' : 'Missing');
        
        if (!apiSecret) {
          throw new Error('ConvertAPI secret is not configured');
        }
        
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        
        console.log('Converting PDF to PDF/A...');
        const result = await convertApi.convert('pdf', 'pdfa', params);
        console.log('Conversion result:', result);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted PDF to PDF/A`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('docx') && outputFormat === 'PDF') {
        // Create job in database
        jobId = await databaseService.createJob(
          'docx_to_pdf',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for Word to PDF conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        const result = await convertApi.convert('docx', 'pdf', params);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted Word document to PDF`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('pptx') && outputFormat === 'PDF') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pptx_to_pdf',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for PowerPoint to PDF conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        const result = await convertApi.convert('pptx', 'pdf', params);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted PowerPoint to PDF`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('xlsx') && outputFormat === 'PDF') {
        // Create job in database
        jobId = await databaseService.createJob(
          'xlsx_to_pdf',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        // Use ConvertAPI for Excel to PDF conversion
        const apiSecret = import.meta.env.VITE_CONVERT_API_SECRET;
        const convertApi = window.ConvertApi.auth({secret: apiSecret});
        const params = convertApi.createParams();
        params.add('File', files[0]);
        params.add('StoreFile', true);
        const result = await convertApi.convert('xlsx', 'pdf', params);

        if (result.files && result.files.length > 0) {
          // Update job status with processing time
          await databaseService.updateJobWithProcessingTime(jobId, 'completed', result.files);
          
          const url = result.files[0].Url;
          const a = document.createElement('a');
          a.href = url;
          a.download = result.files[0].FileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          toast({
            title: "Success!",
            description: `Converted Excel to PDF`,
          });
        } else {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, 'No files returned from API');
          throw new Error("Conversion failed: No files returned from the API.");
        }
      } else if (inputFormat.includes('html') && outputFormat === 'PDF') {
        // Create job in database
        jobId = await databaseService.createJob(
          'html_to_pdf',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        const element = files[0];
        const opt = {
          margin:       1,
          filename:     'converted.pdf',
          image:        { type: 'jpeg', quality: 0.98 },
          html2canvas:  { scale: 2 },
          jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
        };
        html2pdf().from(element).set(opt).save();

        // Update job status with processing time
        await databaseService.updateJobWithProcessingTime(jobId, 'completed', [{
          name: 'converted.pdf',
          path: 'html2pdf_output',
          size: 0
        }]);

        toast({
          title: "Success!",
          description: `Converted file to PDF`,
        });
      } else if (inputFormat.includes('jpg') || inputFormat.includes('jpeg')) {
        // Create job in database
        jobId = await databaseService.createJob(
          'jpg_to_pdf',
          files.map(file => ({
            name: file.name,
            path: '',
            size: file.size,
            mimeType: file.type
          }))
        );

        // Upload files to Supabase Storage
        for (const file of files) {
          const filePath = await databaseService.uploadFile(file, jobId);
          await databaseService.recordFileUpload(
            file.name,
            filePath,
            file.size,
            file.type
          );
        }

        const pdfBlob = await convertJPGToPDF(files);
        downloadFile(pdfBlob, 'converted.pdf');

        // Update job status with processing time
        await databaseService.updateJobWithProcessingTime(jobId, 'completed', [{
          name: 'converted.pdf',
          path: 'jpg_to_pdf_output',
          size: pdfBlob.size
        }]);

        toast({
          title: "Success!",
          description: `Converted ${files.length} image(s) to PDF`,
        });
      } else if (inputFormat.includes('pdf') && outputFormat === 'JPG') {
        // Create job in database
        jobId = await databaseService.createJob(
          'pdf_to_jpg',
          [{
            name: files[0].name,
            path: '',
            size: files[0].size,
            mimeType: files[0].type
          }]
        );

        // Upload file to Supabase Storage
        const filePath = await databaseService.uploadFile(files[0], jobId);
        
        // Record file upload
        await databaseService.recordFileUpload(
          files[0].name,
          filePath,
          files[0].size,
          files[0].type
        );

        const imageBlobs = await convertPDFToJPG(files[0]);
        await downloadMultipleFiles(imageBlobs, 'converted');

        // Update job status with processing time
        await databaseService.updateJobWithProcessingTime(jobId, 'completed', imageBlobs.map((blob, index) => ({
          name: `converted_${index + 1}.jpg`,
          path: `pdf_to_jpg_output_${index + 1}`,
          size: blob.size
        })));

        toast({
          title: "Success!",
          description: `Converted ${imageBlobs.length} page(s) to JPG`,
        });
      } else {
        toast({
          title: "Conversion not available",
          description: `${title} conversion requires additional processing libraries and backend support.`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Conversion error:', error);
      
      // If we have a jobId, mark it as failed
      if (typeof jobId !== 'undefined') {
        try {
          await databaseService.updateJobWithProcessingTime(jobId, 'failed', null, error?.message || 'Conversion failed');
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
    (inputFormat.includes('pdf') && outputFormat === 'DOCX') ||
    (inputFormat.includes('pdf') && outputFormat === 'PPTX') ||
    (inputFormat.includes('pdf') && outputFormat === 'XLSX') ||
    (inputFormat.includes('pdf') && outputFormat === 'PDF/A') ||
    (inputFormat.includes('docx') && outputFormat === 'PDF') ||
    (inputFormat.includes('pptx') && outputFormat === 'PDF') ||
    (inputFormat.includes('xlsx') && outputFormat === 'PDF') ||
    (inputFormat.includes('html') && outputFormat === 'PDF');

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
