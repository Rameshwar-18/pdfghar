import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";

const Index = lazy(() => import("./pages/Index"));
const PDFToJPG = lazy(() => import("./pages/PDFToJPG"));
const JPGToPDF = lazy(() => import("./pages/JPGToPDF"));
const WordToPDF = lazy(() => import("./pages/WordToPDF"));
const PDFToWord = lazy(() => import("./pages/PDFToWord"));
const PPTToPDF = lazy(() => import("./pages/PPTToPDF"));
const PDFToPPT = lazy(() => import("./pages/PDFToPPT"));
const ExcelToPDF = lazy(() => import("./pages/ExcelToPDF"));
const PDFToExcel = lazy(() => import("./pages/PDFToExcel"));
const HTMLToPDF = lazy(() => import("./pages/HTMLToPDF"));
const PDFToPDFA = lazy(() => import("./pages/PDFToPDFA"));
const WatermarkPDF = lazy(() => import("./pages/WatermarkPDF"));
const UnlockPDF = lazy(() => import("./pages/UnlockPDF"));
const SplitPDF = lazy(() => import("./pages/SplitPDF"));
const RotatePDF = lazy(() => import("./pages/RotatePDF"));
const MergePDF = lazy(() => import("./pages/MergePDF"));
const CompressPDF = lazy(() => import("./pages/CompressPDF"));
const About = lazy(() => import("./pages/About"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const pageTitles: Record<string, string> = {
  "/": "PDF Ghar - Free Online PDF Tools | Merge, Split, Compress, Convert PDF",
  "/pdf-to-jpg": "PDF to JPG", "/jpg-to-pdf": "JPG to PDF",
  "/word-to-pdf": "Word to PDF", "/pdf-to-word": "PDF to Word",
  "/ppt-to-pdf": "PowerPoint to PDF", "/pdf-to-ppt": "PDF to PowerPoint",
  "/excel-to-pdf": "Excel to PDF", "/pdf-to-excel": "PDF to Excel",
  "/html-to-pdf": "HTML to PDF", "/pdf-to-pdfa": "PDF to PDF/A",
  "/watermark-pdf": "Watermark PDF", "/unlock-pdf": "Unlock PDF",
  "/split-pdf": "Split PDF", "/rotate-pdf": "Rotate PDF",
  "/merge-pdf": "Merge PDF", "/compress-pdf": "Compress PDF",
  "/about": "About", "/admin": "Admin",
};

const defaultDescription = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
const descriptions: Record<string, string> = {
  "/pdf-to-jpg": "Turn PDF pages into JPG images. Download a single image or a ZIP of multiple pages.",
  "/jpg-to-pdf": "Combine JPG images into one PDF in your browser.",
  "/word-to-pdf": "Convert DOC and DOCX files to PDF for sharing and printing.",
  "/pdf-to-word": "Convert PDF documents to Word DOCX files. Scanned pages are preserved as images.",
  "/ppt-to-pdf": "Turn PPT and PPTX slides into a PDF for sharing or printing.",
  "/pdf-to-ppt": "Create a PowerPoint presentation with one slide per PDF page.",
  "/excel-to-pdf": "Convert XLS and XLSX spreadsheets into printable PDF documents.",
  "/pdf-to-excel": "Extract tables and text from searchable PDFs into Excel worksheets.",
  "/html-to-pdf": "Upload an HTML file and convert it into a downloadable PDF.",
  "/pdf-to-pdfa": "Convert a PDF to PDF/A for long-term document archiving.",
  "/watermark-pdf": "Add a text watermark to PDF pages and adjust its position and opacity.",
  "/unlock-pdf": "Remove password protection from PDFs you can open with the correct password.",
  "/split-pdf": "Extract PDF pages or custom ranges and download them separately or together.",
  "/rotate-pdf": "Correct PDF page orientation and save the rotated document.",
  "/merge-pdf": "Combine multiple PDF documents into one file in your browser.",
  "/compress-pdf": "Choose a compression level to reduce PDF size and compare the savings.",
};

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
    const label = pageTitles[path];
    const title = path === "/" ? label : `${label || "Page not found"} | PDF Ghar`;
    const publicPage = Boolean(label && path !== "/admin");
    const url = `https://pdfghar.in${path}`;
    document.title = title;
    document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]').forEach(
      tag => tag.setAttribute("content", descriptions[path] || defaultDescription)
    );
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", publicPage ? url : "https://pdfghar.in/");
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", publicPage ? url : "https://pdfghar.in/");
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]').forEach(
      tag => tag.setAttribute("content", title)
    );
    document.querySelectorAll('meta[name="robots"],meta[name="googlebot"]').forEach(
      tag => tag.setAttribute("content", publicPage ? "index, follow" : "noindex, nofollow")
    );
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
  return null;
}

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <RouteEffects />
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/pdf-to-jpg" element={<PDFToJPG />} />
              <Route path="/jpg-to-pdf" element={<JPGToPDF />} />
              <Route path="/word-to-pdf" element={<WordToPDF />} />
              <Route path="/pdf-to-word" element={<PDFToWord />} />
              <Route path="/ppt-to-pdf" element={<PPTToPDF />} />
              <Route path="/pdf-to-ppt" element={<PDFToPPT />} />
              <Route path="/excel-to-pdf" element={<ExcelToPDF />} />
              <Route path="/pdf-to-excel" element={<PDFToExcel />} />
              <Route path="/html-to-pdf" element={<HTMLToPDF />} />
              <Route path="/pdf-to-pdfa" element={<PDFToPDFA />} />
              <Route path="/watermark-pdf" element={<WatermarkPDF />} />
              <Route path="/unlock-pdf" element={<UnlockPDF />} />
              <Route path="/split-pdf" element={<SplitPDF />} />
              <Route path="/rotate-pdf" element={<RotatePDF />} />
              <Route path="/merge-pdf" element={<MergePDF />} />
              <Route path="/compress-pdf" element={<CompressPDF />} />
              <Route path="/about" element={<About />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
