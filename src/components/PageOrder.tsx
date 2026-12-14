import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, GripVertical } from "lucide-react";

export function PageOrder({
  count,
  thumbnails,
  value,
  change,
  hi,
}: {
  count: number;
  thumbnails: string[];
  value: string;
  change: (v: string | null) => void;
  hi: boolean;
}) {
  const source = useRef<number | null>(null);
  const [message, setMessage] = useState("");
  const [offset, setOffset] = useState(0);
  const order = value.trim()
    ? value.split(",").map(Number)
    : Array.from({ length: count }, (_, i) => i + 1);
  const valid =
    order.length === count &&
    new Set(order).size === count &&
    order.every((p) => Number.isInteger(p) && p >= 1 && p <= count);
  const start = Math.min(offset, Math.floor((count - 1) / 12) * 12);
  function move(from: number, to: number) {
    if (!valid || from === to || to < 0 || to >= count) return;
    const next = order.slice();
    const [n] = next.splice(from, 1);
    next.splice(to, 0, n);
    setOffset(Math.floor(to / 12) * 12);
    change(next.join(","));
    setMessage(
      hi
        ? "पन्ना " + n + " अब स्थान " + (to + 1) + " पर है।"
        : "Page " + n + " moved to position " + (to + 1) + " of " + count + ".",
    );
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-sm">
          {hi
            ? "पन्ना खींचें या तीर का उपयोग करें।"
            : "Drag a page or use the arrows to move it."}
        </p>
        <button
          type="button"
          className="text-primary py-2 underline"
          onClick={() => {
            change(null);
            setOffset(0);
            setMessage("");
          }}
        >
          {hi ? "रीसेट" : "Reset"}
        </button>
      </div>
      {!valid ? (
        <p role="alert">
          {hi
            ? "हर पन्ने का नंबर एक बार लिखें।"
            : "Enter every page number once or reset the order."}
        </p>
      ) : (
        <ol
          className="grid grid-cols-2 sm:grid-cols-3 gap-3"
          start={start + 1}
          aria-label="Page order"
        >
          {order.slice(start, start + 12).map((n, i) => {
            const pos = start + i;
            return (
              <li
                key={n}
                draggable
                className="border rounded-xl p-2 cursor-grab bg-muted/40 text-center"
                onDragStart={(e) => {
                  source.current = pos;
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(n));
                }}
                onDragEnd={() => {
                  source.current = null;
                }}
                onDragOver={(e) => {
                  if (source.current !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (source.current === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  move(source.current, pos);
                  source.current = null;
                }}
              >
                <div className="flex justify-center items-center gap-1 text-sm font-semibold">
                  <GripVertical size={15} aria-hidden />
                  {hi ? "पन्ना" : "Page"} {n}
                </div>
                <div className="my-2 h-28 grid place-items-center rounded border bg-white">
                  {thumbnails[n - 1] ? (
                    <img
                      className="h-28 max-w-full object-contain"
                      draggable={false}
                      src={thumbnails[n - 1]}
                      alt=""
                    />
                  ) : (
                    <span className="font-bold text-2xl">{n}</span>
                  )}
                </div>
                <div className="flex justify-center gap-1">
                  {[-1, 1].map((d) => (
                    <button
                      type="button"
                      key={d}
                      className="grid place-items-center rounded w-11 h-11 border bg-white disabled:opacity-40 text-primary"
                      disabled={pos + d < 0 || pos + d >= count}
                      aria-label={
                        "Move page " + n + (d < 0 ? " earlier" : " later")
                      }
                      onClick={() => move(pos, pos + d)}
                    >
                      {d < 0 ? (
                        <ArrowLeft size={17} />
                      ) : (
                        <ArrowRight size={17} />
                      )}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {count > 12 && valid && (
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            disabled={start === 0}
            onClick={() => setOffset(start - 12)}
          >
            Previous
          </button>
          <span>
            {start + 1}–{Math.min(start + 12, count)} / {count}
          </span>
          <button
            type="button"
            disabled={start + 12 >= count}
            onClick={() => setOffset(start + 12)}
          >
            Next
          </button>
        </div>
      )}
      <div role="status" className="text-sm mt-2">
        {message}
      </div>
    </div>
  );
}
