import { Link, useLocation } from "react-router-dom";

const groups = [
  {
    heading: "More Tools",
    links: [
      ["Compress Image", "/compress-image"],
      ["Passport Photo Maker", "/passport-photo"],
      ["Signature Resizer", "/resize-signature"],
      ["HTML to PDF", "/html-to-pdf"],
      ["PDF to PDF/A", "/pdf-to-pdfa"],
    ],
  },
  {
    heading: "Organize",
    links: [
      ["Merge PDF", "/merge-pdf"],
      ["Split PDF", "/split-pdf"],
      ["Compress PDF", "/compress-pdf"],
      ["Rotate PDF", "/rotate-pdf"],
    ],
  },
  {
    heading: "Company",
    links: [
      ["Guides", "/blog"],
      ["Privacy Policy", "/privacy"],
      ["Terms and Conditions", "/terms"],
      ["About Us", "/about"],
    ],
  },
  { heading: "Support", links: [["Contact", "/contact"]] },
] as const;

export function Footer() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/admin")) return null;

  return (
    <footer className="site-footer">
      <div className="home-width grid items-start gap-9 lg:grid-cols-[1fr_12rem]">
        <nav aria-label="Footer" className="grid grid-cols-[1.15fr_.85fr] gap-x-5 gap-y-7 md:grid-cols-4">
          {groups.map(({ heading, links }) => (
            <div key={heading}>
              <h2 className="mb-3 text-lg font-bold text-foreground lg:text-xl">{heading}</h2>
              <ul>
                {links.map(([label, path]) => (
                  <li key={path}>
                    <Link to={path} aria-current={pathname === path ? "page" : undefined}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mx-auto max-w-48 text-center">
          <Link to="/" className="inline-block" onClick={() => window.scrollTo(0, 0)}>
            <img
              src={import.meta.env.DEV ? "/brand-logo.png" : "/brand.webp"}
              width="516"
              height="120"
              loading="lazy"
              alt="PDF Ghar"
              className="h-10 w-auto mix-blend-multiply"
            />
          </Link>
          <p className="mt-3 border-t border-blue-200 pt-4 text-[.9375rem] leading-relaxed">
            Free PDF and image tools for your phone or computer.
          </p>
        </div>
      </div>
    </footer>
  );
}
