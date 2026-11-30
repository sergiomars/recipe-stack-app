import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin-auth";
import AdminCategoriesDashboard from "@/components/AdminCategoriesDashboard";

export default async function RecipeOriginsPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user || !isAdmin) redirect("/admin/login");
  return <AdminCategoriesDashboard adminEmail={user.email ?? "Admin"} kind="origin" />;
}
