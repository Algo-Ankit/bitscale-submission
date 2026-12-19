import { ImageResponse } from "next/og";
import { ShareCard, ogFonts } from "@/lib/og/card";
import { OG_SIZE } from "@/lib/og/size";
import { SHARE_IMAGE_ALT } from "@/lib/seo";

export const alt = SHARE_IMAGE_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <ShareCard
        eyebrow="Free day plans, made for India"
        headline="Plan a day out that fits how you feel."
        stops={[
          { time: "10 AM", label: "Slow breakfast" },
          { time: "1 PM", label: "A long walk" },
          { time: "4 PM", label: "Chai break" },
          { time: "6 PM", label: "Sunset spot" },
        ]}
      />
    ),
    { ...OG_SIZE, fonts: await ogFonts() },
  );
}
