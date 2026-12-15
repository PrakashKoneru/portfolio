"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  axisBottom,
  axisLeft,
  format,
  max,
  scaleLinear,
  scaleSqrt,
  select,
  utcFormat,
  utcParse,
} from "d3";
// Imported from its own package, not the d3 bundle: this module patches
// `.transition()` onto selections as a side effect, and a named import from "d3"
// lets the bundler drop it.
import { transition } from "d3-transition";
import type { NeoDay, NeoObject } from "@/lib/neo";

const MARGIN = { top: 24, right: 24, bottom: 56, left: 64 };
const DURATION = 700;

const formatDistance = format(".1f");
const formatSpeed = format(".1f");
const formatMeters = format(",.0f");
const formatKm = format(",.0f");

// The feed's dates are plain YYYY-MM-DD. Parsing and formatting them in UTC keeps
// a date from sliding a day backwards for anyone west of Greenwich.
const parseDate = utcParse("%Y-%m-%d");
const formatWeekday = utcFormat("%a");
const formatMonthDay = utcFormat("%b %-d");

export default function NeoScatter({ days }: { days: NeoDay[] }) {
  const [selectedDate, setSelectedDate] = useState(days[0].date);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [containerRef, width] = useMeasuredWidth();
  const marksRef = useRef<SVGGElement>(null);

  // Drawing at measured pixel size rather than scaling a fixed viewBox keeps
  // label and stroke sizes honest at every breakpoint.
  const height = Math.round(Math.max(380, Math.min(560, width * 0.62)));

  // Memoised because the `?? []` fallback would otherwise hand the effects below a
  // fresh array on every render and restart the transition.
  const marks = useMemo(
    () => days.find((day) => day.date === selectedDate)?.objects ?? [],
    [days, selectedDate],
  );

  // Scales span the whole week, not the selected day, so the axes hold still and
  // moving between days is a comparison rather than a rescale.
  const { x, y, r } = useMemo(() => {
    const all = days.flatMap((day) => day.objects);

    return {
      x: scaleLinear()
        .domain([0, max(all, (d) => d.missDistanceLunar) ?? 1])
        .nice()
        .range([MARGIN.left, width - MARGIN.right]),
      y: scaleLinear()
        .domain([0, max(all, (d) => d.velocityKmPerSecond) ?? 1])
        .nice()
        .range([height - MARGIN.bottom, MARGIN.top]),
      r: scaleSqrt()
        .domain([0, max(all, (d) => d.diameterMeanMeters) ?? 1])
        .range([4, 26]),
    };
  }, [days, width, height]);

  // d3 owns the circles: the data join keyed on NASA's id is what lets an asteroid
  // that appears on two days glide between positions instead of being redrawn.
  useEffect(() => {
    if (!marksRef.current || width === 0) return;

    // Largest first, so small circles stay on top and stay hoverable.
    const ordered = [...marks].sort((a, b) => b.diameterMeanMeters - a.diameterMeanMeters);

    // One transition shared by enter, update and exit, so the three run on a single
    // clock instead of three that drift apart.
    const t = transition().duration(DURATION);

    select(marksRef.current)
      .selectAll<SVGCircleElement, NeoObject>("circle")
      .data(ordered, (d) => d.nasaId)
      .join(
        (enter) =>
          enter
            .append("circle")
            .attr("tabindex", 0)
            .attr("cx", (d) => x(d.missDistanceLunar))
            .attr("cy", (d) => y(d.velocityKmPerSecond))
            .attr("r", 0)
            .attr("class", markClass)
            .call((sel) =>
              sel.transition(t).attr("r", (d) => r(d.diameterMeanMeters)),
            ),
        (update) =>
          update.call((sel) =>
            sel
              .transition(t)
              .attr("cx", (d) => x(d.missDistanceLunar))
              .attr("cy", (d) => y(d.velocityKmPerSecond))
              .attr("r", (d) => r(d.diameterMeanMeters)),
          ),
        (exit) => exit.call((sel) => sel.transition(t).attr("r", 0).remove()),
      )
      .on("pointerenter", (_event, d) => setActiveId(d.nasaId))
      .on("focus", (_event, d) => setActiveId(d.nasaId))
      .on("blur", () => setActiveId(null));
  }, [marks, x, y, r, width]);

  // Highlighting is kept out of the join so hovering never re-runs a transition.
  useEffect(() => {
    if (!marksRef.current) return;

    select(marksRef.current)
      .selectAll<SVGCircleElement, NeoObject>("circle")
      .attr("opacity", (d) => (activeId && d.nasaId !== activeId ? 0.3 : 1))
      .attr("stroke-width", (d) => (d.nasaId === activeId ? 2.5 : 1.25));
  }, [activeId, marks]);

  const active = marks.find((d) => d.nasaId === activeId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <DayPicker days={days} selected={selectedDate} onSelect={setSelectedDate} />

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

              <g ref={marksRef} />
            </svg>
          )}
        </div>

        <Readout active={active} count={marks.length} />
      </div>
    </div>
  );
}

function markClass(d: NeoObject) {
  return [
    "cursor-pointer outline-none transition-opacity",
    d.isPotentiallyHazardous
      ? "fill-amber-500/35 stroke-amber-500"
      : "fill-sky-500/20 stroke-sky-500/70",
  ].join(" ");
}

function DayPicker({
  days,
  selected,
  onSelect,
}: {
  days: NeoDay[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {days.map((day) => {
        const date = parseDate(day.date);
        const isSelected = day.date === selected;

        return (
          <button
            key={day.date}
            type="button"
            onClick={() => onSelect(day.date)}
            aria-pressed={isSelected}
            className={[
              "rounded-md border px-3 py-2 text-left transition-colors",
              isSelected
                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600",
            ].join(" ")}
          >
            <span className="block font-mono text-xs opacity-70">
              {date ? formatWeekday(date) : day.date}
            </span>
            <span className="block text-sm">{date ? formatMonthDay(date) : ""}</span>
            <span className="block font-mono text-xs opacity-70">{day.objects.length}</span>
          </button>
        );
      })}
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
          {count} objects passing Earth on this day. Hover a circle to inspect it — area
          is proportional to estimated diameter, amber means NASA flags it as potentially
          hazardous. Axes are fixed across the week, so days are comparable.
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
 * d3 owns the axis DOM; React owns the chrome around it. Reimplementing tick
 * placement in JSX would be strictly more code for strictly less.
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
