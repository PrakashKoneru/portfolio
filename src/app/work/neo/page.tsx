import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { getNeoFeed } from "@/lib/neo";
import NeoScatter from "./NeoScatter";

export const metadata: Metadata = {
  title: "Near-Earth objects — Siva Prakash Koneru",
  description:
    "Every asteroid passing Earth today, plotted by distance, speed and size. Live data from NASA's NeoWs feed.",
};

export default function NeoPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-20 sm:px-16">
      <p className="font-mono text-sm text-zinc-500">NASA NeoWs</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
        What is passing Earth today
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-600 dark:text-zinc-400">
        Every near-Earth object NASA tracks on today&apos;s close-approach feed. Each
        circle is one asteroid, placed by how close it comes and how fast it moves.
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
  // Which day it is has to be decided per request, not baked into the static shell.
  await io();
  const date = new Date().toISOString().slice(0, 10);
  const objects = await getNeoFeed(date);

  if (objects.length === 0) {
    return <p className="text-zinc-500">NASA lists no close approaches for {date}.</p>;
  }

  return <NeoScatter objects={objects} />;
}

function Skeleton() {
  return (
    <div className="h-[420px] w-full animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />
  );
}
