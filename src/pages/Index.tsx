import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ToolCard } from "@/components/ToolCard";
import { FileImage, FileType, Image, FileText, Lock, Shrink, FileEdit } from "lucide-react";

const Index = () => {
  const convertToPdf = [
    {
      title: "JPG to PDF",
      description: "Convert JPG images to PDF",
      icon: Image,
      to: "/jpg-to-pdf",
      color: "linear-gradient(135deg, hsl(45 90% 60%), hsl(60 90% 70%))",
    },
    {
      title: "WORD to PDF",
      description: "Convert Word documents to PDF",
      icon: FileText,
      to: "/word-to-pdf",
      color: "linear-gradient(135deg, hsl(210 70% 60%), hsl(230 80% 70%))",
    },
    {
      title: "POWERPOINT to PDF",
      description: "Convert PowerPoint to PDF",
      icon: FileType,
      to: "/ppt-to-pdf",
      color: "linear-gradient(135deg, hsl(10 80% 60%), hsl(30 85% 70%))",
    },
    {
      title: "EXCEL to PDF",
      description: "Convert Excel spreadsheets to PDF",
      icon: FileType,
      to: "/excel-to-pdf",
      color: "linear-gradient(135deg, hsl(130 70% 50%), hsl(150 80% 60%))",
    },
    {
      title: "HTML to PDF",
      description: "Convert HTML files to PDF",
      icon: FileType,
      to: "/html-to-pdf",
      color: "linear-gradient(135deg, hsl(25 90% 60%), hsl(45 90% 70%))",
    },
  ];

  const convertFromPdf = [
    {
      title: "PDF to JPG",
      description: "Convert PDF pages to JPG images",
      icon: FileImage,
      to: "/pdf-to-jpg",
      color: "linear-gradient(135deg, hsl(30 90% 60%), hsl(50 90% 70%))",
    },
    {
      title: "PDF to WORD",
      description: "Convert PDF to Word document",
      icon: FileText,
      to: "/pdf-to-word",
      color: "linear-gradient(135deg, hsl(215 70% 60%), hsl(235 80% 70%))",
    },
    {
      title: "PDF to POWERPOINT",
      description: "Convert PDF to PowerPoint",
      icon: FileType,
      to: "/pdf-to-ppt",
      color: "linear-gradient(135deg, hsl(15 80% 60%), hsl(35 85% 70%))",
    },
    {
      title: "PDF to EXCEL",
      description: "Convert PDF to Excel spreadsheet",
      icon: FileType,
      to: "/pdf-to-excel",
      color: "linear-gradient(135deg, hsl(135 70% 50%), hsl(155 80% 60%))",
    },
    {
      title: "PDF to PDF/A",
      description: "Convert PDF to PDF/A format",
      icon: FileType,
      to: "/pdf-to-pdfa",
      color: "linear-gradient(135deg, hsl(220 70% 60%), hsl(240 80% 70%))",
    },
  ];


  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <Hero />
      
      <section id="tools" className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              PDF Conversion Tools
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Convert files to and from PDF format
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 max-w-7xl mx-auto">
            {/* Convert TO PDF Column */}
            <div className="space-y-6">
              <div className="text-center mb-8">
                <h3 className="text-2xl font-bold mb-2 text-primary">
                  CONVERT TO PDF
                </h3>
                <p className="text-muted-foreground">
                  Convert various file formats to PDF
                </p>
              </div>
              <div className="space-y-4">
                {convertToPdf.map((tool) => (
                  <ToolCard key={tool.title} {...tool} />
                ))}
              </div>
            </div>

            {/* Convert FROM PDF Column */}
            <div className="space-y-6">
              <div className="text-center mb-8">
                <h3 className="text-2xl font-bold mb-2 text-primary">
                  CONVERT FROM PDF
                </h3>
                <p className="text-muted-foreground">
                  Convert PDF files to other formats
                </p>
              </div>
              <div className="space-y-4">
                {convertFromPdf.map((tool) => (
                  <ToolCard key={tool.title} {...tool} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>


      <section className="py-20 gradient-hero">
        <div className="container mx-auto px-4 text-center">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Why Choose PDFTools?
            </h2>
            <div className="grid md:grid-cols-3 gap-8 mt-12">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <Lock className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg">Secure & Private</h3>
                <p className="text-muted-foreground text-sm">
                  All files are processed locally in your browser. Nothing is uploaded to our servers.
                </p>
              </div>
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <Shrink className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg">Fast & Efficient</h3>
                <p className="text-muted-foreground text-sm">
                  Lightning-fast processing powered by modern web technologies.
                </p>
              </div>
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <FileEdit className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg">Easy to Use</h3>
                <p className="text-muted-foreground text-sm">
                  Simple, intuitive interface. No technical knowledge required.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t py-12 bg-card">
        <div className="container mx-auto px-4">
          <div className="text-center text-muted-foreground">
            <p className="mb-2">© 2024 PDFTools. All rights reserved.</p>
            <p className="text-sm">Free online PDF tools for everyone</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
