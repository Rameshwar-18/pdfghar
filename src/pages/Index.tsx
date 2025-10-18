import { useState } from "react";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ToolCard } from "@/components/ToolCard";
import { CategoryFilter } from "@/components/CategoryFilter";
import { 
  Combine, 
  Scissors, 
  Shrink, 
  FileImage, 
  FileEdit, 
  Lock, 
  RotateCw, 
  FileType,
  FileText,
  Sheet,
  Presentation,
  Table,
  Unlock,
  FileSignature,
  FileCheck
} from "lucide-react";

const Index = () => {
  const [activeCategory, setActiveCategory] = useState("All");

  const categories = [
    "All",
    "Workflows", 
    "Organize PDF",
    "Optimize PDF",
    "Convert PDF",
    "Edit PDF",
    "PDF Security"
  ];

  const tools = [
    {
      title: "Merge PDF",
      description: "Combine PDFs in the order you want with the easiest PDF merger available.",
      icon: Combine,
      to: "/merge",
      iconBgColor: "#FF6B6B",
      iconColor: "#FFFFFF",
      category: "Organize PDF"
    },
    {
      title: "Split PDF",
      description: "Separate one page or a whole set for easy conversion into independent PDF files.",
      icon: Scissors,
      to: "/split",
      iconBgColor: "#FF6B6B",
      iconColor: "#FFFFFF",
      category: "Organize PDF"
    },
    {
      title: "Compress PDF",
      description: "Reduce file size while optimizing for maximal PDF quality.",
      icon: Shrink,
      to: "/compress",
      iconBgColor: "#95C93D",
      iconColor: "#FFFFFF",
      category: "Optimize PDF"
    },
    {
      title: "PDF to Word",
      description: "Easily convert your PDF files into easy to edit DOC and DOCX documents.",
      icon: FileText,
      to: "/",
      iconBgColor: "#4A90E2",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "PDF to PowerPoint",
      description: "Turn your PDF files into easy to edit PPT and PPTX slideshows.",
      icon: Presentation,
      to: "/",
      iconBgColor: "#FF8A3D",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "PDF to Excel",
      description: "Pull data straight from PDFs into Excel spreadsheets.",
      icon: Table,
      to: "/",
      iconBgColor: "#5CB85C",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "Word to PDF",
      description: "Make DOC and DOCX files easy to read by converting them to PDF.",
      icon: FileType,
      to: "/",
      iconBgColor: "#4A90E2",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "PowerPoint to PDF",
      description: "Make PPT and PPTX slideshows easy to view by converting them to PDF.",
      icon: FileImage,
      to: "/convert",
      iconBgColor: "#FF8A3D",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "Excel to PDF",
      description: "Make EXCEL spreadsheets easy to read by converting them to PDF.",
      icon: Sheet,
      to: "/",
      iconBgColor: "#5CB85C",
      iconColor: "#FFFFFF",
      category: "Convert PDF"
    },
    {
      title: "Edit PDF",
      description: "Add text, images, shapes or freehand annotations to a PDF document.",
      icon: FileEdit,
      to: "/",
      iconBgColor: "#9B59B6",
      iconColor: "#FFFFFF",
      category: "Edit PDF"
    },
    {
      title: "Rotate PDF",
      description: "Rotate your PDFs the way you need them. You can even rotate multiple PDFs at once!",
      icon: RotateCw,
      to: "/",
      iconBgColor: "#3498DB",
      iconColor: "#FFFFFF",
      category: "Organize PDF"
    },
    {
      title: "Unlock PDF",
      description: "Remove PDF password security, giving you the freedom to use your PDFs as you want.",
      icon: Unlock,
      to: "/",
      iconBgColor: "#E74C3C",
      iconColor: "#FFFFFF",
      category: "PDF Security"
    },
    {
      title: "Protect PDF",
      description: "Protect PDF files with a password. Encrypt PDF documents to prevent unauthorized access.",
      icon: Lock,
      to: "/",
      iconBgColor: "#16A085",
      iconColor: "#FFFFFF",
      category: "PDF Security"
    },
    {
      title: "Sign PDF",
      description: "Sign yourself or request electronic signatures from others.",
      icon: FileSignature,
      to: "/",
      iconBgColor: "#D35400",
      iconColor: "#FFFFFF",
      category: "Edit PDF"
    },
    {
      title: "Watermark",
      description: "Stamp an image or text over your PDF in seconds. Choose the typography, transparency and position.",
      icon: FileCheck,
      to: "/",
      iconBgColor: "#8E44AD",
      iconColor: "#FFFFFF",
      category: "Edit PDF"
    },
  ];

  const filteredTools = activeCategory === "All" 
    ? tools 
    : tools.filter(tool => tool.category === activeCategory);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <Hero />
      
      <section id="tools" className="py-12 bg-muted/20">
        <div className="container mx-auto px-4">
          <CategoryFilter 
            categories={categories}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-7xl mx-auto">
            {filteredTools.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t py-8 bg-background mt-auto">
        <div className="container mx-auto px-4">
          <div className="text-center text-muted-foreground text-sm">
            <p>© 2024 iLovePDF. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
