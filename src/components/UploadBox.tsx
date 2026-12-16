import { Plus, ShieldCheck } from "lucide-react";
import { serverLimit } from "@/lib/uploads";
import { CurrentToolIcon } from "./ToolIcon";

interface UploadBoxProps {
  title: string;
  description: string;
  buttonLabel: string;
  limit: typeof serverLimit;
  onChoose: () => void;
  dragging: boolean;
}

export function UploadPrivacyNotice({ local }: { local: boolean }) {
  return (
    <p className="upload-notice upload-privacy">
      <ShieldCheck aria-hidden="true" size={21} strokeWidth={2.25} />
      <strong>
        {local ? "Processed on this device" : "Uploaded files are automatically deleted after conversion."}
      </strong>
    </p>
  );
}

export function UploadBox({ title, description, buttonLabel, limit, onChoose, dragging }: UploadBoxProps) {
  return (
    <div className="upload-box" data-dragging={dragging}>
      <svg className="upload-border" aria-hidden="true">
        <rect width="100%" height="100%" rx="20" fill="none" stroke="currentColor"
          strokeWidth="1.75" strokeDasharray="13 8" />
      </svg>
      <div className="upload-heading">
        <CurrentToolIcon size={42} />
        <h1>{title}</h1>
      </div>
      <p className="upload-description">{description}</p>
      <button type="button" className="upload-choose" onClick={onChoose}>
        <Plus aria-hidden="true" size={22} strokeWidth={3} />
        {buttonLabel}
      </button>
      <p className="upload-hint">or drag and drop here</p>
      <p className="upload-limit">Max file size: {limit.label} per file</p>
      <UploadPrivacyNotice local={limit !== serverLimit} />
    </div>
  );
}
