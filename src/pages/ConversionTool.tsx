import { useState } from "react";
import { Header } from "@/components/Header";
import { FileUpload } from "@/components/FileUpload";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface ConversionToolProps {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
}

const ConversionTool = ({ title, description, inputFormat, outputFormat }: ConversionToolProps) => {
  const [file, setFile] = useState<File | null>(null);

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
                onFilesSelected={(files) => setFile(files[0])}
                multiple={false}
                maxFiles={1}
                accept={inputFormat}
              />

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Coming Soon!</AlertTitle>
                <AlertDescription>
                  {inputFormat} to {outputFormat} conversion requires additional processing libraries. 
                  This feature is currently under development and will be available soon.
                </AlertDescription>
              </Alert>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ConversionTool;
