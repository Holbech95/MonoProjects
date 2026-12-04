import type { Office, Transport, WorkSegment } from "./types.ts";

/**
 * Spec §4 rule 10 as pure functions: a trip is a segment at a `travelRelevant`
 * office, and a driven trip costs km.
 *
 * The office says whether the trip belongs to SKAT and what it is worth by
 * default; the segment's own `km` is an override for the days you took another
 * route. A day that touches a travel-relevant office counts as a head-office
 * day only when nothing on it was driven.
 */

/** One travel-relevant segment, named and priced. */
export interface TravelSegment {
  order: number;
  officeId: string;
  officeName: string;
  transport: Transport;
  drove: boolean;
  km: number;
}

export interface TravelDay {
  /** The travel-relevant segments, in day order; empty on a day with no trip. */
  segments: TravelSegment[];
  /** At least one segment sits at a travel-relevant office. */
  travelled: boolean;
  /** One of them was driven. */
  drove: boolean;
  /** Sum of the segments' km — 0 when nothing was driven. */
  km: number;
  /**
   * The SKAT day: travelled, and nothing driven. A day with two segments (home
   * then head office) is still one day, and a bike counts as not driven.
   */
  notDriven: boolean;
}

/**
 * The km a segment is recorded with, or null when it is not a driven trip to a
 * flagged office. Null also covers an office with no distance configured: the
 * record then holds no override, so a distance filled in later applies to the
 * day instead of a stored 0 freezing it.
 */
export function drivenKm(
  office: Office | undefined | null,
  segment: Pick<WorkSegment, "transport" | "km">,
): number | null {
  if (!office?.travelRelevant || segment.transport !== "drove") return null;

  return segment.km ?? office.distanceFromHomeKm;
}

/**
 * Rule 10's number for one segment: the driven km, and 0 for anything that is
 * not a priced trip. A segment's own `km` wins when it has one (0 km is a real
 * override, not a missing value).
 */
export function segmentKm(
  office: Office | undefined | null,
  segment: Pick<WorkSegment, "transport" | "km">,
): number {
  return drivenKm(office, segment) ?? 0;
}

/** Rule 10 for one day's segments. */
export function travelDay(segments: readonly WorkSegment[], offices: readonly Office[]): TravelDay {
  const travelled: TravelSegment[] = [];

  for (const segment of segments) {
    const office = offices.find((row) => row.id === segment.officeId);

    if (!office?.travelRelevant) continue;

    travelled.push({
      order: segment.order,
      officeId: office.id,
      officeName: office.name,
      transport: segment.transport,
      drove: segment.transport === "drove",
      km: segmentKm(office, segment),
    });
  }

  const drove = travelled.some((segment) => segment.drove);

  return {
    segments: travelled,
    travelled: travelled.length > 0,
    drove,
    km: travelled.reduce((total, segment) => total + segment.km, 0),
    notDriven: travelled.length > 0 && !drove,
  };
}
