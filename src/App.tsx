import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { cleanupService } from "./lib/cleanupService";
import { fileExpirationService } from "./lib/fileExpirationService";
import Index from "./pages/Index";
import PDFToJPG from "./pages/PDFToJPG";
import JPGToPDF from "./pages/JPGToPDF";
import WordToPDF from "./pages/WordToPDF";
import PDFToWord from "./pages/PDFToWord";
import PPTToPDF from "./pages/PPTToPDF";
import PDFToPPT from "./pages/PDFToPPT";
import ExcelToPDF from "./pages/ExcelToPDF";
import PDFToExcel from "./pages/PDFToExcel";
import HTMLToPDF from "./pages/HTMLToPDF";
import PDFToPDFA from "./pages/PDFToPDFA";
import WatermarkPDF from "./pages/WatermarkPDF";
import UnlockPDF from "./pages/UnlockPDF";
import SplitPDF from "./pages/SplitPDF";
import RotatePDF from "./pages/RotatePDF";
import MergePDF from "./pages/MergePDF";
import CompressPDF from "./pages/CompressPDF";
import About from "./pages/About";
import Admin from "./pages/Admin";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    });
  }, [pathname]);
  return null;
}

const App = () => {
  useEffect(() => {
    cleanupService.startAutoCleanup(30);
    fileExpirationService.startExpirationCleanup(60);

    return () => {
      cleanupService.stopAutoCleanup();
      fileExpirationService.stopExpirationCleanup();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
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
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;