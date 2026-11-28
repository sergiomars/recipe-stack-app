import AuthGate from "@/components/AuthGate";
import ProfileForm from "@/components/ProfileForm";

export const metadata = { title: "Profil bearbeiten" };

export default function ProfilePage() {
  return <AuthGate><ProfileForm /></AuthGate>;
}
