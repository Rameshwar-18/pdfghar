import { useLocation } from "react-router-dom";
import { toolIcons, type DocumentSymbol } from "@/toolIcons";

interface IconProps {
  size?: number;
  className?: string;
}

export function DocumentIcon({
  badge: Badge, color, fromPdf, size = 48, className = "",
}: DocumentSymbol & IconProps) {
  return (
    <span
      className={`tool-icon ${className}`}
      style={{ color, fontSize: size }}
      data-from-pdf={fromPdf}
      aria-hidden="true"
    >
      <span className="tool-icon-sheet" />
      <span className="tool-icon-badge">
        {typeof Badge === "string" ? <span>{Badge}</span> : <Badge strokeWidth={2.4} />}
      </span>
    </span>
  );
}

export function ToolIcon({ id, ...props }: IconProps & { id: string; color?: string }) {
  return <DocumentIcon {...toolIcons[id]} {...props} />;
}

export function CurrentToolIcon(props: IconProps) {
  const id = useLocation().pathname.toLowerCase().split("/")[1];
  return <ToolIcon id={id} {...props} />;
}
