import { redirect } from "next/navigation";
import AdminShoppingIngredientsDashboard from "@/components/AdminShoppingIngredientsDashboard";
import { getAdminContext } from "@/lib/admin-auth";

export default async function AdminShoppingIngredientsPage() {
  const { user, isAdmin } = await getAdminContext();
  if (!user || !isAdmin) redirect("/admin/login");
  return <AdminShoppingIngredientsDashboard adminEmail={user.email ?? "Admin"} />;
}
