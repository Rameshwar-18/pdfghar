import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ToolCard } from "@/components/ToolCard";
import { Combine, Scissors, Shrink, FileImage, FileEdit, Lock, RotateCw, FileType } from "lucide-react";

const Index = () => {
  const tools = [
    {
      title: "Merge PDF",
      description: "Combine multiple PDFs into one document",
      icon: Combine,
      to: "/merge",
      color: "linear-gradient(135deg, hsl(262 83% 58%), hsl(280 90% 70%))",
    },
    {
      title: "Split PDF",
      description: "Extract pages from your PDF",
      icon: Scissors,
      to: "/split",
      color: "linear-gradient(135deg, hsl(220 70% 60%), hsl(240 80% 70%))",
    },
    {
      title: "Compress PDF",
      description: "Reduce PDF file size",
      icon: Shrink,
      to: "/compress",
      color: "linear-gradient(135deg, hsl(140 70% 50%), hsl(160 80% 60%))",
    },
    {
      title: "PDF to Images",
      description: "Convert PDF pages to image files",
      icon: FileImage,
      to: "/convert",
      color: "linear-gradient(135deg, hsl(30 90% 60%), hsl(50 90% 70%))",
    },
    {
      title: "Edit PDF",
      description: "Add text, shapes, and annotations",
      icon: FileEdit,
      to: "/",
      color: "linear-gradient(135deg, hsl(340 80% 60%), hsl(360 80% 70%))",
    },
    {
      title: "Protect PDF",
      description: "Add password protection",
      icon: Lock,
      to: "/",
      color: "linear-gradient(135deg, hsl(200 70% 50%), hsl(220 80% 60%))",
    },
    {
      title: "Rotate PDF",
      description: "Rotate pages in your document",
      icon: RotateCw,
      to: "/",
      color: "linear-gradient(135deg, hsl(280 70% 60%), hsl(300 80% 70%))",
    },
    {
      title: "Convert to PDF",
      description: "Convert images and documents to PDF",
      icon: FileType,
      to: "/",
      color: "linear-gradient(135deg, hsl(180 70% 50%), hsl(200 80% 60%))",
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
              All PDF Tools
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Professional PDF tools at your fingertips
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-7xl mx-auto">
            {tools.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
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
