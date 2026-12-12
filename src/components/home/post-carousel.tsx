"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useReducer, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

export interface PostSlide {
  id: string;
  href: string;
  /** "Volvo XC60 T8 Polestar Engineered" */
  title: string;
  /** "2019/2020 · 38.000 km · São Paulo, SP" */
  facts: string;
  price: string;
  /** The post (or, in the preview, a plate), rendered on the server. */
  media: ReactNode;
}

const INTERVAL_MS = 7000;
const CONTROL =
  "inline-flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors outline-none hover:border-primary/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px sm:size-9";

/**
 * The home hero's carousel of the newest listings from Instagram: one post at
 * a time with our data under it; the whole slide opens our listing page.
 * Moves on by itself every 7 s, stops while the pointer or the keyboard is on
 * it, has a pause button (WCAG 2.2.2) and never moves by itself for people
 * who ask for reduced motion. A post's frame loads only when its slide is on
 * screen or next.
 */
/** Position and the slides whose post was loaded (the visible one and the next; kept). */
interface Position {
  index: number;
  loaded: ReadonlySet<number>;
}

function move(count: number) {
  return (state: Position, step: number): Position => {
    const index = (state.index + step + count) % count;
    const next = (index + 1) % count;
    if (state.loaded.has(index) && state.loaded.has(next)) return { ...state, index };
    return { index, loaded: new Set([...state.loaded, index, next]) };
  };
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function PostCarousel({ slides, className }: { slides: PostSlide[]; className?: string }) {
  const count = slides.length;
  const [{ index, loaded }, step] = useReducer(move(count), {
    index: 0,
    loaded: new Set([0, 1 % count]),
  });
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  // "auto" until the visitor presses pause or play: moves unless they ask for less motion.
  const [choice, setChoice] = useState<"auto" | "play" | "pause">("auto");
  const playing = choice === "play" || (choice === "auto" && !reducedMotion);
  const [holding, setHolding] = useState(false);

  const moving = playing && !holding && count > 1;
  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) step(1);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [moving]);

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Anúncios recentes do Instagram"
      className={cn("flex flex-col gap-3", className)}
      onMouseEnter={() => setHolding(true)}
      onMouseLeave={() => setHolding(false)}
      onFocus={() => setHolding(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHolding(false);
      }}
    >
      {count > 1 && (
        <div className="order-last flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground tabular-nums" aria-hidden>
            {index + 1} de {count}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={CONTROL}
              onClick={() => step(-1)}
              aria-label="Anúncio anterior"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              className={CONTROL}
              onClick={() => setChoice(playing ? "pause" : "play")}
              aria-label={playing ? "Pausar o carrossel" : "Passar os anúncios sozinho"}
            >
              {playing ? (
                <Pause className="size-4" aria-hidden />
              ) : (
                <Play className="size-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              className={CONTROL}
              onClick={() => step(1)}
              aria-label="Próximo anúncio"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      )}

      <div
        aria-live={moving ? "off" : "polite"}
        className="relative h-[34rem] overflow-hidden rounded-2xl border border-border bg-card lg:h-[38rem]"
      >
        {slides.map((slide, i) => {
          const current = i === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="anúncio"
              aria-label={`${i + 1} de ${count}`}
              aria-hidden={!current}
              inert={!current}
              className={cn(
                "absolute inset-0 flex flex-col transition-opacity duration-500 ease-out motion-reduce:transition-none",
                current ? "opacity-100" : "opacity-0",
              )}
            >
              <div className="min-h-0 flex-1 bg-muted">{loaded.has(i) ? slide.media : null}</div>
              <div className="flex flex-col gap-1 border-t border-border p-4">
                <p className="truncate font-medium">
                  <Link
                    href={slide.href}
                    className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                  >
                    {slide.title}
                  </Link>
                </p>
                <p className="truncate text-sm text-muted-foreground">{slide.facts}</p>
                <p className="text-lg font-semibold tracking-tight">{slide.price}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
