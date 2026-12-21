import type { DatadogRum, RumBeforeSend } from "@datadog/browser-rum-slim";
import { pages } from "../seo";

// Public identifiers from the US5 browser snippet. Never use an API key here.
const applicationId = "4f3bf74e-6cbe-477b-85b0-97b364680c78";
const clientToken = "pubfa5f466a2bce250672f0c4dcee7f6c41";
let rum: DatadogRum | undefined;
let activePath = "";
let loading = false;

// View events cannot be dropped. Reconstruct their URL from the public catalog,
// including when an earlier view is flushed after a route change.
const filterEvent: RumBeforeSend = (event) => {
  const path = event.view.name;
  const safe =
    path && Object.prototype.hasOwnProperty.call(pages, path) ? path : "/";
  event.view.name = safe;
  event.view.url = "https://pdfghar.in" + safe;
  event.view.referrer = "";
  if (event.type === "view") {
    const lcp = event.view.performance?.lcp;
    if (lcp?.resource_url) lcp.resource_url = "";
    return true;
  }
  // Drop raw errors, stack traces, network details and automatic interactions.
  return (
    event.type === "action" &&
    event.action.type === "custom" &&
    /^conversion_(start|success|failed|cancelled)$/.test(
      event.action.target?.name ?? "",
    )
  );
};

export function monitorPage(pathname: string, search: string, hash: string) {
  if (
    !import.meta.env.PROD ||
    !["https://pdfghar.in", "https://www.pdfghar.in"].includes(location.origin)
  )
    return;
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const allowed =
    Object.prototype.hasOwnProperty.call(pages, path) &&
    !/(access_token|refresh_token|token_hash|code|password)=/i.test(
      search + hash,
    );
  if (!allowed) {
    activePath = "";
    rum?.setTrackingConsent("not-granted");
    return;
  }
  if (activePath === path) return;
  activePath = path;
  if (rum) {
    rum.setTrackingConsent("granted");
    rum.startView(path);
    return;
  }
  if (loading) return;
  loading = true;
  void import("@datadog/browser-rum-slim")
    .then(({ datadogRum }) => {
      if (!activePath) return;
      datadogRum.init({
        applicationId,
        clientToken,
        site: "us5.datadoghq.com",
        service: "pdfghar-web",
        env: "production",
        sessionSampleRate: 10,
        sessionReplaySampleRate: 0,
        telemetrySampleRate: 0,
        trackAnonymousUser: false,
        useSecureSessionCookie: true,
        trackViewsManually: true,
        trackUserInteractions: false,
        trackResources: false,
        trackLongTasks: false,
        defaultPrivacyLevel: "mask",
        beforeSend: filterEvent,
      });
      rum = datadogRum;
      rum.startView(activePath);
    })
    .catch(() => {
      // An unavailable monitoring chunk must never block the converter.
    })
    .finally(() => {
      loading = false;
    });
}

export function monitorOutcome(
  tool: string,
  outcome: "start" | "success" | "failed" | "cancelled",
) {
  if (!rum || activePath !== "/" + tool) return;
  try {
    rum.addAction("conversion_" + outcome, { tool });
  } catch {
    // A monitoring error must not affect GA4 or the download.
  }
}
