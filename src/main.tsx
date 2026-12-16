import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

import { BrowserRouter } from "react-router-dom";
const root = document.getElementById("root")!;
// Amplify serves both the static file and its clean URL. Use the path
// stamped by prerendering before the router or analytics sees the alias.
const route = root.dataset.path;
if (
  route &&
  location.pathname === (route === "/" ? "/index" : route) + ".html"
) {
  history.replaceState(history.state, "", route + location.search + location.hash);
}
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
