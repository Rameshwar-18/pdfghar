import { useRef, useState } from "react";
import { ChevronUp, Ellipsis } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { card, extraTools } from "@/extraTools";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ToolCard } from "@/components/ToolCard";
import { DocumentIcon } from "@/components/ToolIcon";

const popularTools = [
  card("word-to-pdf", "Convert DOC and DOCX documents to PDF."),
  card("pdf-to-word", "Convert a PDF into an editable Word document."),
  card("excel-to-pdf", "Turn Excel spreadsheets into PDFs for easy sharing."),
  card("pdf-to-excel", "Extract tables from a PDF into an Excel spreadsheet."),
  card("pdf-to-ppt", "Turn each PDF page into a PowerPoint slide."),
  card("ppt-to-pdf", "Save a PPT or PPTX presentation as a PDF."),
  card("jpg-to-pdf", "Combine one or more JPG images into a single PDF."),
  card("pdf-to-jpg", "Save each PDF page as a separate JPG image."),
  card("merge-pdf", "Combine multiple PDFs in the order you choose."),
  card("split-pdf", "Extract pages or split a PDF into smaller files."),
  card("compress-pdf", "Reduce PDF file size or set a target size for scans."),
];

const tools = [
  ...popularTools,
  card("rotate-pdf", "Rotate every page 90 degrees left or right."),
  card("rotate-and-merge-pdf", "Turn files upright and combine them into one PDF."),
  card("html-to-pdf", "Upload an HTML file and save it as a PDF."),
  card("pdf-to-pdfa", "Prepare a PDF for long-term archiving."),
  card("watermark-pdf", "Add a text watermark and adjust its style and position."),
  card("unlock-pdf", "Use your password to save an unlocked image-only copy."),
  ...extraTools,
];

const Index = () => {
  const [showAll, setShowAll] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const [params] = useSearchParams();
  const query = params.get("q")?.trim() || "";
  const searchTerm = query.toLowerCase();
  const visibleTools = query
    ? tools.filter(tool => tool.title.toLowerCase().includes(searchTerm))
    : showAll ? tools : popularTools;

  function toggleTools() {
    setShowAll(!showAll);
    // Keep keyboard focus at the slot shared by More Tools and the first new tool.
    requestAnimationFrame(() => {
      const slot = grid.current?.children[popularTools.length] as HTMLElement | undefined;
      slot?.focus({ preventScroll: true });
      slot?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <div className="pdf-home">
      <Header />
      <main id="content" className="home-width">
        <Hero />
        <section id="tools" aria-labelledby="tools-heading">
          <h2 id="tools-heading">
            {query ? "Search Results" : showAll ? "All PDF and Image Tools" : "Most Popular PDF Tools"}
          </h2>
          {query && (
            <p className="mb-6 text-center break-words" role="status">
              {visibleTools.length ? "Results" : "No tools found"} for “{query}” ·{" "}
              <Link className="text-primary underline" to="/" onClick={() => setShowAll(true)}>
                Show all tools
              </Link>
            </p>
          )}
          <div className="home-tools-grid" id="tool-grid" ref={grid}>
            {visibleTools.map(tool => <ToolCard key={tool.to} {...tool} />)}
            {!query && !showAll && (
              <button type="button" className="home-tool home-more-tools" onClick={toggleTools}
                aria-controls="tool-grid" aria-expanded={false} aria-label="More Tools">
                <DocumentIcon badge={Ellipsis} color="currentColor" />
                <span>
                  <strong>More Tools</strong>
                  <span>See all {tools.length} PDF and image tools.</span>
                </span>
              </button>
            )}
          </div>
          {!query && showAll && (
            <button type="button" className="mx-auto mt-6 flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
              onClick={toggleTools} aria-controls="tool-grid" aria-expanded={true}>
              <ChevronUp size={18} aria-hidden="true" /> Show fewer tools
            </button>
          )}
        </section>
      </main>
    </div>
  );
};

export default Index;
