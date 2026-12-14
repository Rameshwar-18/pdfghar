import { ArrowUp, ArrowDown } from "lucide-react";
export function MergeOrder({
  files,
  turns,
  change,
  hi,
}: {
  files: File[];
  turns: number[];
  change: (files: File[], turns: number[]) => void;
  hi: boolean;
}) {
  function move(i: number, j: number) {
    const reordered = files.slice(),
      angles = turns.slice();
    [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    [angles[i], angles[j]] = [angles[j], angles[i]];
    change(reordered, angles);
  }
  return (
    <ol className="space-y-3 mb-4">
      {files.map((f, i) => (
        <li key={i} className="rounded-lg bg-muted/50 p-3 text-left">
          <p className="text-sm break-all mb-2">
            {i + 1}. <span>{f.name}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label={"Rotation for file " + (i + 1)}
              className="border rounded px-2 h-11 flex-1 min-w-0"
              value={turns[i]}
              onChange={(e) =>
                change(
                  files,
                  turns.map((v, j) => (i === j ? Number(e.target.value) : v)),
                )
              }
            >
              <option value="0">{hi ? "जैसा है" : "Original"}</option>
              <option value="90">90° ↻</option>
              <option value="180">180°</option>
              <option value="270">90° ↺</option>
            </select>
            <button
              aria-label={"Move file " + (i + 1) + " up"}
              type="button"
              disabled={!i}
              onClick={() => move(i, i - 1)}
              className="border px-2 rounded disabled:opacity-40"
            >
              <ArrowUp size={18} />
            </button>
            <button
              aria-label={"Move file " + (i + 1) + " down"}
              type="button"
              disabled={i === files.length - 1}
              onClick={() => move(i, i + 1)}
              className="border px-2 rounded disabled:opacity-40"
            >
              <ArrowDown size={18} />
            </button>
            <button
              className="text-sm text-primary px-1 underline"
              type="button"
              onClick={() =>
                change(
                  files.filter((_, j) => i !== j),
                  turns.filter((_, j) => i !== j),
                )
              }
            >
              {hi ? "हटाएँ" : "Remove"}
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}
