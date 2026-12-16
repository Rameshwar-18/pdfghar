import { AlertTriangle, BookOpen, ChevronDown, LayoutGrid, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { tools } from "@/catalog";
import { ToolIcon } from "./ToolIcon";

const shortcuts = ["merge-pdf", "split-pdf", "compress-pdf"] as const;

const conversionGroups = [
  ["Convert to PDF", ["word-to-pdf", "excel-to-pdf", "ppt-to-pdf", "jpg-to-pdf", "html-to-pdf"]],
  ["Convert from PDF", ["pdf-to-word", "pdf-to-excel", "pdf-to-ppt", "pdf-to-jpg", "pdf-to-pdfa"]],
] as const;

const allGroups = [
  ["Organize", ["merge-pdf", "split-pdf", "compress-pdf", "rotate-pdf", "rotate-and-merge-pdf",
    "organize-pdf", "remove-pdf-pages", "number-pdf-pages"]],
  ...conversionGroups,
  ["More tools", ["protect-pdf", "unlock-pdf", "watermark-pdf", "ocr-pdf", "compress-image",
    "passport-photo", "resize-signature"]],
] as const;

type Menu = "all" | "convert";

function ToolGroups({ groups, onNavigate }: {
  groups: ReadonlyArray<readonly [string, readonly string[]]>;
  onNavigate: () => void;
}) {
  const { pathname } = useLocation();
  return (
    <div className="header-groups">
      {groups.map(([label, ids]) => (
        <section key={label}>
          <h2>{label}</h2>
          {ids.map(id => (
            <Link
              key={id}
              to={"/" + id}
              onClick={onNavigate}
              aria-current={pathname === "/" + id ? "page" : undefined}
            >
              <ToolIcon id={id} size={26} />
              {tools[id].name}
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}

export const Header = () => {
  const [menu, setMenu] = useState<Menu | null>(null);
  const nav = useRef<HTMLElement>(null);
  const allTrigger = useRef<HTMLButtonElement>(null);
  const convertTrigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const onConversionPage = location.pathname === "/" || conversionGroups.some(
    ([, ids]) => ids.some(id => location.pathname === "/" + id)
  );
  const closeMenus = () => setMenu(null);
  const [isReportIssueOpen, setIsReportIssueOpen] = useState(false);
  const [issueMessage, setIssueMessage] = useState('');
  const [issueEmail, setIssueEmail] = useState('');
  const [issueImage, setIssueImage] = useState<File | null>(null);
  const [isSubmittingIssue, setIsSubmittingIssue] = useState(false);
  const [showIssueThanks, setShowIssueThanks] = useState(false);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try { localStorage.setItem('theme', 'light'); } catch { /* storage disabled */ }
    document.documentElement.dataset.ready='true';
    return ()=>{delete document.documentElement.dataset.ready};
  }, []);

  useEffect(() => {
    setMenu(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setMenu(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      const trigger = menu === "all" ? allTrigger : convertTrigger;
      trigger.current?.focus();
    };
    const desktop = window.matchMedia("(min-width: 64rem)");
    const handleResize = () => setMenu(null);
    desktop.addEventListener("change", handleResize);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      desktop.removeEventListener("change", handleResize);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menu]);

  const openReportIssueModal = useCallback(() => {
    setMenu(null);
    setIssueMessage('');
    setIssueEmail('');
    setIssueImage(null);
    setIsReportIssueOpen(true);
  }, []);

  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(() => {
    window.addEventListener("pdfghar:contact", openReportIssueModal);
    return () => window.removeEventListener("pdfghar:contact", openReportIssueModal);
  }, [openReportIssueModal]);
  useEffect(()=>{ if(isReportIssueOpen) dialog.current?.showModal() },[isReportIssueOpen]);
  const submitIssue = async () => {
    const message = issueMessage.trim();
    if (!message || isSubmittingIssue) return;

    setIsSubmittingIssue(true);
    try {
      const {supabase}=await import("@/lib/supabase");
      if (!supabase) throw new Error("Issue reporting is unavailable.");
      let imagePath: string | null = null;

      if (issueImage) {
        const maxImageBytes = 5 * 1024 * 1024;
        if (issueImage.size > maxImageBytes) {
          alert('Image is too large. Maximum size is 5MB.');
          setIsSubmittingIssue(false);
          return;
        }

        const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[issueImage.type];
        if (!extension) {
          alert("Choose a PNG, JPG or WebP screenshot.");
          return;
        }
        const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
        const uploadPath = `reports/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('issue-images')
          .upload(uploadPath, issueImage);

        if (uploadError) {
          throw new Error(uploadError.message);
        }
        imagePath = uploadPath;
      }

      const { error: insertError } = await supabase
        .from('reported_issues')
        .insert({
          message,
          email: issueEmail.trim() || null,
          page_path: window.location.pathname,
          image_path: imagePath,
          status: 'open',
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      window.dispatchEvent(new Event('reported-issues-updated'));
      setIsReportIssueOpen(false);
      setShowIssueThanks(true);
      window.setTimeout(() => setShowIssueThanks(false), 2500);
    } catch (error) {
      console.error('Failed to submit issue:', error);
      alert("Could not send your report. Please try again later.");
    } finally {
      setIsSubmittingIssue(false);
    }
  };

  const actions = (
    <div className="header-actions">
      <Link className="action-button" to="/blog" onClick={closeMenus}>
        <BookOpen size={15} aria-hidden="true" /> Guidelines
      </Link>
      <button className="action-button" type="button" onClick={openReportIssueModal} aria-haspopup="dialog">
        <AlertTriangle size={15} aria-hidden="true" /> Report Issue
      </button>
    </div>
  );

  return (
    <header className="site-header">
      <div className="header-row">
        <a
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-background focus:p-3"
          href="#content"
          onClick={event => {
            event.preventDefault();
            const main = document.querySelector("main");
            if (main) {
              main.tabIndex = -1;
              main.focus();
              main.scrollIntoView();
            }
          }}
        >
          Skip to content
        </a>
        <Link to="/" className="header-brand" onClick={() => { closeMenus(); window.scrollTo(0, 0); }}>
          <img
            src={import.meta.env.DEV ? "/brand-logo.png" : "/brand.webp"}
            width="516"
            height="120"
            alt="PDF Ghar"
            className="h-8 w-auto object-contain sm:h-10"
          />
        </Link>

        <nav className="header-nav" aria-label="Main navigation" ref={nav}>
          <button
            ref={allTrigger}
            type="button"
            className="header-all"
            aria-expanded={menu === "all"}
            aria-controls={menu === "all" ? "all-tools-menu" : undefined}
            onClick={() => setMenu(menu === "all" ? null : "all")}
          >
            {menu === "all" ? <X size={16} aria-hidden="true" /> : <LayoutGrid size={14} aria-hidden="true" />}
            All Tools
          </button>
          {menu === "all" && (
            <div id="all-tools-menu" className="header-dropdown">
              {actions}
              <ToolGroups groups={allGroups} onNavigate={closeMenus} />
            </div>
          )}
          <div className="header-shortcuts">
            {shortcuts.map(id => (
              <Link
                key={id}
                to={"/" + id}
                onClick={closeMenus}
                aria-current={location.pathname === "/" + id ? "page" : undefined}
              >
                {tools[id].name}
              </Link>
            ))}
            <div className="header-convert">
              <button
                type="button"
                ref={convertTrigger}
                className={onConversionPage ? "current-tool" : undefined}
                aria-expanded={menu === "convert"}
                aria-controls={menu === "convert" ? "convert-menu" : undefined}
                onClick={() => setMenu(menu === "convert" ? null : "convert")}
              >
                Convert PDF <ChevronDown size={15} aria-hidden="true" />
              </button>
              {menu === "convert" && (
                <div id="convert-menu" className="header-dropdown">
                  <ToolGroups groups={conversionGroups} onNavigate={closeMenus} />
                </div>
              )}
            </div>
          </div>
        </nav>
        {actions}
      </div>

      {isReportIssueOpen && (
        <dialog ref={dialog} className="mx-auto my-auto max-w-[95vw] rounded-xl backdrop:bg-black/40" aria-labelledby="report-title" onCancel={e=>{if(isSubmittingIssue)e.preventDefault();else setIsReportIssueOpen(false)}}>
          <div className="w-full max-w-md bg-background rounded-xl border shadow-xl p-5">
            <h2 id="report-title" className="text-lg font-semibold mb-1">{location.pathname==="/contact"?"Contact PDF Ghar":"Report an Issue"}</h2>
            <p className="text-sm text-muted-foreground mb-4">Describe the issue or question. Omit private details.</p>

            <textarea
              aria-label="Message" maxLength={10000}
                  value={issueMessage}
              onChange={(e) => setIssueMessage(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full min-h-[110px] p-3 border rounded-md bg-background text-foreground"
            />
            <input
              aria-label="Email (optional)" type="email" value={issueEmail}
              onChange={(e) => setIssueEmail(e.target.value)}
              placeholder="Your email (optional)"
              className="w-full mt-3 p-2.5 border rounded-md bg-background text-foreground"
            />
            <input
              aria-label="Optional screenshot" type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setIssueImage(e.target.files?.[0] || null)}
              className="w-full mt-3 text-sm"
            />
            {issueImage && (
              <p className="text-xs text-muted-foreground mt-1">
                Attached: {issueImage.name}
              </p>
            )}

            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setIsReportIssueOpen(false)}
                disabled={isSubmittingIssue}
                className="px-3 py-2 text-sm border rounded-md hover:bg-muted/60"
              >
                Cancel
              </button>
              <button
                onClick={submitIssue}
                disabled={!issueMessage.trim() || isSubmittingIssue}
                className="px-3 py-2 text-sm rounded-md bg-primary text-white disabled:opacity-50"
              >
                {isSubmittingIssue ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </div>
        </dialog>
      )}

      {showIssueThanks && (
        <div role="status" className="fixed bottom-5 right-5 z-[70] bg-green-600 text-white px-4 py-2.5 rounded-lg shadow-lg">
          Thank you! Your issue has been submitted.
        </div>
      )}
    </header>
  );
};
