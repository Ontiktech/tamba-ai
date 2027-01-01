import type { Metadata } from "next";
import { Suspense } from "react";
import { MemoryScreen } from "@/features/memory/memory-screen";

export const metadata: Metadata = { title: "Memory" };
export default function Page() {
  return <Suspense><MemoryScreen /></Suspense>;
}
