import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicBooking } from "@/features/booking/public-booking";

export const metadata: Metadata = { title: "Book a time", robots: { index: false } };
export default async function Page({ params }: PageProps<"/book/[slug]">) {
  const { slug } = await params;
  return <Suspense><PublicBooking slug={slug} /></Suspense>;
}
