import reliefUrl from '@/assets/atlas/earth-relief.webp?url';
import heightUrl from '@/assets/atlas/earth-height.webp?url';
import citiesUrl from '@/assets/atlas/black-marble-2016.jpg?url';

// Keep this module independent of Three. Start the requests as the globe
// enters view, then give the renderer the very same images to decode.
export function loadEarthMaps() {
  const load = (url: string) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.src = url;
    return image;
  };
  return { relief: load(reliefUrl), height: load(heightUrl), lights: load(citiesUrl) };
}

export type EarthMaps = ReturnType<typeof loadEarthMaps>;
