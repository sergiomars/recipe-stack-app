import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin-auth";
import AdminUsersDashboard from "@/components/AdminUsersDashboard";

export default async function AdminUsersPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user) redirect("/admin/login");
  if (!isAdmin) redirect("/admin/login?error=not-admin");
  return <AdminUsersDashboard adminEmail={user.email ?? "Admin"} />;
}
