import { ArrowRight, BookOpen, Cloud, Laptop, ShieldCheck, Trash2, UserCheck, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/catalog";
import { Header } from "@/components/Header";
import { DocumentIcon } from "@/components/ToolIcon";

const benefits = [
  {
    badge: Trash2,
    color: "#099878",
    title: "Uploaded files are automatically deleted after conversion.",
    description: "Our server removes its temporary copies once the transfer finishes. The file you download stays on your device.",
  },
  {
    badge: UserCheck,
    color: "#137dcc",
    title: "No login or sign-up required.",
    description: "Choose a tool, add your files and download the result without entering an email address or creating a password.",
  },
  {
    badge: Zap,
    color: "#087e9b",
    title: "Fast conversions with secure file transfers.",
    description: "Many tools run right in your browser, saving upload time. For server conversions, HTTPS encrypts your files in transit.",
  },
];

export default function About() {
  return (
    <>
      <Header />
      <main id="content" className="about-page home-width">
        <section className="about-intro" aria-labelledby="about-title">
          <div>
            <h1 id="about-title">About <span>PDF Ghar</span><span className="about-period">.</span></h1>
            <p>
              <strong>Ghar</strong> means “home” in Hindi. PDF Ghar brings {Object.keys(tools).length} free
              PDF and image tools together in one place.
            </p>
            <p>
              You can prepare a job application, organise class notes or resize a photo
              right in your browser. All you need is a phone or computer. No account or
              installation required.
            </p>
            <div className="about-actions">
              <Link className="action-button" to="/blog">
                <BookOpen size={18} aria-hidden="true" /> Read our guides
              </Link>
              <Link className="about-link" to="/contact">
                Contact us <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <img src="/about-illustration.svg" alt="" width="560" height="380" />
        </section>

        <section className="about-benefits" aria-labelledby="benefits-title">
          <h2 id="benefits-title">Why choose PDF Ghar?</h2>
          <div className="about-benefit-list">
            {benefits.map(({ badge, color, title, description }) => (
              <article key={title}>
                <DocumentIcon badge={badge} color={color} size={42} />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="about-privacy" aria-labelledby="privacy-title">
          <div>
            <ShieldCheck aria-hidden="true" size={42} />
            <h2 id="privacy-title">What happens to your files?</h2>
            <p>Look for the shield below the file picker to see how each tool handles your document.</p>
            <Link className="about-link" to="/privacy">
              Read our privacy policy <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div>
            <h3><Laptop aria-hidden="true" /> On your device</h3>
            <p>
              Tools like Merge PDF and Passport Photo Maker run in your browser.
              Your files stay on your device.
            </p>
            <h3><Cloud aria-hidden="true" /> On our server</h3>
            <p>
              Tools like PDF to Word send your file over HTTPS. Our server deletes
              temporary files after the transfer and clears abandoned results after one minute.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
