import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin-auth";
import AdminRecipesDashboard from "@/components/AdminRecipesDashboard";

export default async function AdminRecipesPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user) redirect("/admin/login");
  if (!isAdmin) redirect("/admin/login?error=not-admin");
  return <AdminRecipesDashboard adminEmail={user.email ?? "Admin"} adminUserId={user.id} />;
}
