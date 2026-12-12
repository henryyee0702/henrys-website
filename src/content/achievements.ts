/**
 * Achievement / Honor data.
 *
 * Extracted from AchievementTimeline.tsx so that content (titles,
 * years, texture URLs, artifact configs) can be maintained separately
 * from the 800+ line animation component.
 */
import bookAwardFront from '@/assets/honors/book-award-front.webp?url';
import runningClubFront from '@/assets/honors/running-club-front.webp?url';
import youthFilmFront from '@/assets/honors/youth-film-award-front.webp?url';
import youthFilmBack from '@/assets/honors/youth-film-award-back.jpg?url';
import fulbrightFront from '@/assets/honors/fulbright-front.webp?url';
import ucsdIsrpFront from '@/assets/honors/ucsd-isrp-front.webp?url';
import ucsdIsrpDocument from '@/assets/honors/ucsd-isrp-certificate.pdf?url';
import shanghaiInside from '@/assets/honors/shanghai-finalist-front.webp?url';
import shanghaiOutside from '@/assets/honors/shanghai-finalist-back.webp?url';

export type HonorArtifactRecipe = 'book-award' | 'jogging-president' | 'micro-movie-gold' | 'fulbright-emi' | 'ucsd-isrp' | 'shanghai-finalist';

export interface HonorArtifactConfig {
  recipe: HonorArtifactRecipe;
  frontTextureUrl: string;
  documentUrl?: string;
  backTextureUrl?: string;
  orientation: 'portrait' | 'landscape';
  accentColor: string;
  lightColor?: string;
  initialFace?: 'front' | 'back';
  emissiveIntensity?: number;
  floatingAmplitude?: number;
  cameraDistance?: number;
  scale?: number;
  baseRotationX?: number;
  baseRotationY?: number;
  staticImageAlt: string;
}

export interface Achievement {
  id: string;
  programLabel?: string;
  titleZh: string;
  titleZhLines: {
    base: string[];
    lg?: string[];
  };
  titleEn: string;
  titleEnLines: {
    base: string[];
    lg?: string[];
  };
  year: number;
  artifact: HonorArtifactConfig;
}

const GALLERY_WARM_LIGHT = '#ffefcc';

export const achievements: Achievement[] = [
  {
    id: 'honor-2022',
    titleZh: '國立中山大學電機工程學系書香獎',
    titleZhLines: {
      base: ['國立中山大學', '電機工程學系', '書香獎'],
      lg: ['國立中山大學', '電機工程學系書香獎'],
    },
    titleEn: 'National Sun Yat-sen University Department of Electrical Engineering Certificate of Excellent Student Award',
    titleEnLines: {
      base: ['National Sun Yat-sen University', 'Department of Electrical', 'Engineering', 'Certificate of Excellent', 'Student Award'],
      lg: ['National Sun Yat-sen University', 'Department of Electrical Engineering', 'Certificate of Excellent Student Award'],
    },
    year: 2022,
    artifact: {
      recipe: 'book-award' as const,
      frontTextureUrl: bookAwardFront,
      backTextureUrl: '/honors/nsysu-emblem-back.jpg',
      orientation: 'landscape' as const,
      accentColor: '#1e3a8a',
      lightColor: GALLERY_WARM_LIGHT,
      initialFace: 'front' as const,
      emissiveIntensity: 0.12,
      floatingAmplitude: 0.05,
      cameraDistance: 4.5,
      scale: 1,
      baseRotationX: 0.05,
      baseRotationY: -0.15,
      staticImageAlt: '國立中山大學書香獎獎狀 3D 預覽',
    },
  },
  {
    id: 'honor-2024',
    titleZh: '國立中山大學慢跑社社長',
    titleZhLines: {
      base: ['國立中山大學', '慢跑社社長'],
      lg: ['國立中山大學', '慢跑社社長'],
    },
    titleEn: 'National Sun Yat-sen University Jogging Club President',
    titleEnLines: {
      base: ['National Sun Yat-sen University', 'Jogging Club', 'President'],
      lg: ['National Sun Yat-sen University', 'Jogging Club President'],
    },
    year: 2024,
    artifact: {
      recipe: 'jogging-president' as const,
      frontTextureUrl: runningClubFront,
      backTextureUrl: '/honors/nsysu-emblem-back.jpg',
      orientation: 'landscape' as const,
      accentColor: '#1e3a8a',
      lightColor: GALLERY_WARM_LIGHT,
      initialFace: 'front' as const,
      emissiveIntensity: 0.12,
      floatingAmplitude: 0.05,
      cameraDistance: 4.5,
      scale: 1,
      baseRotationX: 0.05,
      baseRotationY: 0.15,
      staticImageAlt: '慢跑社長幹部證明 3D 預覽',
    },
  },
  {
    id: 'honor-2025',
    titleZh: '中華民國微電影協會青春有影大學盃金獎',
    titleZhLines: {
      base: ['中華民國微電影協會', '青春有影大學盃金獎'],
      lg: ['中華民國微電影協會', '青春有影大學盃金獎'],
    },
    titleEn: 'Gold Award (University Category), 11th Youth Film Awards 2025, Micro Movie Association',
    titleEnLines: {
      base: ['Gold Award', '(University Category),', '11th Youth Film Awards 2025,', 'Micro Movie Association'],
      lg: ['Gold Award (University Category),', '11th Youth Film Awards 2025,', 'Micro Movie Association'],
    },
    year: 2025,
    artifact: {
      recipe: 'micro-movie-gold' as const,
      frontTextureUrl: youthFilmFront,
      backTextureUrl: youthFilmBack,
      orientation: 'portrait' as const,
      accentColor: '#78350f',
      lightColor: GALLERY_WARM_LIGHT,
      initialFace: 'front' as const,
      emissiveIntensity: 0.12,
      floatingAmplitude: 0.05,
      cameraDistance: 5.2,
      scale: 1,
      baseRotationX: 0.05,
      baseRotationY: -0.15,
      staticImageAlt: '青春有影 2025 大學盃金獎獎狀 3D 預覽',
    },
  },
  {
    id: 'honor-2026',
    programLabel: 'EMI',
    titleZh: '教育部 × Fulbright「EMI免試計畫」',
    titleZhLines: {
      base: ['教育部 × Fulbright', '「EMI免試計畫」'],
      lg: ['教育部 × Fulbright', '「EMI免試計畫」'],
    },
    titleEn: 'Ministry of Education × Fulbright EMI Test-Waiver Program',
    titleEnLines: {
      base: ['Ministry of Education × Fulbright', 'EMI Test-Waiver Program'],
      lg: ['Ministry of Education × Fulbright', 'EMI Test-Waiver Program'],
    },
    year: 2026,
    artifact: {
      recipe: 'fulbright-emi' as const,
      frontTextureUrl: fulbrightFront,
      orientation: 'landscape' as const,
      accentColor: '#7f1d1d',
      lightColor: GALLERY_WARM_LIGHT,
      initialFace: 'front' as const,
      emissiveIntensity: 0.12,
      floatingAmplitude: 0.05,
      cameraDistance: 4.5,
      scale: 1,
      baseRotationX: 0.05,
      baseRotationY: -0.15,
      staticImageAlt: 'Fulbright EMI 計畫證書 3D 預覽',
    },
  },
  {
    id: 'honor-2026-ucsd',
    programLabel: 'ISRP',
    titleZh: '加州大學聖地牙哥分校國際暑期研究計畫成就證書',
    titleZhLines: { base: ['加州大學聖地牙哥分校', '國際暑期研究計畫', '成就證書'] },
    titleEn: 'UC San Diego International Summer Research Program · Certificate of Achievement',
    titleEnLines: {
      base: ['UC San Diego International', 'Summer Research Program', 'Certificate of Achievement'],
      lg: ['UC San Diego', 'International Summer Research Program', 'Certificate of Achievement'],
    },
    year: 2026,
    artifact: {
      recipe: 'ucsd-isrp' as const,
      frontTextureUrl: ucsdIsrpFront,
      documentUrl: ucsdIsrpDocument,
      orientation: 'landscape' as const,
      accentColor: '#b77b33',
      baseRotationX: 0.04,
      baseRotationY: -0.12,
      staticImageAlt: 'UC San Diego ISRP 2026 成就證書 3D 預覽',
    },
  },
  {
    id: 'honor-2026-shanghai',
    programLabel: 'We愛',
    titleZh: '上海第十屆 We愛兩岸青年短片大賽《鹽埕的冰》入圍',
    titleZhLines: { base: ['上海 We愛短片大賽', '《鹽埕的冰》入圍'] },
    titleEn: 'The Melting Time · Official Selection, 10th We Love Cross-Strait Youth Short Film Competition, Shanghai',
    titleEnLines: {
      base: ['The Melting Time', 'Official Selection · 10th We Love', 'Cross-Strait Youth Short Film', 'Competition, Shanghai'],
      lg: ['The Melting Time · Official Selection', '10th We Love Cross-Strait', 'Youth Short Film Competition, Shanghai'],
    },
    year: 2026,
    artifact: {
      recipe: 'shanghai-finalist' as const,
      frontTextureUrl: shanghaiInside,
      backTextureUrl: shanghaiOutside,
      orientation: 'landscape' as const,
      accentColor: '#a94737',
      baseRotationY: -0.10,
      staticImageAlt: '上海 We愛短片大賽《鹽埕的冰》入圍證書 3D 預覽',
    },
  },
].sort((a, b) => a.year - b.year);
