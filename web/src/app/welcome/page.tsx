import type { Metadata } from "next";
import { Suspense } from "react";
import { WelcomeScreen } from "@/features/welcome/welcome-screen";

export const metadata: Metadata = { title: "Welcome" };
export default function Page() {
  return <Suspense><WelcomeScreen /></Suspense>;
}
