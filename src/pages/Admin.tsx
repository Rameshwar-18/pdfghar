import { Header } from "@/components/Header";
import { AdminDashboard } from "@/components/AdminDashboard";

const Admin = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4">
          <AdminDashboard />
        </div>
      </main>
    </div>
  );
};

export default Admin;
