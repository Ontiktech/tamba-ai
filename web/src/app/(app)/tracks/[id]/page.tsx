import type { Metadata } from "next";
import { TrackScreen } from "@/features/tracks/track-screen";

export const metadata: Metadata = { title: "Track" };
export default async function Page({ params }: PageProps<"/tracks/[id]">) {
  const { id } = await params;
  return <TrackScreen key={id} id={id} />;
}
