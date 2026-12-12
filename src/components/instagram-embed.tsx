"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Instagram's official embed frame of a post (address from
 * `instagramEmbedUrl`). The frame reports its height ("MEASURE" messages,
 * the same ones Instagram's embed script reads); until then, or if it never
 * does, it keeps a fixed height and scrolls inside.
 */
export function InstagramEmbed({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== "https://www.instagram.com") return;
      if (event.source !== frame.current?.contentWindow) return;
      let data: unknown = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      const message = data as { type?: unknown; details?: { height?: unknown } } | null;
      if (message?.type !== "MEASURE") return;
      const measured = Number(message.details?.height);
      if (Number.isFinite(measured) && measured > 200 && measured < 4000) {
        setHeight(Math.ceil(measured));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      loading="lazy"
      allow="encrypted-media; fullscreen; picture-in-picture"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="strict-origin-when-cross-origin"
      style={height ? { height } : undefined}
      className={cn(
        "mx-auto block w-full max-w-[540px] border-0 bg-white",
        !height && "h-[620px] sm:h-[700px]",
        className,
      )}
    />
  );
}
