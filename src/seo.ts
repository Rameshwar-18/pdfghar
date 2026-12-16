import { tools } from "./catalog";
import { guides } from "./guides";
export const pages: Record<string, { title: string; description: string }> = {
  "/": {
    title: "PDF Ghar – Free Online PDF Tools | Merge, Split & Compress",
    description:
      "Merge, split, compress and convert PDFs to Word, Excel or JPG for free. No signup required. Uploaded files are automatically deleted after processing.",
  },
  "/about": {
    title: "About PDF Ghar",
    description:
      "Learn how PDF Ghar helps students and applicants prepare documents using browser and server tools.",
  },
  "/privacy": {
    title: "Privacy Policy",
    description:
      "See which PDF Ghar tools work locally, what the conversion server deletes, and how tool statistics and support messages are handled.",
  },
  "/terms": {
    title: "Terms and Conditions",
    description:
      "Read PDF Ghar’s terms for using files, checking downloads, respecting upload limits and handling protected documents.",
  },
  "/contact": {
    title: "Contact PDF Ghar",
    description:
      "Ask about your privacy, report a conversion error or suggest a tool. Reach PDF Ghar without sending a copy of your document.",
  },
  "/blog": {
    title: "PDF and Image Guides for Applications",
    description:
      "Step-by-step guides to preparing scans, signatures and PDF uploads for exams, college and job applications.",
  },
  ...Object.fromEntries(Object.entries(tools).map(([id, t]) => ["/" + id, t])),
  ...Object.fromEntries(
    Object.entries(guides).map(([id, g]) => ["/blog/" + id, g]),
  ),
};
export function metadata(path: string) {
  const page = pages[path],
    tool = tools[path.slice(1)],
    article = path.startsWith("/blog/");
  const pageTitle = page?.title ?? (path === "/admin" ? "Admin" : "Page not found");
  const title = path === "/" ? pageTitle : pageTitle + " | PDF Ghar";
  const description = page?.description ?? "";
  const url = "https://pdfghar.in" + path;
  const schema = page
    ? {
        "@context": "https://schema.org",
        "@type": tool
          ? "WebApplication"
          : article
            ? "Article"
            : path === "/"
              ? "WebSite"
              : path === "/blog"
                ? "CollectionPage"
                : path === "/about"
                  ? "AboutPage"
                  : path === "/contact"
                    ? "ContactPage"
                    : "WebPage",
        name: tool?.name ?? (path === "/" ? "PDF Ghar" : page.title),
        url,
        description,
        inLanguage: "en-IN",
        ...(tool
          ? {
              applicationCategory: "UtilitiesApplication",
              operatingSystem: "Any",
              offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
            }
          : {}),
        ...(article
          ? {
              headline: page.title,
              author: {
                "@type": "Organization",
                name: "PDF Ghar",
                url: "https://pdfghar.in/",
              },
            }
          : {}),
      }
    : null;
  return {
    title,
    description,
    url,
    robots: page ? "index, follow" : "noindex, nofollow",
    type: article ? "article" : "website",
    json: JSON.stringify(schema).replace(/</g, "\\u003c"),
  };
}

export function fillSeoTemplate(html: string, meta: ReturnType<typeof metadata>) {
  return html.replace(/__SEO_(\w+)__/g, (_, key: keyof typeof meta) => {
    if (key === "json") return meta.json;
    return meta[key].replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  });
}
