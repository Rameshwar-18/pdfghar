import { Link } from "react-router-dom";

import { Header } from "@/components/Header";
import { Home } from "lucide-react";

const NotFound = () => {


  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main id="content" className="flex-1 flex items-center justify-center py-20">
        <div className="text-center space-y-4">
          <div className="text-8xl font-extrabold text-primary/20">404</div>
          <h1 className="text-2xl font-bold">Page not found</h1>
          <p className="text-muted-foreground max-w-sm mx-auto">
            The page you're looking for doesn't exist or has been moved.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-white font-semibold hover:bg-[hsl(217,91%,44%)] transition-smooth shadow-lg shadow-primary/25 mt-4"
          >
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
