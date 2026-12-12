import { MathUtils } from 'three';
import { atlasItinerary, atlasOverview, type AtlasPlace } from '@/content/atlas';
import { framing } from './atlas/miniature';

export type GlobeView = {
  lat: number; lon: number; zoom: number; bank: number;
  subject?: AtlasPlace; yaw: number; pitch: number;
};
export type TourState = 'idle' | 'playing' | 'paused' | 'ended';
export const shortLongitude = (from: number, to: number) => from + MathUtils.euclideanModulo(to - from + 180, 360) - 180;
const { lerp, smootherstep: ease } = MathUtils;

// A complete take can be sampled in either direction, including mid-flight.
// Each chapter opens on the same transform that closes the preceding chapter.
const shots = [
  { duration: 5000, travel: .62, wide: .95, lift: 7, bank: -7, arc: -.98 },
  { duration: 7200, travel: .67, wide: .81, lift: 21, bank: 10, arc: 1.13 },
  { duration: 6000, travel: .62, wide: 1.065, lift: 6, bank: -8, arc: -1.31 },
  { duration: 7200, travel: .68, wide: .84, lift: 19, bank: 9, arc: -.96 },
  { duration: 3400, travel: 1, wide: .85, lift: 6, bank: -4.5, arc: .68 },
];
export const duration = shots.reduce((total, shot) => total + shot.duration, 0);

export function pose(place?: AtlasPlace, longitude = atlasOverview.lon): GlobeView {
  const target = place ?? atlasOverview;
  const angle = place && framing[place.id];
  return {
    lat: target.lat, lon: shortLongitude(longitude, target.lon), zoom: place ? 2.54 : 1, bank: 0,
    subject: place, yaw: angle?.yaw ?? 0, pitch: angle?.pitch ?? .21,
  };
}

export function composeTour(initial: GlobeView, places: readonly AtlasPlace[]) {
  let from = { ...initial };
  let start = 0;
  return shots.map((shot, index) => {
    const place = places.find(p => p.id === atlasItinerary[index]);
    const to = pose(place, from.lon);
    const leg = { ...shot, from, to, start };
    from = to;
    start += shot.duration;
    return leg;
  });
}

type Shot = Pick<ReturnType<typeof composeTour>[number], 'from' | 'to' | 'wide' | 'lift' | 'bank' | 'arc' | 'travel'>;

export function sampleMove(leg: Shot, t: number, view: GlobeView) {
  const { from, to, travel } = leg;
  const phase = t / travel;
  const takeoff = ease(phase, 0, .41);
  const flight = ease(phase, from.subject ? .15 : 0, to.subject ? .68 : 1);
  const approach = ease(phase, from.subject ? .46 : .37, 1);
  const orbit = ease(t, travel * .68, travel === 1 ? 1 : .88);
  const lift = Math.sin(flight * Math.PI);
  view.lon = lerp(from.lon, to.lon, flight);
  view.lat = lerp(from.lat, to.lat, flight) + leg.lift * lift;
  view.bank = lerp(from.bank, 0, flight) + leg.bank * lift;
  view.zoom = lerp(lerp(from.zoom, leg.wide, takeoff), to.zoom, approach);
  // Switch exhibits only while the camera is wide enough to hide both.
  if (phase < .45) {
    view.subject = from.subject;
    view.yaw = from.yaw - leg.arc * takeoff * .64;
    view.pitch = lerp(from.pitch, .89, takeoff);
  } else {
    view.subject = to.subject;
    view.yaw = to.yaw + leg.arc * (1 - orbit);
    // Cross the dial from overhead, then level off at the waterline. A
    // direct selection settles at t=1 even when there is no chapter hold.
    view.pitch = to.pitch + (leg.arc ? .56 * (1 - ease(t, travel * .64, Math.min(1, travel * 1.27))) : 0);
  }
  return flight;
}
