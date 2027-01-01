"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tamba } from "@/components/mascot/tamba";


const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * The only place that knows about the demo data. With mocking off this
 * renders its children straight away and the mock code is never loaded.
 */
export function MockGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!MOCKING);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // Both checks are known while building, so the bundler drops the demo from
    // the server build, and from every build with mocking off
    if (MOCKING && typeof window !== "undefined") {
      if (ready) return;
      import("@/mocks/browser")
        .then((m) => m.startMocks())
        .then(() => setReady(true), (e) => (console.error(e), setFailed(true)));
    }
  }, [ready]);
  if (ready) return children;
  return (
    <div className="grid h-dvh place-items-center bg-ground">
      <div className="flex flex-col items-center">
        <Tamba mood={failed ? "alert" : "idle"} className="w-32" />
        <p role="status" className="mt-3 max-w-xs text-center text-sidebar-foreground">
          {failed ? "The demo needs a browser that allows service workers. Try a normal window on localhost or https." : "Opening your day…"}
        </p>
      </div>
    </div>
  );
}
