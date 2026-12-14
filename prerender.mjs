import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { prepareAssets } from "./tool-assets.mjs";
import { render, pages, metadata } from "./dist-ssr/prerender.js";

const template = await readFile("dist/index.html", "utf8");
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const urls = [];
for (const path of [...Object.keys(pages), "/admin", "/404"]) {
  const meta = metadata(path);
  const body = pages[path] ? await render(path) : "";
  if (pages[path]) {
    if (!body.includes("<h1")) throw Error("Missing heading on " + path);
    urls.push("<url><loc>" + meta.url + "</loc></url>");
  }
  const file = "dist" + (path === "/" ? "/index" : path) + ".html";
  await mkdir(dirname(file), { recursive: true });
  const html = template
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
