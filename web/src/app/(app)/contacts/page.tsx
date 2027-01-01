import type { Metadata } from "next";
import { Suspense } from "react";
import { ContactsScreen } from "@/features/contacts/contacts-screen";

export const metadata: Metadata = { title: "People" };
export default function Page() {
  return <Suspense><ContactsScreen /></Suspense>;
}
