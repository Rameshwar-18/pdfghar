import { PageOrder } from "@/components/PageOrder";
import { startTool } from "@/lib/toolEvents";
import { useHindi } from "@/hindi";
import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Header } from "@/components/Header";
import { ToolGuide } from "@/components/ToolGuide";
import { tools } from "@/catalog";
import { browserLimit } from "@/lib/uploads";
import { downloadFile } from "@/lib/conversionUtils";
import { bytes, resize } from "@/lib/size";
import { protect, recognise, editPages } from "@/lib/localPdf";
import { usePdfPreview } from "@/hooks/usePdfPreview";
import { Upload } from "lucide-react";

export default function LocalTool({ id }: { id: string }) {
  const hi = useHindi();
  const t = tools[id],
    image = t.format.includes("JPG"),
    photo = id === "passport-photo",
    signature = id === "resize-signature",
    pages = id === "remove-pdf-pages" || id === "organize-pdf";
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [width, setWidth] = useState(photo ? 413 : 140),
    [height, setHeight] = useState(photo ? 531 : 60);
  const [kb, setKb] = useState(signature ? 20 : photo ? 50 : 200),
    [position, setPosition] = useState(50);
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const [list, setList] = useState<string | null>(null),
    [start, setStart] = useState(1);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file || !image) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file, image]);
  const organize = id === "organize-pdf";
  const { pageCount, thumbnails, error } = usePdfPreview(
    pages ? file : null,
    organize ? 12 : 0,
    0.24,
  );
  const order =
    list ??
    (organize
      ? Array.from({ length: pageCount }, (_, i) => i + 1).join(",")
      : "");
  const { getInputProps, getRootProps, open } = useDropzone({
    ...browserLimit.options,
    multiple: false,
    noClick: true,
    noKeyboard: true,
    disabled: busy,
    accept: image
      ? { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"] }
      : { "application/pdf": [".pdf"] },
    onDropAccepted: ([next]) => {
      setFile(next);
      setStatus("");
      setList(null);
      setPassword("");
      setConfirm("");
    },
  });
  async function run() {
    if (!file || busy) return;
    setBusy(true);
    const finish = startTool();
    setStatus("Processing locally…");
    try {
      let output: Blob;
      if (image)
        output = await resize(
          file,
          bytes(kb),
          photo || signature ? width : 0,
          photo || signature ? height : 0,
          photo ? position : undefined,
        );
      else if (id === "protect-pdf") {
        if (password !== confirm) throw Error("Passwords must match.");
        output = await protect(file, password);
        setPassword("");
        setConfirm("");
      } else if (id === "ocr-pdf") output = await recognise(file, setStatus);
      else output = await editPages(file, id, order, start);
      downloadFile(
        output,
        id + (image ? ".jpg" : id === "ocr-pdf" ? ".txt" : ".pdf"),
      );
      setStatus(
        "Download ready · " + output.size.toLocaleString("en-IN") + " bytes",
      );
      finish("success");
    } catch (e) {
      finish("failed");
      setStatus(
        e instanceof Error ? e.message : "Check the file and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const field =
    "w-full block border bg-white rounded-lg px-3 py-2 mt-1 text-base";
  return (
    <>
      <Header />
      <main className="max-w-2xl mx-auto text-center py-12 px-4 sm:py-20">
        <h1 className="font-bold text-3xl sm:text-4xl">{hi?.[0] ?? t.name}</h1>
        <p className="mt-4 mb-8 text-muted-foreground">
          {hi?.[1] ?? t.description}
        </p>
        <form
          {...getRootProps()}
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
          className="rounded-3xl border border-dashed p-6 sm:p-10"
        >
          <input
            aria-label={hi ? "इनपुट फ़ाइल" : "Choose input file"}
            {...getInputProps()}
          />
          <Upload className="mx-auto mb-4 text-muted-foreground" />
          <button
            type="button"
            onClick={open}
            disabled={busy}
            className="px-8 py-3 bg-primary text-white rounded-lg font-semibold"
          >
            {hi
              ? file
                ? "फ़ाइल बदलें"
                : "फ़ाइल चुनें"
              : file
                ? "Replace file"
                : "Choose " + t.format}
          </button>
          <p className="text-sm mt-4 text-muted-foreground">
            Max file size: 50 MB per file
          </p>
          <p className="text-sm text-muted-foreground">
            {hi ? "इसी डिवाइस पर" : "Processed on this device"}
          </p>
          {file && (
            <fieldset
              disabled={busy}
              className="text-left space-y-4 mt-6 min-w-0"
            >
              <p className="break-all font-semibold">{file.name}</p>
              {image && (
                <>
                  {(photo || signature) && (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <label>
                          {hi ? "चौड़ाई (px)" : "Width (px)"}
                          <input
                            className={field}
                            type="number"
                            min="1"
                            max="4096"
                            required
                            value={width || ""}
                            onChange={(e) => setWidth(+e.target.value)}
                          />
                        </label>
                        <label>
                          {hi ? "ऊँचाई (px)" : "Height (px)"}
                          <input
                            className={field}
                            type="number"
                            min="1"
                            max="4096"
                            required
                            value={height || ""}
                            onChange={(e) => setHeight(+e.target.value)}
                          />
                        </label>
                      </div>
                      {url && width > 0 && height > 0 && (
                        <img
                          src={url}
                          alt="Crop preview"
                          className="mx-auto ring-1 ring-border"
                          style={{
                            width: Math.min(280, (280 * width) / height),
                            maxWidth: "100%",
                            aspectRatio: width + "/" + height,
                            objectFit: photo ? "cover" : "contain",
                            objectPosition: position + "% " + position + "%",
                          }}
                        />
                      )}
                      {photo && (
                        <label className="block">
                          {hi ? "फ़ोटो की स्थिति" : "Crop position"}
                          <input
                            className="block w-full"
                            type="range"
                            value={position}
                            onChange={(e) => setPosition(+e.target.value)}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <label className="block">
                    {hi ? "अधिकतम आकार (KB)" : "Maximum JPG size (KB)"}
                    <input
                      className={field}
                      type="number"
                      required
                      min="1"
                      max="50000"
                      value={kb || ""}
                      onChange={(e) => setKb(+e.target.value)}
                    />
                  </label>
                </>
              )}
              {error && <p role="alert">{error}</p>}
              {organize && pageCount > 0 && (
                <PageOrder
                  count={pageCount}
                  value={order}
                  change={setList}
                  thumbnails={thumbnails}
                  hi={!!hi}
                />
              )}
              {pages && (
                <label className="block">
                  {hi
                    ? organize
                      ? "नया क्रम"
                      : "हटाने वाले पन्ने"
                    : organize
                      ? "New order"
                      : "Pages to remove"}{" "}
                  {pageCount ? "(" + pageCount + " pages)" : ""}
                  <input
                    className={field}
                    required
                    value={order}
                    placeholder={id === "organize-pdf" ? "3,1,2" : "2,4"}
                    onChange={(e) => setList(e.target.value)}
                  />
                  <small>
                    {t.steps[1]} Check links and forms after saving.
                  </small>
                </label>
              )}
              {id === "protect-pdf" && (
                <>
                  <label className="block">
                    {hi ? "नया पासवर्ड" : "New password"}
                    <input
                      className={field}
                      required
                      minLength={8}
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    {hi ? "पासवर्ड दोहराएँ" : "Confirm password"}
                    <input
                      className={field}
                      required
                      type="password"
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                    />
                  </label>
                </>
              )}
              {id === "number-pdf-pages" && (
                <label className="block">
                  {hi ? "पहला नंबर" : "Start at"}
                  <input
                    className={field}
                    type="number"
                    min="1"
                    max="99999"
                    required
                    value={start || ""}
                    onChange={(e) => setStart(+e.target.value)}
                  />
                </label>
              )}
              <button
                className="w-full py-3 bg-primary rounded-lg font-semibold text-white disabled:opacity-50"
                type="submit"
              >
                {hi
                  ? busy
                    ? "कृपया प्रतीक्षा करें…"
                    : "बनाएँ और डाउनलोड करें"
                  : busy
                    ? "Working…"
                    : "Create and download"}
              </button>
            </fieldset>
          )}
          <p role="status" className="mt-3 text-sm break-words">
            {status}
          </p>
        </form>
      </main>
      <ToolGuide />
    </>
  );
}
