import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export const Header = () => {
  return (
    <header className="border-b bg-background sticky top-0 z-50">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-1 group">
              <span className="text-2xl font-bold">I</span>
              <Heart className="h-5 w-5 fill-destructive text-destructive" />
              <span className="text-2xl font-bold">PDF</span>
            </Link>
            <nav className="hidden lg:flex items-center gap-6">
              <Link to="/merge" className="text-sm font-medium hover:text-primary transition-smooth">
                MERGE PDF
              </Link>
              <Link to="/split" className="text-sm font-medium hover:text-primary transition-smooth">
                SPLIT PDF
              </Link>
              <Link to="/compress" className="text-sm font-medium hover:text-primary transition-smooth">
                COMPRESS PDF
              </Link>
              <Link to="/" className="text-sm font-medium hover:text-primary transition-smooth">
                CONVERT PDF
              </Link>
              <Link to="/" className="text-sm font-medium hover:text-primary transition-smooth">
                ALL PDF TOOLS
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm">Login</Button>
            <Button variant="default" size="sm" className="bg-destructive hover:bg-destructive/90">
              Sign up
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
};
