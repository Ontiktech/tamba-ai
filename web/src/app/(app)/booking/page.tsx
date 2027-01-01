import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingScreen } from "@/features/booking/booking-screen";

export const metadata: Metadata = { title: "Booking links" };
export default function Page() {
  return <Suspense><BookingScreen /></Suspense>;
}
