import { shareCard } from "@/lib/share-card";

export const alt = "Growth OS: find exactly where your business can grow";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return shareCard(size);
}
