import { cacheLife } from "next/cache";

export interface NeoObject {
  nasaId: string;
  name: string;
  diameterMinMeters: number;
  diameterMaxMeters: number;
  diameterMeanMeters: number;
  isPotentiallyHazardous: boolean;
  isSentryObject: boolean;
  velocityKmPerSecond: number;
  missDistanceLunar: number;
  missDistanceKm: number;
}

interface NeoFeedResponse {
  near_earth_objects: Record<string, RawNeoObject[]>;
}

interface RawNeoObject {
  id: string;
  name: string;
  estimated_diameter: { meters: { estimated_diameter_min: number; estimated_diameter_max: number } };
  is_potentially_hazardous_asteroid: boolean;
  is_sentry_object: boolean;
  close_approach_data: {
    relative_velocity: { kilometers_per_second: string };
    miss_distance: { lunar: string; kilometers: string };
  }[];
}

/**
 * NASA's NeoWs feed, for a single day. `date` must be YYYY-MM-DD and is passed in
 * rather than read from the clock so that it forms part of the cache key.
 */
export async function getNeoFeed(date: string): Promise<NeoObject[]> {
  "use cache";
  cacheLife("hours");

  const apiKey = process.env.NASA_API_KEY ?? "DEMO_KEY";
  const url = `https://api.nasa.gov/neo/rest/v1/feed?start_date=${date}&end_date=${date}&api_key=${apiKey}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`NASA NeoWs responded ${response.status} ${response.statusText}`);
  }

  const data: NeoFeedResponse = await response.json();

  return (data.near_earth_objects[date] ?? [])
    .filter((raw) => raw.close_approach_data.length > 0)
    .map((raw) => {
      const approach = raw.close_approach_data[0];
      const { estimated_diameter_min: min, estimated_diameter_max: max } =
        raw.estimated_diameter.meters;

      return {
        nasaId: raw.id,
        name: raw.name.replace(/^\((.*)\)$/, "$1"),
        diameterMinMeters: min,
        diameterMaxMeters: max,
        diameterMeanMeters: (min + max) / 2,
        isPotentiallyHazardous: raw.is_potentially_hazardous_asteroid,
        isSentryObject: raw.is_sentry_object,
        velocityKmPerSecond: parseFloat(approach.relative_velocity.kilometers_per_second),
        missDistanceLunar: parseFloat(approach.miss_distance.lunar),
        missDistanceKm: parseFloat(approach.miss_distance.kilometers),
      };
    });
}
