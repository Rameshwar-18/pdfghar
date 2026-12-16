import { renderToPipeableStream } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { PassThrough } from "node:stream";
import App from "./App";
export { pages, metadata, fillSeoTemplate } from "./seo";

export function render(path: string) {
  return new Promise<string>((resolve, reject) => {
    const out = new PassThrough();
    let html = "";
    out.setEncoding("utf8");
    out
      .on("data", (chunk) => (html += chunk))
      .on("end", () => resolve(html))
      .on("error", reject);
    const stream = renderToPipeableStream(
      <StaticRouter location={path}>
        <App />
      </StaticRouter>,
      {
        onAllReady() {
          stream.pipe(out);
        },
        onError: reject,
      },
    );
  });
}
