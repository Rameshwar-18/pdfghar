import { createPortal } from "react-dom";

type Props = { open: boolean; statusText: string; onCancel?: () => void };

export function ConversionLoadingOverlay({ open, statusText, onCancel }: Props) {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-background/95 px-6 text-center">
      <div className="mb-5 h-9 w-9 rounded-full border-4 border-muted border-t-primary motion-safe:animate-spin" />
      <p role="status" className="text-lg font-medium">{statusText}</p>
      {onCancel && <button type="button" autoFocus onClick={onCancel}
        className="mt-6 rounded-lg border bg-background px-6 py-3 font-medium hover:bg-muted">Cancel</button>}
    </div>, document.body
  );
}
