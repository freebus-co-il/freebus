/**
 * The `/rail/*` response types, verbatim from the API's frozen contract
 * (`api/src/rail/timetable/types.ts`). Times are ISO-8601 with offset.
 */

export interface RailStation {
  stopId: string;
  name: string;
  lat: number;
  lon: number;
}

/** One call of a train at a station. */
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

export interface RailStationsResponse {
  stations: RailStation[];
}

export interface RailTimetableResponse {
  from: RailStation;
  to: RailStation;
  journeys: RailJourney[];
}
