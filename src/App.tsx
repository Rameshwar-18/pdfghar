import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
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
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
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
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;