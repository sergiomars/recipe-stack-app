import "./globals.css";
import SiteNav from "@/components/SiteNav";
import ToastProvider from "@/components/ToastProvider";
import ConfirmDialogProvider from "@/components/ConfirmDialogProvider";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Daheim – Haushalt im Blick", template: "%s | Daheim" },
  description: "Rezepte, Einkauf und geplante Menüs für einen gut organisierten Alltag zuhause.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <ConfirmDialogProvider>
          <ToastProvider>
            <SiteNav />
            <div className="site-content">{children}</div>
          </ToastProvider>
        </ConfirmDialogProvider>
      </body>
    </html>
  );
}
