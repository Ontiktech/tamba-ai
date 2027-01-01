import type { Metadata } from "next";
import { Suspense } from "react";
import { ConnectionsScreen } from "@/features/connections/connections-screen";

export const metadata: Metadata = { title: "Apps" };
export default function Page() {
  return <Suspense><ConnectionsScreen /></Suspense>;
}
