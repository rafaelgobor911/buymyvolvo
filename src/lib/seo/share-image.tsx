import { ImageResponse } from "next/og";

import { site } from "@/lib/site";

/** Size of every share image (Open Graph: WhatsApp, Facebook, LinkedIn, X). */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

// DESIGN.md tokens in hex (the image renderer has no oklch).
const ICE = "#e0edf8";
const FJORD_ON_ICE = "#6385a1"; // Azul Fiorde at 70% over Gelo Azul, as on the plate.
const FJORD = "#2e597c";
const FJORD_DEEP = "#15364f";
const SNOW = "#f4f7fa";
const GRAPHITE = "#15191e";
const STONE = "#595e64";
const HAIRLINE = "#d8dde1";

export interface ShareImageContent {
  /** The plate's big name ("XC60"), as on the listing cards. */
  plate: string;
  /** The plate's spec line, from the taxonomy ("SUV · 2ª geração"). */
  plateDetails?: string;
  /** What the page is ("Volvo XC60 T8 usados e seminovos à venda"). */
  title: string;
  /** Up to two short lines of facts. */
  lines?: string[];
  /** Asking price, already formatted. */
  price?: string | null;
}

/**
 * A page's share image: the model plate (Gelo Azul, the name in Azul Fiorde)
 * beside the page's title and facts. Text only: no photo, no Volvo logo or
 * official visual elements (compliance rule 6).
 */
export function shareImage(
  content: ShareImageContent,
  { maxAgeSeconds }: { maxAgeSeconds: number },
) {
  const host = new URL(site.url).host;
  // The name fills the plate's width (374 px inside the padding) without crossing it.
  const plateSize = Math.min(160, Math.floor(370 / (Math.max(content.plate.length, 1) * 0.64)));
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: SNOW }}>
      <div
        style={{
          width: 470,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          gap: 16,
          padding: "56px 48px",
          overflow: "hidden",
          background: ICE,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: plateSize,
            fontWeight: 700,
            letterSpacing: "-0.04em",
            lineHeight: 0.85,
            color: FJORD_ON_ICE,
          }}
        >
          {content.plate}
        </div>
        {content.plateDetails ? (
          <div style={{ display: "flex", fontSize: 28, color: FJORD_DEEP }}>
            {content.plateDetails}
          </div>
        ) : null}
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 56px 44px",
          borderLeft: `2px solid ${HAIRLINE}`,
        }}
      >
        <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: FJORD }}>
          {site.name}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              display: "flex",
              fontSize: content.title.length > 60 ? 46 : 54,
              fontWeight: 700,
              lineHeight: 1.1,
              color: GRAPHITE,
            }}
          >
            {content.title}
          </div>
          {(content.lines ?? []).slice(0, 2).map((line) => (
            <div key={line} style={{ display: "flex", fontSize: 30, color: STONE }}>
              {line}
            </div>
          ))}
          {content.price ? (
            <div style={{ display: "flex", fontSize: 58, fontWeight: 700, color: GRAPHITE }}>
              {content.price}
            </div>
          ) : null}
        </div>
        <div
          style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: STONE }}
        >
          <span>{host}</span>
          <span>{site.brandDisclaimer}</span>
        </div>
      </div>
    </div>,
    {
      ...SHARE_IMAGE_SIZE,
      headers: {
        "Cache-Control": `public, max-age=${maxAgeSeconds}, s-maxage=${maxAgeSeconds}`,
      },
    },
  );
}

/** Open Graph metadata for a page's share image. */
export const shareImageMetadata = (path: string, alt: string) => [
  { url: path, ...SHARE_IMAGE_SIZE, alt },
];
