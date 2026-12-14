import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { prepareAssets } from "./tool-assets.mjs";
import { render, pages, metadata } from "./dist-ssr/prerender.js";

const template = await readFile("dist/index.html", "utf8");
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const manifest = JSON.parse(await readFile("dist/route-assets.json", "utf8"));
await unlink("dist/route-assets.json");
const urls = [];
for (const path of [...Object.keys(pages), "/admin", "/404"]) {
  const meta = metadata(path);
  const body = pages[path] || path === "/404" ? await render(path) : "";
  if (pages[path]) {
    if (!body.includes("<h1")) throw Error("Missing heading on " + path);
    urls.push("<url><loc>" + meta.url + "</loc></url>");
  }
  const file = "dist" + (path === "/" ? "/index" : path) + ".html";
  await mkdir(dirname(file), { recursive: true });
  const pageKey =
    path === "/"
      ? "Index"
      : path === "/admin"
        ? "Admin"
        : path === "/hi"
          ? "Hindi"
          : path === "/404"
            ? "NotFound"
            : path.startsWith("/blog")
              ? "Guides"
              : ["/privacy", "/terms", "/contact"].includes(path)
                ? "Info"
                : path === "/rotate-and-merge-pdf"
                  ? "MergePDF"
                  : path.slice(1).replaceAll("-", "");
  const route =
    Object.entries(manifest).find(
      ([key]) =>
        key.toLowerCase() === "src/pages/" + pageKey.toLowerCase() + ".tsx",
    )?.[1] ?? manifest["src/pages/LocalTool.tsx"];
  const modules = new Set();
  function collect(entry) {
    if (!entry || modules.has(entry.file)) return;
    modules.add(entry.file);
    for (const dep of entry.imports ?? []) collect(manifest[dep]);
  }
  collect(route);
  const preload = [...modules]
    .filter((file) => file.endsWith(".js") && !template.includes("/" + file))
    .map(
      (file) => '<link rel="modulepreload" crossorigin href="/' + file + '">',
    )
    .join("\n");
  const html = template
    .replace(
      '<html lang="en">',
      path === "/hi" ? '<html lang="hi">' : '<html lang="en">',
    )
    .replace("</head>", preload + "\n</head>")
    .replace(/__SEO_(\w+)__/g, (_, key) =>
      key === "json" ? meta.json : escape(meta[key]),
    )
    .replace(
      '<div id="root"></div>',
      () => '<div id="root" data-path="' + path + '">' + body + "</div>",
    );
  await writeFile(file, html);
}
await writeFile(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join("\n") +
    "\n</urlset>",
);
console.log("Rendered", urls.length, "public pages");
await prepareAssets("dist");
