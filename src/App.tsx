import { useToast } from "@/hooks/use-toast";
import { Footer } from "@/components/Footer";
import { Routes, Route, useLocation } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";

const Info = lazy(() => import("./pages/Info"));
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

import { metadata } from "./seo";
import { monitorPage } from "./lib/monitoring";
import { guides } from "./guides";
import { extraTools } from "./extraTools";
const Guides = lazy(() => import("./pages/Guides"));
const LocalTool = lazy(() => import("./pages/LocalTool"));
// A slow or interrupted notification chunk must not take down the tool
// after a download. Keep the message and a dismiss control available.
function FallbackNotification() {
  const { toasts, dismiss } = useToast();
  return (
    <>
      {toasts.map(({ id, title, description, open }) => open && (
        <div key={id} role="status" className="fixed bottom-4 right-4 z-[100] max-w-[90vw] break-words rounded-lg border bg-background p-4 shadow-lg">
          <strong>{title}</strong>
          <div>{description}</div>
          <button type="button" className="mt-2 underline" onClick={() => dismiss(id)}>Dismiss</button>
        </div>
      ))}
    </>
  );
}

const Toaster = lazy(async () => {
  try {
    const { Toaster } = await import("@/components/ui/toaster");
    return { default: Toaster };
  } catch {
    return { default: FallbackNotification };
  }
});

function Notifications() {
  const { toasts } = useToast();
  // Keep the page interactive while loading the first notification.
  return toasts.length ? (
    <Suspense fallback={null}>
      <Toaster />
    </Suspense>
  ) : null;
}

function RouteEffects() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    monitorPage(pathname, search, hash);
  }, [pathname, search, hash]);
  useEffect(() => {
    const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
    const { title, description, url, robots, json, type } = metadata(path);
    document
      .querySelector('meta[property="og:type"]')
      ?.setAttribute("content", type);
    const schema = document.querySelector('script[type="application/ld+json"]');
    if (schema) schema.textContent = json;
    document.title = title;
    document
      .querySelectorAll(
        'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',
      )
      .forEach((tag) => tag.setAttribute("content", description));
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
    document
      .querySelector('meta[property="og:url"]')
      ?.setAttribute("content", url);
    document
      .querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]')
      .forEach((tag) => tag.setAttribute("content", title));
    document
      .querySelectorAll('meta[name="robots"],meta[name="googlebot"]')
      .forEach((tag) => tag.setAttribute("content", robots));
    const frame = requestAnimationFrame(() => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: "instant" as ScrollBehavior,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, search]);
  return null;
}

const App = () => {
  return (
    <>
      <Notifications />

      <RouteEffects />
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        }
      >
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
          {(["/privacy", "/terms", "/contact"] as const).map((path) => (
            <Route key={path} path={path} element={<Info path={path} />} />
          ))}
          <Route
            path="/rotate-and-merge-pdf"
            element={<MergePDF rotateFiles />}
          />
          <Route path="/admin" element={<Admin />} />
          <Route path="/blog" element={<Guides />} />
          {Object.keys(guides).map((id) => (
            <Route
              key={id}
              path={"/blog/" + id}
              element={<Guides slug={id} />}
            />
          ))}
          {extraTools.map((t) => (
            <Route
              key={t.to}
              path={t.to}
              element={<LocalTool key={t.to} id={t.to.slice(1)} />}
            />
          ))}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Footer />
    </>
  );
};

export default App;
