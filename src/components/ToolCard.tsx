import { Link } from "react-router-dom";
import { toolIcons } from "@/toolIcons";
import { ToolIcon } from "./ToolIcon";

interface ToolCardProps {
  title: string;
  description: string;
  to: string;
}

export const ToolCard = ({ title, description, to }: ToolCardProps) => {
  const id = to.slice(1);
  return (
    <Link to={to} className="home-tool" style={{ color: toolIcons[id].color }}>
      <ToolIcon id={id} />
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </Link>
  );
};
