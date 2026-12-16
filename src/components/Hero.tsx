import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

function Feature({ children }: { children: ReactNode }) {
  return (
    <li>
      <CircleCheck size={20} aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export const Hero = () => (
  <section className="home-hero">
    <div className="home-intro">
      <h1>
        Free online <span>PDF</span> and <span>image tools</span><span className="home-period">.</span>
      </h1>
      <ul className="home-features">
        <Feature>Uploaded files are <strong>automatically deleted</strong> after conversion.</Feature>
        <Feature><strong>No login or sign-up</strong> required.</Feature>
        <Feature><strong>Fast conversions</strong> with secure file transfers.</Feature>
        <Feature>Merge PDFs or resize photos <strong>in a few clicks.</strong></Feature>
      </ul>
    </div>
    <img
      src="/pdf-tools-illustration.webp"
      width={1200}
      height={960}
      alt=""
    />
  </section>
);
