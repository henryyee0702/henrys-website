import { MathUtils } from 'three';
import { atlasItinerary, atlasOverview, type AtlasPlace } from '@/content/atlas';

export type GlobeView = { lat: number; lon: number; zoom: number; bank: number };
export type TourState = 'idle' | 'playing' | 'paused' | 'ended';
export const shortLongitude = (from: number, to: number) => from + MathUtils.euclideanModulo(to - from + 180, 360) - 180;

// Each move has a departure, a travelling shot and a small settling movement.
// The final pose of a shot is also the exact first pose of the following one.
const direction = [
  { duration: 3700, travelling: .61, wide: .98, zoom: 1.50, lift: 4, bank: -2.0 },
  { duration: 5700, travelling: .64, wide: .88, zoom: 1.34, lift: 15, bank: 3.5 },
  { duration: 4350, travelling: .55, wide: 1.08, zoom: 1.54, lift: 5, bank: -2.4 },
  { duration: 5600, travelling: .63, wide: .90, zoom: 1.45, lift: 11, bank: 2.8 },
  { duration: 3100, travelling: .91, wide: 1.03, zoom: 1, lift: 3, bank: -1.2 },
];

export function composeTour(initial: GlobeView, places: readonly AtlasPlace[]) {
  let from = { ...initial };
  let start = 0;
  let origin: AtlasPlace | undefined;
  return direction.map((shot, index) => {
    const place = places.find(p => p.id === atlasItinerary[index]);
    const target = place ?? atlasOverview;
    const to = { lat: target.lat, lon: shortLongitude(from.lon, target.lon), zoom: shot.zoom, bank: 0 };
    const leg = { ...shot, origin, place, from, to, start };
    from = to;
    start += shot.duration;
    origin = place;
    return leg;
  });
}

export function sampleTour(leg: ReturnType<typeof composeTour>[number], t: number, view: GlobeView) {
  const ease = MathUtils.smootherstep;
  const lerp = MathUtils.lerp;
  const travel = ease(t, 0, leg.travelling);
  const settle = ease(t, leg.travelling, 1);
  const arc = Math.sin(travel * Math.PI);
  const drift = travel * (1 - settle);
  view.lon = lerp(leg.from.lon, leg.to.lon, travel) - Math.sign(leg.to.lon - leg.from.lon) * 2.4 * drift;
  view.lat = lerp(leg.from.lat, leg.to.lat, travel) + leg.lift * arc + 1.1 * drift;
  view.bank = lerp(leg.from.bank, leg.to.bank, travel) + leg.bank * (arc + .16 * drift);
  const pullback = lerp(leg.from.zoom, leg.wide, ease(travel, 0, .45));
  view.zoom = lerp(pullback, leg.to.zoom, ease(travel, .32, 1)) - .027 * drift;
  return travel;
}
