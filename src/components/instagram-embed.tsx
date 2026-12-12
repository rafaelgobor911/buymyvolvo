"use client";

import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const FRAME_SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

const noSubscription = () => () => {};

/**
 * True once the page runs in the browser. The frame is created only then:
 * created in the server HTML, it would load and report its height before the
 * page listens.
 */
function useInBrowser(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * The height Instagram's embed frame reports ("MEASURE" messages, the same
 * ones Instagram's embed script reads), or null until it does.
 */
function useInstagramHeight(frame: RefObject<HTMLIFrameElement | null>): number | null {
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
  }, [frame]);
  return height;
}

/**
 * Instagram's official embed frame of a post (address from
 * `instagramEmbedUrl`), at full size on the listing page. Until the frame
 * reports its height, or if it never does, it keeps a fixed height.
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
  const height = useInstagramHeight(frame);
  const inBrowser = useInBrowser();
  if (!inBrowser) {
    return (
      <div
        className={cn("mx-auto h-[620px] w-full max-w-[540px] bg-white sm:h-[700px]", className)}
      />
    );
  }
  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      loading="lazy"
      allow="encrypted-media; fullscreen; picture-in-picture"
      sandbox={FRAME_SANDBOX}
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

/** Width the post is laid out at before it is scaled down to its box. */
const POST_WIDTH = 400;
/** Height assumed until the frame reports its own (a 4:5 photo post). */
const POST_HEIGHT = 640;

/**
 * The whole post, smaller (home carousel and cards): Instagram lays it out at
 * 400 px and the frame is scaled down to fit its box, centred. Nothing is cut
 * or covered; the post just cannot be clicked or focused here (`inert`), so a
 * click reaches our listing link above it.
 */
export function InstagramPostPreview({
  src,
  title,
  eager = false,
  className,
}: {
  src: string;
  title: string;
  /** Load at once (the carousel's visible post) instead of when scrolled into view. */
  eager?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const measured = useInstagramHeight(frame);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const postHeight = measured ?? POST_HEIGHT;
  const scale = size ? Math.min(1, size.width / POST_WIDTH, size.height / postHeight) : 0;
  const top = size ? Math.max(0, (size.height - postHeight * scale) / 2) : 0;

  return (
    <div ref={box} className={cn("relative size-full overflow-hidden", className)}>
      <div
        inert
        className="pointer-events-none absolute left-1/2 origin-top"
        style={{
          top,
          width: POST_WIDTH,
          height: postHeight,
          transform: `translateX(-50%) scale(${scale})`,
          visibility: size ? "visible" : "hidden",
        }}
      >
        {/* Created once the box is measured, in the browser: the page listens before it loads. */}
        {size && (
          <iframe
            ref={frame}
            src={src}
            title={title}
            loading={eager ? "eager" : "lazy"}
            scrolling="no"
            sandbox={FRAME_SANDBOX}
            referrerPolicy="strict-origin-when-cross-origin"
            className="block size-full border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
}
