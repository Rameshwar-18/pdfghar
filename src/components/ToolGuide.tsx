import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ChevronDown, Files, Lightbulb, LockKeyhole, Rocket, Trophy, Wrench,
  type LucideIcon,
} from "lucide-react";
import { tools } from "@/catalog";
import { ToolIcon } from "./ToolIcon";

type Feature = [icon: LucideIcon, heading: string, body: ReactNode];
type Question = [question: string, answer: ReactNode];

const downloadQuestion: Question = [
  "Where can I find my download?",
  "Open the downloads list in your browser, or look in the Downloads folder in your device’s file manager. If you chose a different folder when saving, check there.",
];

function toolFeatures(id: string): Feature[] {
  const tool = tools[id];
  const processing = id === "compress-pdf"
    ? "Choose a KB target to process the PDF on your device. The preset compression levels send the PDF to our server."
    : tool.local
      ? "Your browser processes the file on this device. Keep this tab open until the download finishes."
      : "PDF Ghar sends your file to its conversion server over HTTPS. Keep your internet connection active until the download finishes.";

  return [
    [Trophy, tool.name, tool.description],
    [Rocket, "When to use it", tool.example],
    [LockKeyhole, "Where processing happens", processing],
    [Lightbulb, "A tip for better results", tool.tip],
    [Files, "Supported files", <>Choose a file in {tool.format.replace(", ", " or ")} format. The limit is {tool.local ? 50 : 25} MB per file. Keep the original until you’ve checked your download.</>],
    [Wrench, "Related tools",
      <nav className="guide-links" aria-label="Related tools">
        {tool.related.map((slug) => (
          <Link className="action-button" key={slug} to={"/" + slug}>
            <ToolIcon id={slug} size={20} color="currentColor" />
            {tools[slug].name}
          </Link>
        ))}
      </nav>],
  ];
}

function toolQuestions(id: string): Question[] {
  const tool = tools[id];
  const cleanup = tool.local
    ? "Your file stays on this device. Close the tab to release the working copy. The file you downloaded stays on your device."
    : (id === "compress-pdf" ? "KB mode runs on your device. For preset levels, the server" : "The server") +
      " deletes temporary files after transfer. A cleanup task removes abandoned results after one minute. PDF Ghar does not save your documents in its database.";

  return [
    [tool.question, tool.answer],
    [`Is ${tool.name} free to use?`, "Yes. You can select your file, process it and download the result without a subscription or an account."],
    [`Can I use ${tool.name} on my phone?`, "Yes. Open this page in your mobile browser and select the file from your device. Keep the tab open until the download finishes."],
    downloadQuestion,
    ["What happens to my files?", cleanup],
  ];
}

export function ToolGuide() {
  const id = useLocation().pathname.toLowerCase().split("/")[1];
  const tool = tools[id];
  if (!tool) return null;

  const { labels, steps } = tool;
  const features = toolFeatures(id);
  const questions = toolQuestions(id);

  return (
    <div className="page-guide" key={id}>
      <div className="guide-panel">
        <section className="guide-steps" aria-labelledby="steps-title">
          <h2 id="steps-title">How to {tool.action}</h2>
          <ol>
            {steps.map((text, index) => (
              <li key={labels[index]}>
                <span aria-hidden="true">{index + 1}</span>
                <h3>{labels[index]}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="guide-features" aria-label={tool.name + " details"}>
          {features.map(([Icon, title, body]) => (
            <div key={title}>
              <h2><Icon aria-hidden="true" strokeWidth={1.65} />{title}</h2>
              <div>{body}</div>
            </div>
          ))}
        </section>
      </div>

      <section className="guide-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">{tool.name} FAQs</h2>
        {questions.map(([question, answer]) => (
          <details key={question} name="guide-faq">
            <summary>{question}<ChevronDown aria-hidden="true" strokeWidth={1.6} /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
