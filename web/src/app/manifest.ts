import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tamba AI", short_name: "Tamba", description: "A calendar and assistant that follows things through until they are done.",
    start_url: "/", display: "standalone", background_color: "#e6ede2", theme_color: "#e6ede2",
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
