import { ToolIcon } from "@/components/ToolIcon";
import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { guides } from "@/guides";
import { tools } from "@/catalog";
import { useEffect, useRef } from "react";

function GuideAd() {
  const slot = useRef<HTMLModElement>(null);
  useEffect(() => {
    const el = slot.current;
    if (!el || el.dataset.requested || /access_token=|refresh_token=/.test(location.hash)) return;
    el.dataset.requested = "true";
    if (!document.getElementById("guide-adsense")) {
      const script = document.createElement("script");
      script.id = "guide-adsense";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8971009436681744";
      document.head.appendChild(script);
    }
    const ads = window as Window & { adsbygoogle?: { push: (ad: object) => void } };
    ads.adsbygoogle ??= new Array<object>();
    ads.adsbygoogle.push({});
  }, []);

  return (
    <aside aria-label="Advertisement" className="border-t pt-8 text-center text-sm text-muted-foreground">
      Advertisement
      <ins ref={slot} className="adsbygoogle" style={{ display: "block" }}
        data-ad-client="ca-pub-8971009436681744" data-ad-slot="3768709136"
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

export default function Guides({ slug }: { slug?: string }) {
  const article = slug && guides[slug];
  return (
    <>
      <Header />
      <main id="content" className="max-w-3xl px-5 py-12 mx-auto space-y-8">
        <Link className="action-button" to={article ? "/blog" : "/"}>
          ← {article ? "All guides" : "All tools"}
        </Link>
        <h1 className="font-bold text-3xl sm:text-4xl">
          {article ? article.title : "PDF Ghar guides"}
        </h1>
        {article ? (
          <>
            <p className="text-lg text-muted-foreground">
              {article.description}
            </p>
            {article.sections.map(([title, body]) => (
              <section key={title}>
                <h2 className="text-xl font-semibold mb-2">{title}</h2>
                <p className="leading-7">{body}</p>
              </section>
            ))}
            <nav className="flex gap-4 flex-wrap">
              {article.tools.map((id) => (
                <Link key={id} className="inline-flex items-center gap-2 text-primary underline" to={"/" + id}>
                  <ToolIcon id={id} size={26} />
                  {tools[id].name}
                </Link>
              ))}
            </nav>
            {import.meta.env.VITE_GUIDE_ADS && <GuideAd key={slug} />}
          </>
        ) : (
          Object.entries(guides).map(([id, g]) => (
            <Link
              key={id}
              to={"/blog/" + id}
              className="block border rounded-xl p-6 hover:border-primary"
            >
              <h2 className="text-xl font-semibold mb-2 text-primary">
                {g.title}
              </h2>
              <p>{g.description}</p>
            </Link>
          ))
        )}
      </main>
    </>
  );
}
