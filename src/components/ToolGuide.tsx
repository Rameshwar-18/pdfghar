import { Link, useLocation } from "react-router-dom";
import { guides } from "@/guides";
import { tools } from "@/catalog";

// Share the heading row so both columns start together even when a title wraps.
const guidePanel =
  "grid min-w-0 gap-y-3 rounded-xl border bg-background p-5 md:row-span-2 md:grid-rows-subgrid";

export function ToolGuide() {
  const key = useLocation().pathname.toLowerCase().split("/")[1],
    t = tools[key];
  if (!t) return null;
  return (
    <section lang="en" className="border-t bg-muted/30 text-left">
      <div className="max-w-4xl mx-auto px-5 py-12 space-y-8 leading-7">
        <div className="grid md:grid-cols-2 gap-6">
          <div className={guidePanel}>
            <h2 className="text-xl font-bold">How to use {t.name}</h2>
            <ol className="list-decimal pl-5 space-y-2 marker:text-primary">
              {t.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <aside className={guidePanel}>
            <h2 className="text-xl font-bold">
              {t.format} · Up to {t.local ? 50 : 25} MB per file
            </h2>
            <div className="space-y-2">
              <p>{t.description}</p>
              <p className="text-muted-foreground">{t.example}</p>
            </div>
          </aside>
        </div>
        <div>
          <h2 className="text-xl font-bold mb-3">Frequently asked questions</h2>
          <details className="border-b py-3">
            <summary className="font-medium cursor-pointer">
              {t.question}
            </summary>
            <p className="mt-2">{t.answer}</p>
          </details>
          <details className="border-b py-3">
            <summary className="font-medium cursor-pointer">
              What happens to my files?
            </summary>
            <p className="mt-2">
              {t.local
                ? "Your browser processes the file on this device. Close the tab to release the working copy. Downloads stay on your device."
                : (key === "compress-pdf"
                    ? "KB mode runs on your device. For the other levels, "
                    : "For this conversion, ") +
                  "the server deletes temporary files after transfer, with a one-minute cleanup fallback for abandoned results. Documents are never stored in the database."}
            </p>
          </details>
        </div>
        <nav className="space-y-3">
          <h2 className="text-xl font-bold">Related tools and guides</h2>
          <div className="flex flex-wrap gap-3">
            {t.related.map((id) => (
              <Link
                className="bg-background border rounded-full px-4 py-1 text-primary hover:underline"
                to={"/" + id}
                key={id}
              >
                {tools[id].name}
              </Link>
            ))}
          </div>
          {Object.entries(guides)
            .filter(([, g]) => g.tools.includes(key))
            .map(([id, g]) => (
              <Link
                className="block text-primary underline"
                key={id}
                to={"/blog/" + id}
              >
                {g.title}
              </Link>
            ))}
          <Link className="inline-block text-primary" to="/blog">
            All guides →
          </Link>
        </nav>
      </div>
    </section>
  );
}
