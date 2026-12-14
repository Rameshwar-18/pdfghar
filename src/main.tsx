import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

import { BrowserRouter } from "react-router-dom";
const root = document.getElementById("root")!;
const app = (
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
if (
  root.dataset.path === (location.pathname.replace(/\/$/, "") || "/") &&
  root.hasChildNodes() &&
  // Campaign parameters don't change prerendered content. Homepage search does.
  !(
    location.pathname === "/" &&
    new URLSearchParams(location.search).get("q")?.trim()
  )
)
  hydrateRoot(root, app);
else createRoot(root).render(app);
