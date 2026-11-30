import type { RailStation } from '@/api/rail-types';

/**
 * Names riders use that the feed does not: the operator's old or popular
 * names, and the airport by its acronym. Keyed by stop id, because the feed's
 * names are what is missing them. A stop id the feed drops just stops
 * matching its alias.
 */
const ALIASES: Record<string, string[]> = {
  '37358': ['savidor', 'סבידור', 'tel aviv savidor', 'ת"א מרכז', 'tel aviv merkaz'],
  '37306': ['ben gurion airport', 'בן גוריון', 'נתבג', 'airport', 'נמל התעופה', 'שדה התעופה', 'مطار بن غوريون'],
  '37350': ['tel aviv hashalom', 'azrieli', 'עזריאלי', 'תל אביב השלום'],
  '37294': ['rishon lezion moshe dayan', 'ראשון לציון משה דיין', 'moshe dayan'],
  '37298': ['rishon lezion harishonim', 'ראשון לציון הראשונים'],
  '42286': ['jerusalem yitzhak navon', 'ירושלים', 'jerusalem'],
  '37380': ['haifa hashmona', 'השמונה'],
  '37394': ['modiin center', 'מודיעין'],
  '37396': ['modiin outskirts'],
  '37312': ['beer sheva center'],
  '37384': ['akko', 'acco'],
  '37362': ['herzliya'],
  '37370': ['caesarea'],
  '37316': ['kiryat gat'],
  '37354': ['kiryat arye'],
  '37392': ['kiryat haim'],
};

/**
 * A name reduced to what a rider would type: no case, no accents or niqqud,
 * no geresh, gershayim or quotes (`נתב''ג`, `נתב"ג` and `נתבג` are one name),
 * and hyphens, slashes and dots read as spaces.
 */
export function normalizeStationName(text: string): string {
  return text
    .replace(/־/g, ' ')
    .normalize('NFD')
    .replace(/[̀-֑ͯ-ׇ]/g, '')
    .toLowerCase()
    .replace(/['"`‘’“”׳״]/g, '')
    .replace(/[-‐-―/.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The stations matching what the rider typed, in the API's order, with names
 * that START with the query first. A station matches when every word of the
 * query appears in one of its names: the localised name, the same station in
 * the other languages (`otherNames`), or an alias.
 */
export function filterStations(
  stations: readonly RailStation[],
  query: string,
  otherNames: ReadonlyMap<string, readonly string[]> = new Map(),
): RailStation[] {
  const q = normalizeStationName(query);
  if (q === '') return [...stations];
  const words = q.split(' ');
  const leading: RailStation[] = [];
  const rest: RailStation[] = [];
  for (const station of stations) {
    const names = [station.name, ...(otherNames.get(station.stopId) ?? []), ...(ALIASES[station.stopId] ?? [])]
      .map(normalizeStationName);
    if (!names.some((name) => words.every((word) => name.includes(word)))) continue;
    const starts = names.some((name) => name.startsWith(q) || name.includes(` ${q}`));
    (starts ? leading : rest).push(station);
  }
  return [...leading, ...rest];
}
