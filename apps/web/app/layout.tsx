import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "../styles/tokens.css";
import "../styles/globals.css";
import "@teambaze/ui/src/all.css";
import "../components/shell/Sidebar.css";
import "../components/shell/Topbar.css";
import "../components/shell/AppShell.css";
import "../components/demo/DemoBanner.css";
import "../components/demo/AiBanner.css";
import "../components/demo/demo.css";
import "./landing.css";
import "./dashboard.css";
import "../components/auth/auth.css";
import "../components/onboarding/onboarding.css";
import "../styles/brand-surfaces.css";

const heading = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  icons: {
    icon: { url: "/teambaze-favicon.png", type: "image/png" },
    apple: "/teambaze-favicon.png",
  },
  title: "TeamBaze — Everything Behind the Game.",
  description:
    "Multi-tenant sports club operations platform: members, teams, fixtures, payments, reports, AI assistance, and club websites.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={heading.className}>
      <head>
      </head>
      <body className={body.className}>{children}</body>
    </html>
  );
}
