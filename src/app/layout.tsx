import { AppFrame } from "@/components/AppFrame";
// src/app/layout.tsx
import { Poppins } from "next/font/google";
import type { Metadata } from "next";
import { ReactNode } from "react";
import ChatWidget from "../components/ChatWidget";
import ResourceDock from "../components/ResourceDock";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], display: "swap", variable: "--font-poppins" });

export const metadata: Metadata = {
  title: "Sleep & Circadian Neuromodulation Assistant",
  description:
    "Step-by-step neuromodulation treatment instructions and survey for patients",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" className={poppins.variable}>
      <body>
        <AppFrame>{children}</AppFrame>
        <ResourceDock />
        <ChatWidget />
      </body>
    </html>
  );
}
