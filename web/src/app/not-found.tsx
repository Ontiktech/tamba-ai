import type { Metadata } from "next";
import Link from "next/link";
import { Tamba } from "@/components/mascot/tamba";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6 text-center">
      <div className="flex flex-col items-center">
        <Tamba mood="alert" className="w-36" />
        <h1 className="mt-4 text-3xl">There’s nothing here</h1>
        <p className="mt-1.5 max-w-sm text-pretty text-muted-foreground">The address may be old or mistyped. Your calendar is right where you left it.</p>
        <Link href="/" className={buttonVariants({ size: "lg", className: "mt-6" })}>Go to Home</Link>
      </div>
    </main>
  );
}
