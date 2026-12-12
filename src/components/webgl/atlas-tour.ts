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
  { duration: 5000, travel: .53, wide: .98, lift: 4, bank: -2, arc: -.43 },
  { duration: 7200, travel: .62, wide: .86, lift: 15, bank: 4.5, arc: .55 },
  { duration: 6000, travel: .55, wide: 1.04, lift: 5, bank: -3.4, arc: -.81 },
  { duration: 7200, travel: .61, wide: .88, lift: 11, bank: 3.8, arc: -.52 },
  { duration: 3400, travel: .97, wide: .97, lift: 3, bank: -1.2, arc: 0 },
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
  const takeoff = ease(phase, 0, .405);
  const flight = ease(phase, from.subject ? .18 : 0, to.subject ? .69 : 1);
  const approach = ease(phase, from.subject ? .465 : .365, 1);
  const orbit = ease(t, travel * .72, 1);
  const lift = Math.sin(flight * Math.PI);
  view.lon = lerp(from.lon, to.lon, flight);
  view.lat = lerp(from.lat, to.lat, flight) + leg.lift * lift;
  view.bank = lerp(from.bank, 0, flight) + leg.bank * lift;
  view.zoom = lerp(lerp(from.zoom, leg.wide, takeoff), to.zoom, approach);
  // Switch exhibits only while the camera is wide enough to hide both.
  if (phase < .45) {
    view.subject = from.subject;
    view.yaw = from.yaw + leg.arc * takeoff * .18;
    view.pitch = from.pitch;
  } else {
    view.subject = to.subject;
    view.yaw = to.yaw + leg.arc * (1 - orbit);
    view.pitch = to.pitch + (leg.arc ? .109 * (1 - orbit) : 0);
  }
  return flight;
}
