"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { axisBottom, axisLeft, format, max, scaleLinear, scaleSqrt, select } from "d3";
import type { NeoObject } from "@/lib/neo";

const MARGIN = { top: 24, right: 24, bottom: 56, left: 64 };

const formatDistance = format(".1f");
const formatSpeed = format(".1f");
const formatMeters = format(",.0f");
const formatKm = format(",.0f");

export default function NeoScatter({ objects }: { objects: NeoObject[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [containerRef, width] = useMeasuredWidth();

  // Drawing at measured pixel size rather than scaling a fixed viewBox keeps
  // label and stroke sizes honest at every breakpoint.
  const height = Math.round(Math.max(380, Math.min(560, width * 0.62)));

  const { x, y, r, marks } = useMemo(() => {
    const x = scaleLinear()
      .domain([0, max(objects, (d) => d.missDistanceLunar) ?? 1])
      .nice()
      .range([MARGIN.left, width - MARGIN.right]);

    const y = scaleLinear()
      .domain([0, max(objects, (d) => d.velocityKmPerSecond) ?? 1])
      .nice()
      .range([height - MARGIN.bottom, MARGIN.top]);

    const r = scaleSqrt()
      .domain([0, max(objects, (d) => d.diameterMeanMeters) ?? 1])
      .range([4, 26]);

    // Draw the largest circles first so small ones stay hoverable on top.
    const marks = [...objects].sort((a, b) => b.diameterMeanMeters - a.diameterMeanMeters);

    return { x, y, r, marks };
  }, [objects, width, height]);

  const active = objects.find((d) => d.nasaId === activeId) ?? null;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div ref={containerRef} className="min-w-0 flex-1">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            className="select-none overflow-visible"
            onPointerLeave={() => setActiveId(null)}
          >
            <Axis orient="bottom" scale={x} transform={`translate(0,${height - MARGIN.bottom})`} />
            <Axis orient="left" scale={y} transform={`translate(${MARGIN.left},0)`} />

            <text
              x={(MARGIN.left + width - MARGIN.right) / 2}
              y={height - 12}
              textAnchor="middle"
              className="fill-zinc-500 text-[13px]"
            >
              Miss distance (lunar distances — 1 = as far as the Moon)
            </text>
            <text
              transform={`translate(16,${(MARGIN.top + height - MARGIN.bottom) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="fill-zinc-500 text-[13px]"
            >
              Relative velocity (km/s)
            </text>

            {/* The Moon, for scale. */}
            <line
              x1={x(1)}
              x2={x(1)}
              y1={MARGIN.top}
              y2={height - MARGIN.bottom}
              className="stroke-zinc-400/60 dark:stroke-zinc-600"
              strokeDasharray="4 4"
            />
            <text x={x(1) + 6} y={MARGIN.top + 11} className="fill-zinc-500 text-[12px]">
              Moon
            </text>

            {marks.map((d) => {
              const isActive = d.nasaId === activeId;
              return (
                <circle
                  key={d.nasaId}
                  cx={x(d.missDistanceLunar)}
                  cy={y(d.velocityKmPerSecond)}
                  r={r(d.diameterMeanMeters)}
                  tabIndex={0}
                  onPointerEnter={() => setActiveId(d.nasaId)}
                  onFocus={() => setActiveId(d.nasaId)}
                  onBlur={() => setActiveId(null)}
                  className={[
                    "cursor-pointer outline-none transition-opacity",
                    d.isPotentiallyHazardous
                      ? "fill-amber-500/35 stroke-amber-500"
                      : "fill-sky-500/20 stroke-sky-500/70",
                    activeId && !isActive ? "opacity-30" : "opacity-100",
                  ].join(" ")}
                  strokeWidth={isActive ? 2.5 : 1.25}
                >
                  <title>{d.name}</title>
                </circle>
              );
            })}
          </svg>
        )}
      </div>

      <Readout active={active} count={objects.length} />
    </div>
  );
}

function useMeasuredWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function Readout({ active, count }: { active: NeoObject | null; count: number }) {
  return (
    <aside className="w-full shrink-0 rounded-lg border border-zinc-200 p-5 lg:w-72 dark:border-zinc-800">
      {active ? (
        <>
          <h2 className="font-mono text-sm font-medium">{active.name}</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <Row
              label="Diameter"
              value={`${formatMeters(active.diameterMinMeters)}–${formatMeters(active.diameterMaxMeters)} m`}
            />
            <Row label="Velocity" value={`${formatSpeed(active.velocityKmPerSecond)} km/s`} />
            <Row label="Miss distance" value={`${formatDistance(active.missDistanceLunar)} LD`} />
            <Row label="" value={`${formatKm(active.missDistanceKm)} km`} />
          </dl>
          {(active.isPotentiallyHazardous || active.isSentryObject) && (
            <p className="mt-4 text-sm text-amber-600 dark:text-amber-500">
              {active.isPotentiallyHazardous && "Potentially hazardous"}
              {active.isPotentiallyHazardous && active.isSentryObject && " · "}
              {active.isSentryObject && "Sentry object"}
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-zinc-500">
          {count} objects passing Earth today. Hover a circle to inspect it — area is
          proportional to estimated diameter, amber means NASA flags it as potentially
          hazardous.
        </p>
      )}
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="font-mono tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * d3 owns the axis DOM; React owns everything else. This is the one place where
 * handing a node to d3 beats reimplementing tick placement in JSX.
 */
function Axis({
  orient,
  scale,
  transform,
}: {
  orient: "bottom" | "left";
  scale: ReturnType<typeof scaleLinear<number, number>>;
  transform: string;
}) {
  const ref = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const axis = orient === "bottom" ? axisBottom(scale) : axisLeft(scale);
    select(ref.current).call(axis.ticks(6).tickSizeOuter(0));
  }, [orient, scale]);

  return (
    <g
      ref={ref}
      transform={transform}
      className="text-[12px] [&_line]:stroke-zinc-300 [&_path]:stroke-zinc-300 [&_text]:fill-zinc-500 dark:[&_line]:stroke-zinc-700 dark:[&_path]:stroke-zinc-700"
    />
  );
}
