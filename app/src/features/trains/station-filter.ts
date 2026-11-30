import type { RailStation } from '@/api/rail-types';

/**
 * Names riders use that the feed does not: popular and old names, and the
 * airport by its acronym. Keyed by stop id (the real ids from
 * `/rail/stations`), because the feed's names are what is missing them. A
 * stop id the feed drops simply stops matching.
 */
const STATION_ALIASES: Record<string, string[]> = {
  '37358': ['savidor', 'סבידור', 'tel aviv savidor', 'tel aviv merkaz'],
  '37306': ['ben gurion airport', 'בן גוריון', 'נתבג', 'airport', 'נמל התעופה', 'שדה התעופה', 'مطار بن غوريون'],
  '37350': ['azrieli', 'עזריאלי', 'tel aviv hashalom', 'תל אביב השלום'],
  '37294': ['rishon lezion moshe dayan', 'moshe dayan'],
  '37298': ['rishon lezion harishonim'],
  '42286': ['yitzhak navon'],
  '37380': ['haifa hashmona', 'השמונה'],
  '37376': ['hof hacarmel', 'haifa hof hacarmel', 'carmel beach', 'חיפה חוף הכרמל'],
  '37394': ['modiin center', 'מודיעין'],
  '37396': ['modiin outskirts'],
  '37384': ['akko', 'acco'],
  '37370': ['caesarea'],
  '37316': ['kiryat gat'],
  '37354': ['kiryat arye'],
  '37392': ['kiryat haim'],
  '41293': ['kiryat motzkin'],
};

/**
 * Cities with more than one station, by every name a rider may start with:
 * typing the city finds all of its stations, whatever the feed calls each
 * one ("Carmel Beach" never says Haifa). Ids from `/rail/stations`.
 */
const CITY_STATIONS: { names: string[]; ids: string[] }[] = [
  // Haifa: Center HaShmona, Hof HaCarmel, Bat Galim, Merkazit HaMifrats (both
  // platforms), Hutzot HaMifrats.
  { names: ['haifa', 'חיפה', 'حيفا'], ids: ['37380', '37376', '37378', '42507', '37388', '37386'] },
  // Tel Aviv: Savidor Center, HaShalom, University, HaHagana.
  { names: ['tel aviv', 'תל אביב', 'ת"א', 'تل أبيب'], ids: ['37358', '37350', '37360', '37292'] },
  { names: ['beer sheva', 'beer sheba', 'באר שבע', 'بئر السبع'], ids: ['37312', '37314'] },
  { names: ['rishon lezion', 'rishon', 'ראשון לציון', 'ראשלצ', 'ريشون'], ids: ['37294', '37298'] },
  { names: ['ashdod', 'אשדוד', 'أسدود'], ids: ['37326'] },
  { names: ['herzliya', 'herzliyya', 'הרצליה', 'هرتسليا'], ids: ['37362'] },
  { names: ['jerusalem', 'ירושלים', 'القدس'], ids: ['42286'] },
  // The Krayot north of Haifa: Kiryat Motzkin and Kiryat Haim.
  { names: ['krayot', 'הקריות', 'קריות'], ids: ['41293', '37392'] },
];

const ALIASES: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  for (const [id, names] of Object.entries(STATION_ALIASES)) out[id] = [...names];
  for (const city of CITY_STATIONS) {
    for (const id of city.ids) out[id] = [...(out[id] ?? []), ...city.names];
  }
  return out;
})();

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
