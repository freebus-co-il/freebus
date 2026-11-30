/**
 * The public `/rail/*` response types. Frozen: the app codes against these
 * names and shapes (see `api/README.md`'s Rail timetable section).
 */

export interface RailStation {
  stopId: string;
  name: string;
  lat: number;
  lon: number;
}

/** One call of a train at a station; ISO-8601 with offset. */
export interface RailCall {
  stopId: string;
  name: string;
  arrivalTime: string;
  departureTime: string;
}

export interface RailLegRealtime {
  delaySeconds: number | null;
  predictedDeparture: string | null;
  source: string;
}

export interface RailLeg {
  tripId: string;
  trainNumber: string | null;
  /** The train's final station, translated. */
  headsign: string | null;
  from: RailCall;
  to: RailCall;
  /** Calls strictly between `from` and `to`. */
  stops: RailCall[];
  durationSeconds: number;
  realtime: RailLegRealtime | null;
}

export interface RailJourney {
  /** `<tripId>[+<tripId>...]@<first leg's service date, YYYYMMDD>`. */
  id: string;
  departureTime: string;
  arrivalTime: string;
  durationSeconds: number;
  transfers: number;
  legs: RailLeg[];
}

export interface RailTimetable {
  from: RailStation;
  to: RailStation;
  journeys: RailJourney[];
}

/** One ridden trip of a journey before shaping: index positions, not ids. */
export interface RawLeg {
  tripIdx: number;
  boardPos: number;
  alightPos: number;
  /** Epoch seconds of the trip's service day origin (noon minus 12 h). */
  baseEpoch: number;
  dayYmd: number;
}

/** A journey as the scan finds it; `rail/timetable/shape.ts` makes it public. */
export interface RawJourney {
  legs: RawLeg[];
  departEpoch: number;
  arrivalEpoch: number;
  transfers: number;
  /** Shortest wait at any transfer; Infinity for a direct train. */
  minSlack: number;
}
