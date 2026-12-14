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
  !location.search
)
  hydrateRoot(root, app);
else createRoot(root).render(app);
