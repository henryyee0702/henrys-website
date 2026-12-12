export const atlasPlaces = [
  { id: 'shanghai', zh: '上海', en: 'Shanghai', lat: 31.2304, lon: 121.4737, date: '2026.10', title: ['《鹽埕的冰》入圍'], titleEn: 'The Melting Time · Official Selection', body: '入圍第十屆 We愛兩岸青年短片大賽，赴上海參與影展交流。', bodyEn: 'Selected for the 10th We Love Cross-Strait Youth Short Film Competition. I joined the filmmakers’ exchange in Shanghai.', link: '/#honor-2026-shanghai', action: '看入圍證書', actionEn: 'View certificate' },
  { id: 'taiwan', zh: '台灣', en: 'Taiwan', lat: 22.627, lon: 120.265, date: '2022 — 2026', title: ['國立中山大學', '電機工程學士'], titleEn: 'B.S. in Electrical Engineering · NSYSU', body: '在高雄學習積體電路設計、帶領慢跑社，也在鹽埕拍電影。', bodyEn: 'In Kaohsiung, I studied integrated circuit design, led the university jogging club, and made a film about Yancheng.', link: '/works/the-melting-time/', action: '探索作品', actionEn: 'Explore the film' },
  { id: 'maryland', zh: '馬里蘭', en: 'Maryland', lat: 38.9869, lon: -76.9426, date: '2026.02', title: ['馬里蘭大學', '學院市分校'], titleEn: 'University of Maryland, College Park', body: '透過教育部與學術交流基金會的 EMI 計畫，走進電機與電腦工程研究所的課堂。', bodyEn: 'Through the FSE–MOE EMI program, I observed graduate electrical and computer engineering classes at College Park.', link: '/#honor-2026', action: '看計畫證書', actionEn: 'View certificate' },
  { id: 'san-diego', zh: '聖地牙哥', en: 'San Diego', lat: 32.8801, lon: -117.234, date: '2026.06 — 08', title: ['Kastner 研究團隊', '暑期研究員'], titleEn: 'Summer Researcher · UC San Diego', body: '在 Ryan Kastner 教授團隊建立階層式 FPGA 佈局繞線流程，驗證邏輯區塊拼接後的時序與寄生參數。', bodyEn: 'In Ryan Kastner’s group, I built a hierarchical FPGA place-and-route flow and checked timing and parasitics across assembled blocks.', link: '/#honor-2026-ucsd', action: '看研究證書', actionEn: 'View certificate' },
] as const;

export type AtlasPlace = typeof atlasPlaces[number];

// Short subtitles keep the artwork, story and link together on a phone.
export const atlasCaptions = {
  taiwan: ['在高雄學晶片設計，也在鹽埕拍電影。', 'I studied chip design in Kaohsiung and filmed in Yancheng.'],
  maryland: ['透過 EMI 計畫，旁聽電機研究所課程。', 'I observed graduate ECE classes through the FSE–MOE EMI program.'],
  'san-diego': ['研究 FPGA 佈局繞線與時序驗證。', 'I worked on hierarchical FPGA placement, routing and timing.'],
  shanghai: ['帶著《鹽埕的冰》到上海參展交流。', 'I took The Melting Time to Shanghai for a filmmakers’ exchange.'],
} satisfies Record<AtlasPlace['id'], [string, string]>;
export const atlasItinerary: AtlasPlace['id'][] = ['taiwan', 'maryland', 'san-diego', 'shanghai'];
export const atlasOverview = { lat:38, lon:-164 };

// Orthographic projection for the still rendered from the opening camera, including the pin height.
export function openingPin(place: AtlasPlace) {
  const rad = Math.PI / 180, lat = place.lat * rad, tilt = atlasOverview.lat * rad;
  const longitude = (place.lon - atlasOverview.lon) * rad;
  const scale = 50 * 1.022 / 1.115;
  const x = Math.cos(lat) * Math.sin(longitude);
  const y = Math.sin(lat) * Math.cos(tilt) - Math.cos(lat) * Math.cos(longitude) * Math.sin(tilt);
  return `left:${50 + x * scale}%;top:${50 - y * scale}%`;
}
