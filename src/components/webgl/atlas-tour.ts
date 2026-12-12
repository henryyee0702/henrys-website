import { MathUtils } from 'three';
import { atlasItinerary, atlasOverview, type AtlasPlace } from '@/content/atlas';
import { framing } from './atlas/miniature';

export type GlobeView = {
  lat: number; lon: number; zoom: number; bank: number;
  subject?: AtlasPlace; yaw: number; pitch: number; descent: number;
};
export type TourState = 'idle' | 'playing' | 'paused' | 'ended';
export const shortLongitude = (from: number, to: number) => from + MathUtils.euclideanModulo(to - from + 180, 360) - 180;
const { lerp, smoothstep: ease } = MathUtils;

// A complete take can be sampled in either direction, including mid-flight.
// Each chapter opens on the same transform that closes the preceding chapter.
const shots = [
  { duration: 5000, wide: .96, lift: 7, bank: -6, arc: -.94 },
  { duration: 7200, wide: .82, lift: 18, bank: 8, arc: 1.09 },
  { duration: 6000, wide: 1.06, lift: 5, bank: -5.5, arc: -1.14 },
  { duration: 7200, wide: .86, lift: 16, bank: 7, arc: -1.04 },
  { duration: 3400, wide: .91, lift: 5, bank: -4.5, arc: .68 },
];
export const arrival = .88;
export const duration = shots.reduce((total, shot) => total + shot.duration, 0);

export function pose(place?: AtlasPlace, longitude = atlasOverview.lon): GlobeView {
  const target = place ?? atlasOverview;
  const angle = place && framing[place.id];
  return {
    lat: target.lat, lon: shortLongitude(longitude, target.lon), zoom: place ? 2.54 : 1, bank: 0,
    subject: place, descent: place ? 1 : 0, yaw: angle?.yaw ?? 0, pitch: angle?.pitch ?? .21,
  };
}

export function composeTour(initial: GlobeView, places: readonly AtlasPlace[]) {
  let from = { ...initial };
  let start = 0;
  return shots.map((shot, index) => {
    const place = places.find(p => p.id === atlasItinerary[index]);
    const to = pose(place, from.lon);
    const leg = { ...shot, from, to, start, travel: place ? arrival : 1 };
    from = to;
    start += shot.duration;
    return leg;
  });
}

type Shot = Pick<ReturnType<typeof composeTour>[number], 'from' | 'to' | 'wide' | 'lift' | 'bank' | 'arc' | 'travel'>;

export function sampleMove(leg: Shot, t: number, view: GlobeView) {
  const { from, to, travel } = leg;
  // Keep orbital travel independent of the local descent. A wide shot can
  // pass through the same zoom as a landing without spawning an exhibit.
  const phase = Math.min(t / travel, 1);
  const depart = from.subject ? (to.subject ? .30 : .50) : 0;
  const arrive = to.subject ? (from.subject ? .51 : .33) : 1;
  const flight = ease(phase, depart * .55, to.subject ? arrive + .055 : .98);
  const lift = Math.sin(Math.PI * flight);
  const leaving = phase < (depart + arrive) * .5;
  const pull = ease(phase, 0, depart || .24);
  const push = ease(phase, to.subject ? arrive - .105 : .54, 1);
  view.lon = lerp(from.lon, to.lon, flight);
  view.lat = lerp(from.lat, to.lat, flight) + leg.lift * lift;
  view.bank = lerp(from.bank, 0, flight) + leg.bank * lift;
  view.zoom = lerp(lerp(from.zoom, leg.wide, pull), to.zoom, push);
  if (leaving) {
    view.subject = from.subject;
    view.descent = depart ? from.descent * Math.max(0, 1 - phase / depart) : 0;
    view.yaw = from.yaw - leg.arc * pull * .52;
    view.pitch = lerp(from.pitch, Math.PI / 2, pull);
  } else {
    view.subject = to.subject;
    const descent = arrive < 1 ? Math.max(0, (phase - arrive) / (1 - arrive)) : 0;
    view.descent = descent;
    // Start down the surface normal. Track the rim in a shallow arc as
    // the skyline rises and the camera levels out over the water.
    // Carry a little of the orbit across the chapter hold so that the
    // completed skyline gets its own moving shot before departure.
    const orbit = ease(t, travel * (arrive + .13 * (1 - arrive)), 1);
    view.yaw = to.yaw + leg.arc * (1 - orbit);
    view.pitch = lerp(Math.PI / 2, to.pitch, ease(descent, .035, .99));
  }
  return flight;
}
