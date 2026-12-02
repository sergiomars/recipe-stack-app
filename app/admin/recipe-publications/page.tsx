import { redirect } from "next/navigation";
import AdminRecipePublicationsDashboard from "@/components/AdminRecipePublicationsDashboard";
import { getAdminContext } from "@/lib/admin-auth";

export default async function AdminRecipePublicationsPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user || !isAdmin) redirect("/admin/login");
  return <AdminRecipePublicationsDashboard adminEmail={user.email ?? "Admin"} />;
}
