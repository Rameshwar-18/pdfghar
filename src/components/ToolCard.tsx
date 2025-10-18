import { LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";

interface ToolCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to: string;
  iconBgColor: string;
  iconColor: string;
}

export const ToolCard = ({ title, description, icon: Icon, to, iconBgColor, iconColor }: ToolCardProps) => {
  return (
    <Link to={to} className="group">
      <Card className="h-full hover:shadow-lg transition-smooth cursor-pointer border border-border bg-background">
        <CardHeader className="space-y-4">
          <div 
            className="w-16 h-16 rounded-lg flex items-center justify-center transition-smooth group-hover:scale-110"
            style={{ backgroundColor: iconBgColor }}
          >
            <Icon className="h-8 w-8" style={{ color: iconColor }} strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <CardTitle className="text-xl font-semibold text-foreground">{title}</CardTitle>
            <CardDescription className="text-sm text-muted-foreground leading-relaxed">
              {description}
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
    </Link>
  );
};
