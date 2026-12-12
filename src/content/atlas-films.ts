import type { AtlasPlace } from './atlas';
import kaohsiung from '@/assets/atlas/films/kaohsiung.jpg?url';
import maryland from '@/assets/atlas/films/maryland.jpg?url';
import ucsd from '@/assets/atlas/films/ucsd.jpg?url';
import shanghai from '@/assets/atlas/films/shanghai.jpg?url';

// One destination for the poster, lens, printed code and accessible links.
// Only the original public cover is served locally. Playback stays off-site.
export const atlasFilms = {
  taiwan: {
    landmark: '高雄 85 大樓', landmarkEn: '85 Sky Tower',
    title: '畢業致詞，突然脫稿', en: 'Going off script at graduation',
    cover: kaohsiung, platform: 'YouTube', runtime: '05:44', ink: '#103033',
    href: 'https://youtu.be/RyuGHz8OxaE?si=dFR5AdT9tiaLMdZr',
  },
  maryland: {
    landmark: '馬里蘭大學紀念教堂', landmarkEn: 'Memorial Chapel',
    title: '夢回馬里蘭', en: 'Dreaming of Maryland',
    cover: maryland, platform: 'YouTube', runtime: '07:12', ink: '#3e1f20',
    href: 'https://youtu.be/Y-fWkrib8aU?si=Wh4VEB1Dv2i2NvJE',
  },
  'san-diego': {
    landmark: 'UCSD 蓋澤爾圖書館', landmarkEn: 'Geisel Library',
    title: '值得嗎？', en: 'A summer of research at UC San Diego',
    cover: ucsd, platform: 'YouTube', runtime: '04:34', ink: '#122a45',
    href: 'https://youtu.be/kJjMvYuUWP4?si=ujNXqb8Nk3vqoPUZ',
  },
  shanghai: {
    landmark: '上海陸家嘴', landmarkEn: 'Lujiazui, Shanghai',
    title: '我又要致詞了？！', en: 'Another speech?!',
    cover: shanghai, platform: 'Instagram', runtime: 'REEL', ink: '#321e30',
    href: 'https://www.instagram.com/reel/DfZpNUqzILF/?cnvx=NW12czM2bHR0YW53',
  },
} satisfies Record<AtlasPlace['id'], {
  landmark: string; landmarkEn: string; title: string; en: string; cover: string;
  platform: string; runtime: string; ink: string; href: string;
}>;
