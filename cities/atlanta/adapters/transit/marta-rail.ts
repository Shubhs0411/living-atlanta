import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { gtfsRoutes, type GtfsRoute } from '../../../../server/src/adapters/transit/_gtfs.ts';

/**
 * MARTA trains, from MARTA's rail realtime API (a free key: MARTA_API_KEY in .env). Each row is one train's next
 * arrival at one station, and carries the train's position; a train is drawn once, at that position, with the station
 * it reaches soonest. Without the key the feed sleeps and the city runs without trains.
 *
 * `props.route` is the GTFS route_id of the line, so trains follow the lines the bake drew from MARTA's static GTFS.
 */
const API = 'https://developerservices.itsmarta.com/mcsmrail/itsmarta/railrealtimearrivals/developerservices/traindata';
const GTFS = 'https://www.itsmarta.com/google_transit_feed/google_transit.zip';
const COLOR: Record<string, string> = { RED: '#CE242B', GOLD: '#D4A723', BLUE: '#0075B2', GREEN: '#009D4B' };
const DIR: Record<string, string> = { N: 'northbound', S: 'southbound', E: 'eastbound', W: 'westbound' };

interface Row { DESTINATION?: string; DIRECTION?: string; EVENT_TIME?: string; IS_REALTIME?: string; LINE?: string; STATION?: string; TRAIN_ID?: string; WAITING_SECONDS?: string; WAITING_TIME?: string; LATITUDE?: string; LONGITUDE?: string }

/** "01/23/2025 11:50:06 AM", in Atlanta's time, to a timestamp */
function eventTime(s: string | undefined): number | undefined {
  const m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d?):(\d\d):(\d\d) ([AP]M)$/.exec(s ?? ''); if (!m) return undefined;
  const h = (+m[4] % 12) + (m[7] === 'PM' ? 12 : 0), wall = Date.UTC(+m[3], +m[1] - 1, +m[2], h, +m[5], +m[6]);
  // the offset of America/New_York at that moment
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' }).formatToParts(new Date(wall)).find((x) => x.type === 'timeZoneName')?.value ?? 'GMT-5';
  const off = /GMT([+-]\d+)/.exec(p)?.[1] ?? '-5'; return wall - +off * 3600e3;
}
const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ Station$/, '');

let routes: { at: number; byName: Record<string, string> } | undefined;

export default defineAdapter({
  id: 'marta-rail',
  intervalMs: 20e3,
  staleAfterMs: 120e3,
  requires: ['MARTA_API_KEY'],
  async poll(ctx) {
    const now = Date.now();
    if (!routes || now - routes.at > 24 * 3600e3) {
      const r: Record<string, GtfsRoute> | undefined = await ctx.buffer(GTFS, { timeoutMs: 60e3 }).then(gtfsRoutes).catch(() => undefined);
      const byName: Record<string, string> = {}; for (const [id, x] of Object.entries(r ?? {})) for (const n of [x.name, x.short]) if (n) byName[n.toUpperCase()] = id;
      routes = r ? { at: now, byName } : { at: now - 23 * 3600e3, byName: routes?.byName ?? {} };
    }
    const rows = await ctx.json<Row[]>(`${API}?apiKey=${encodeURIComponent(ctx.secret('MARTA_API_KEY')!)}`, { timeoutMs: 15e3 });
    if (!Array.isArray(rows)) throw new Error('MARTA rail: not a list of arrivals');
    // one train, many rows: keep the station it reaches soonest
    const next = new Map<string, Row>();
    for (const r of rows) { if (!r.TRAIN_ID) continue; const k = r.TRAIN_ID, o = next.get(k); if (!o || +(r.WAITING_SECONDS ?? 1e9) < +(o.WAITING_SECONDS ?? 1e9)) next.set(k, r); }
    const out: Entity[] = [];
    for (const [train, r] of next) {
      const lat = parseFloat(r.LATITUDE ?? ''), lon = parseFloat(r.LONGITUDE ?? ''); if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.05)) continue;
      const line = (r.LINE ?? '').toUpperCase(), t = eventTime(r.EVENT_TIME) ?? now; if (now - t > 10 * 60e3) continue;
      const wait = +(r.WAITING_SECONDS ?? NaN), stop = r.STATION ? title(r.STATION) : undefined;
      out.push({
        id: `marta-rail:${train}`, kind: 'subway', source: 'marta-rail', basis: r.IS_REALTIME === 'false' ? 'scheduled' : 'observed',
        label: line ? `${title(line)} Line` : 'MARTA train', lat, lon, t, expires: now + 90e3,
        props: {
          route: routes.byName[line] ?? line, routeName: line ? `${title(line)} Line` : undefined, agency: 'MARTA', train, color: COLOR[line], cars: 6, // the feed does not give the length; MARTA mostly runs six-car trains
          to: r.DESTINATION, dir: DIR[r.DIRECTION ?? ''], stop: stop && Number.isFinite(wait) ? (wait < 45 || /arriv|board/i.test(r.WAITING_TIME ?? '') ? `Arriving at ${stop}` : `${stop} in ${r.WAITING_TIME ?? Math.round(wait / 60) + ' min'}`) : stop,
        },
      });
    }
    ctx.setEntities(out);
  },
});
