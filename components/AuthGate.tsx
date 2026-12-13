"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";

export default function AuthGate({ children }: { children: React.ReactNode | ((userId: string) => React.ReactNode) }) {
  const [userId, setUserId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data, error }) => {
      if (error || !data.user) {
        router.replace("/login");
      } else {
        setUserId(data.user.id);
      }
    });
  }, [router]);

  if (!userId) return <main className="container"><p className="muted">Anmeldung wird geprüft…</p></main>;
  return typeof children === "function" ? children(userId) : children;
}
