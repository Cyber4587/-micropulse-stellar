import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MicroPulse — HTTP 402 Micropayments on Stellar Soroban",
  description:
    "Pay-per-use API & AI agent micropayments powered by HTTP 402 challenges and a non-custodial Stellar Soroban Vault.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
