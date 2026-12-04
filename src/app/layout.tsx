import { SessionConnectionStatus } from "@/components/SessionConnectionStatus";
// src/app/layout.tsx
import { Poppins } from "next/font/google";
import type { Metadata } from "next";
import { ReactNode } from "react";
import Image from "next/image";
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
        <div className="app-root">
          <header className="app-header">
            <div className="app-header-content">
              <Image src="/icon.svg" alt="tDCS" width={32} height={32} className="app-header-icon" />
              <span>Sleep & Circadian Neuromodulation Assistant</span>
            </div>
          </header>

          <SessionConnectionStatus />
          <main className="app-main">
            <div className="app-card">{children}</div>
          </main>

          <footer className="app-footer">
            <div className="app-footer-inner">
              <div className="app-footer-logo">
                <Image
                  src="/ua/ua-logo.png"
                  alt="The University of Arizona"
                  fill
                  sizes="120px"
                />
              </div>
              <div className="app-footer-text">
                <span className="app-footer-title">Pain Neuroscience Research Lab · </span>
                <span className="app-footer-subtitle">College of Nursing · The University of Arizona</span>
              </div>
            </div>
          </footer>

          {/* Floating chatbot lives here so it appears on every page */}
          <ResourceDock />
          <ChatWidget />
        </div>
      </body>
    </html>
  );
}
