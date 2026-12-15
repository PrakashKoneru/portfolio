import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { getNeoFeed } from "@/lib/neo";
import NeoScatter from "./NeoScatter";

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS = 7;

export const metadata: Metadata = {
  title: "Near-Earth objects — Siva Prakash Koneru",
  description:
    "Every asteroid passing Earth this week, plotted by distance, speed and size. Live data from NASA's NeoWs feed.",
};

export default function NeoPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-20 sm:px-16">
      <p className="font-mono text-sm text-zinc-500">NASA NeoWs</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
        What is passing Earth this week
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-600 dark:text-zinc-400">
        Every near-Earth object on NASA&apos;s close-approach feed for the next seven
        days. Each circle is one asteroid, placed by how close it comes and how fast it
        moves. Pick a day to watch them rearrange.
      </p>

      <div className="mt-14">
        <Suspense fallback={<Skeleton />}>
          <NeoFeed />
        </Suspense>
      </div>
    </main>
  );
}

async function NeoFeed() {
  const { start, end } = await currentWeek();
  const days = await getNeoFeed(start, end);

  if (days.every((day) => day.objects.length === 0)) {
    return <p className="text-zinc-500">NASA lists no close approaches this week.</p>;
  }

  return <NeoScatter days={days} />;
}

/**
 * Reading the clock has to happen per request, not during prerender, which is what
 * `io()` marks. It also has to happen outside a component body, since reading it
 * there would be an impure render.
 */
async function currentWeek() {
  await io();
  const now = Date.now();

  return {
    start: toIsoDate(now),
    end: toIsoDate(now + (RANGE_DAYS - 1) * DAY_MS),
  };
}

function toIsoDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function Skeleton() {
  return (
    <div className="h-[480px] w-full animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />
  );
}
