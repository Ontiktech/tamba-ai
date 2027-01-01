import type { Metadata } from "next";
import { Suspense } from "react";
import { TracksScreen } from "@/features/tracks/tracks-screen";

export const metadata: Metadata = { title: "Tracks" };
export default function Page() {
  return <Suspense><TracksScreen /></Suspense>;
}
