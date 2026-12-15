// A fresh worker and in-memory filesystem for each conversion.
importScripts("/local/qpdf.js");
self.onmessage = async ({ data }) => {
  try {
    const q = await Module({
      noInitialRun: true,
      locateFile: () => "/local/qpdf.wasm",
      print: () => {},
      printErr: () => {},
    });
    q.FS.writeFile("/in.pdf", new Uint8Array(data.buffer));
    const owner = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    const code = q.callMain([
      "--encrypt",
      data.password,
      owner,
      "256",
      "--",
      "/in.pdf",
      "/out.pdf",
    ]);
    if (code !== 0 && code !== 3) throw Error();
    const out = q.FS.readFile("/out.pdf");
    self.postMessage(out, [out.buffer]);
  } catch {
    self.postMessage(null);
  }
};
