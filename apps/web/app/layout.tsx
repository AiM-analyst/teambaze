import type { Metadata } from "next";

export const metadata: Metadata = {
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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
