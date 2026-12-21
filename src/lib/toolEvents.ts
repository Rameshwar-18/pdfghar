import { tools } from "@/catalog";
import { monitorOutcome } from "./monitoring";

// The identifier is always a catalog key. Never forward the location, filename or error.
export function startTool(local?: boolean) {
  const tool = location.pathname.split("/")[1].toLowerCase();
  function send(outcome: "start" | "success" | "failed" | "cancelled") {
    if (!Object.prototype.hasOwnProperty.call(tools, tool)) return;
    monitorOutcome(tool, outcome);
    const target = window as Window & { dataLayer?: unknown[] };
    try {
      (target.dataLayer ??= []).push({
        event: "pdfghar_conversion",
        tool,
        mode: (local ?? tools[tool].local) ? "browser" : "server",
        outcome,
      });
    } catch {
      /* Analytics must never interrupt a download. */
    }
  }
  send("start");
  return send;
}
