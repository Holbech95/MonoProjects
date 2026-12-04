import type { Office, Transport, WorkSegment } from "./types.ts";

/**
 * Spec §4 rule 10 as pure functions: a trip is a segment at a `travelRelevant`
 * office, and a driven trip costs km.
 *
 * Two numbers, deliberately kept apart: `storedKm` is the override worth saving
 * on the segment (what a person typed), and `drivenKm` is what rule 10 costs the
 * day — the override, else the office's distance. Storing the resolved distance
 * would turn every save into an override, so changing an office's distance would
 * leave its recorded days at the old number.
 */

/** A distance, not a clock: km is fractional, and this is the ceiling everywhere. */
export const MAX_KM = 10_000;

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

/** A driven segment at a travel-relevant office — the only thing that carries km. */
function pricedTrip(
  office: Office | undefined | null,
  segment: Pick<WorkSegment, "transport">,
): boolean {
  return office?.travelRelevant === true && segment.transport === "drove";
}

/**
 * The override a save should keep: whatever the segment's own `km` says, and
 * nothing for a segment that is not a priced trip. Null here means "no
 * override", so rule 10 keeps reading the office's distance — a distance entered
 * or corrected later then applies to these days too.
 */
export function storedKm(
  office: Office | undefined | null,
  segment: Pick<WorkSegment, "transport" | "km">,
): number | null {
  return pricedTrip(office, segment) ? segment.km : null;
}

/**
 * The km rule 10 charges for a segment: its override, else the office's
 * distance; null when the segment is not a driven trip to a flagged office, and
 * null too when the office has no distance yet.
 */
export function drivenKm(
  office: Office | undefined | null,
  segment: Pick<WorkSegment, "transport" | "km">,
): number | null {
  if (!office || !pricedTrip(office, segment)) return null;

  return segment.km ?? office.distanceFromHomeKm;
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
      km: drivenKm(office, segment) ?? 0,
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
