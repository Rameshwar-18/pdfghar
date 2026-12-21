import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { pages } from "@/seo";

const copy = {
  "/privacy": [
    [
      "Where your documents go",
      "Browser tools work on this device. Server conversions send the selected document over HTTPS to the PDF Ghar conversion service. For example, Merge PDF runs locally, while PDF to Word uses the server. Compress PDF uses the browser for a KB target and the server for compression levels.",
    ],
    [
      "Temporary files and downloads",
      "The server removes working files after transfer and uses a one-minute cleanup fallback for abandoned results. We do not save converted documents or source files in our database. Copies you download stay on your device until you remove them.",
    ],
    [
      "Usage and diagnostic data",
      "The server records conversion statistics such as the tool, outcome, processing time and date. The site uses Google Tag Manager and samples page performance and conversion outcomes with Datadog. We disable session replay and automatic click recording. Tool events include the tool name, processing mode and outcome, and exclude your file name, document content and password. Hosting and analytics services may process connection information such as your IP address and browser type.",
    ],
    [
      "When you contact us",
      "Your message, page path, optional email and any screenshot you choose to send are stored separately in Supabase for support. The conversion cleanup timer does not cover reports. Remove identifiers from screenshots and never attach personal documents. Use Contact to ask about a report or request its removal.",
    ],
  ],
  "/terms": [
    [
      "Using PDF Ghar",
      "Use these free tools only with files you are authorised to process. Keep a copy of the original. Use Unlock PDF only with permission and the correct password.",
    ],
    [
      "Checking results",
      "Review every download before you share it or submit a form. Conversion can change fonts, signatures, links and page layout. OCR may misread numbers or names. For official applications, follow the receiving organisation’s current instructions.",
    ],
    [
      "Fair use",
      "Respect the file limits shown on each page. Do not submit harmful files, disrupt the service, automate bulk uploads or bypass access and rate limits. A busy service may ask you to try again.",
    ],
    [
      "Your documents",
      "You keep your rights to your files. Choose a browser tool if your documents must stay on your device. The privacy policy explains when a file is sent to the server and how support reports are handled.",
    ],
  ],
  "/contact": [
    [
      "Tell us what happened",
      "For help with a conversion, tell us the tool name, device, browser, approximate file size and what you expected. If you saw an error, include its wording. For privacy questions or suggestions, start the message with the topic.",
    ],
    [
      "Protect your details",
      "You can send a message without an email address. Include an email if you would like a reply. Leave out passwords, identification numbers and document contents. A cropped screenshot of the error is optional.",
    ],
  ],
};

export default function Info({ path }: { path: keyof typeof copy }) {
  return (
    <>
      <Header />
      <main id="content" className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
        <Link to="/" className="action-button">
          ← All tools
        </Link>
        <h1 className="mt-5 text-4xl font-bold">{pages[path].title}</h1>
        {path !== "/contact" && (
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated 14 December 2026
          </p>
        )}
        {copy[path].map(([title, body]) => (
          <section key={title} className="mt-8">
            <h2 className="text-xl font-semibold mb-2">{title}</h2>
            <p className="leading-7">{body}</p>
          </section>
        ))}
        {path === "/privacy" && import.meta.env.VITE_GUIDE_ADS && (
          <section className="mt-8">
            <h2 className="text-xl font-semibold mb-2">Advertising on guides</h2>
            <p className="leading-7">
              Google AdSense and its partners may use cookies, device identifiers and your IP
              address to serve, personalize and measure ads on guide articles. Cookies may
              reflect visits to this and other sites. We do not send your documents or file
              names to AdSense. Learn how{" "}
              <a className="underline" href="https://policies.google.com/technologies/partner-sites">Google uses data</a>
              {" "}or manage personalized ads in{" "}
              <a className="underline" href="https://myadcenter.google.com/">My Ad Center</a>.
            </p>
          </section>
        )}
        {path === "/contact" && (
          <button
            type="button"
            className="mt-7 rounded-lg bg-primary text-white px-5 py-3 font-semibold"
            onClick={() => window.dispatchEvent(new Event("pdfghar:contact"))}
          >
            Write to PDF Ghar
          </button>
        )}
        <nav
          aria-label="Further information"
          className="mt-10 flex flex-wrap gap-3 border-t pt-6"
        >
          {Object.keys(copy)
            .filter((p) => p !== path)
            .map((p) => (
              <Link className="action-button" key={p} to={p}>
                {pages[p].title}
              </Link>
            ))}
        </nav>
      </main>
    </>
  );
}
