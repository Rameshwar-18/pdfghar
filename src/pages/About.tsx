import { Header } from "@/components/Header";
import { ArrowLeft, Shield, Clock, Users, FileText } from "lucide-react";
import { Link } from "react-router-dom";

const About = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 gradient-hero">
        <div className="container mx-auto px-4 py-12">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8 transition-smooth">
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>

          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-16">
              <h1 className="text-4xl md:text-5xl font-bold mb-6">
                About PDFTools
              </h1>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                Your trusted partner for all PDF document needs
              </p>
            </div>

            <div className="bg-card rounded-2xl p-8 shadow-elegant space-y-8">
              <div>
                <h2 className="text-2xl font-bold mb-4">Our Mission</h2>
                <p className="text-muted-foreground leading-relaxed">
                  PDFTools was created to provide users with a comprehensive, free, and secure platform 
                  for all their PDF document needs. We believe that working with PDFs should be simple, 
                  fast, and accessible to everyone, regardless of their technical expertise.
                </p>
              </div>

              <div>
                <h2 className="text-2xl font-bold mb-4">Why Choose Us?</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Shield className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="font-semibold text-lg">Privacy First</h3>
                    <p className="text-muted-foreground text-sm">
                      All file processing happens locally in your browser. Your documents never leave your device.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Clock className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="font-semibold text-lg">Lightning Fast</h3>
                    <p className="text-muted-foreground text-sm">
                      Process your files instantly with our optimized algorithms and modern web technologies.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Users className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="font-semibold text-lg">User Friendly</h3>
                    <p className="text-muted-foreground text-sm">
                      Intuitive interface designed for users of all skill levels. No learning curve required.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <FileText className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="font-semibold text-lg">Comprehensive Tools</h3>
                    <p className="text-muted-foreground text-sm">
                      From conversion to editing, we provide all the PDF tools you need in one place.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-bold mb-4">Our Tools</h2>
                <p className="text-muted-foreground leading-relaxed mb-4">
                  We offer a complete suite of PDF tools including:
                </p>
                <div className="grid md:grid-cols-2 gap-4">
                  <ul className="space-y-2 text-muted-foreground">
                    <li>• Convert PDF to Word, Excel, PowerPoint</li>
                    <li>• Convert images and documents to PDF</li>
                    <li>• Merge multiple PDFs into one</li>
                    <li>• Split PDFs into separate files</li>
                  </ul>
                  <ul className="space-y-2 text-muted-foreground">
                    <li>• Compress PDF files to reduce size</li>
                    <li>• Rotate PDF pages</li>
                    <li>• Add watermarks to PDFs</li>
                    <li>• Remove password protection</li>
                  </ul>
                </div>
              </div>

              <div className="text-center pt-8 border-t">
                <h2 className="text-2xl font-bold mb-4">Get Started Today</h2>
                <p className="text-muted-foreground mb-6">
                  Join millions of users who trust PDFTools for their document needs
                </p>
                <Link 
                  to="/" 
                  className="inline-flex items-center px-6 py-3 rounded-lg gradient-primary text-primary-foreground font-medium hover:scale-105 transition-smooth"
                >
                  Start Using PDFTools
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default About;

