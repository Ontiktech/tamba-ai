import type { Metadata } from "next";
import { Suspense } from "react";
import { SomedayScreen } from "@/features/someday/someday-screen";

export const metadata: Metadata = { title: "Someday" };
export default function Page() {
  return <Suspense><SomedayScreen /></Suspense>;
}
