import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin-auth";
import AdminCategoriesDashboard from "@/components/AdminCategoriesDashboard";

export default async function AdminCategoriesPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user) redirect("/admin/login");
  if (!isAdmin) redirect("/admin/login?error=not-admin");
  return <AdminCategoriesDashboard adminEmail={user.email ?? "Admin"} kind="type" />;
}
