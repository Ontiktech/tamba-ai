import type { Metadata } from "next";
import { Suspense } from "react";
import { WatchersScreen } from "@/features/watchers/watchers-screen";

export const metadata: Metadata = { title: "Watchers" };
export default function Page() {
  return <Suspense><WatchersScreen /></Suspense>;
}
