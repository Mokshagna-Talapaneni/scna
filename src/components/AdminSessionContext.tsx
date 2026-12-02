"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { AdminRole } from "@/lib/session";
const Context = createContext<{ role: AdminRole; timezone: string }>({ role: "SUB_ADMIN", timezone: "America/Phoenix" });
export function AdminSessionProvider({ role, timezone, children }: { role: AdminRole; timezone: string; children: ReactNode }) {
  return <Context.Provider value={{ role, timezone }}>{children}</Context.Provider>;
}
export function useAdminSession() { return useContext(Context); }
