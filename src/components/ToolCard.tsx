import { LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";

interface ToolCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to: string;
  color: string;
}

export const ToolCard = ({ title, description, icon: Icon, to, color }: ToolCardProps) => {
  return (
    <Link to={to} className="group">
      <Card className="h-full hover:scale-105 cursor-pointer border-2 hover:border-primary/50">
        <CardHeader>
          <div 
            className="mb-4 w-12 h-12 rounded-lg flex items-center justify-center group-hover:scale-110 transition-smooth shadow-lg"
            style={{ background: color }}
          >
            <Icon className="h-6 w-6 text-primary-foreground" />
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="text-base">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <span className="text-primary text-sm font-medium group-hover:underline">
            Select files →
          </span>
        </CardContent>
      </Card>
    </Link>
  );
};
