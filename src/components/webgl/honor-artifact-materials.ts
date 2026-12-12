import * as THREE from 'three';
import type { HonorArtifactConfig } from '@/content/achievements';
import { createBookletGeometry } from './honor-booklet';

const createBaseFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) =>
  new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.85,
    metalness: 0.1,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity,
  });

const createJoggingFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) => {
  const material = createBaseFrontMaterial(texture, emissiveIntensity);

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float roughnessFactor = roughness;
      #ifdef USE_MAP
        vec4 texColor = texture2D( map, vMapUv );
        float lumFront = dot(texColor.rgb, vec3(0.299, 0.587, 0.114));
        float isBlueFront = smoothstep(0.05, 0.2, texColor.b - texColor.r);
        float isDarkFront = step(lumFront, 0.7) * (1.0 - isBlueFront);
        float isNameArea = step(0.55, vMapUv.y) * step(vMapUv.y, 0.65) * step(0.15, vMapUv.x) * step(vMapUv.x, 0.45);
        float isNameInk = isDarkFront * isNameArea;
        float isBorderOrLogoArea = step(vMapUv.x, 0.13) + step(0.87, vMapUv.x) + step(0.81, vMapUv.y) + step(vMapUv.y, 0.14);
        isBorderOrLogoArea = min(isBorderOrLogoArea, 1.0);
        float isGoldFoil = isDarkFront * isBorderOrLogoArea;
        float isOtherDark = isDarkFront * (1.0 - isNameArea) * (1.0 - isBorderOrLogoArea);
        float isPaperFront = 1.0 - clamp(isBlueFront + isDarkFront, 0.0, 1.0);
        vec3 paleChampagneGold = vec3(0.85, 0.80, 0.58);
        diffuseColor.rgb = diffuseColor.rgb * (1.0 - isGoldFoil) + paleChampagneGold * isGoldFoil;
        roughnessFactor = 0.98 * isPaperFront + 0.15 * isGoldFoil + 0.25 * isNameInk + 0.35 * isBlueFront + 0.4 * isOtherDark;
      #endif
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      #ifdef USE_MAP
        vec4 texColorM = texture2D( map, vMapUv );
        float lumFrontM = dot(texColorM.rgb, vec3(0.299, 0.587, 0.114));
        float isBlueFrontM = smoothstep(0.05, 0.2, texColorM.b - texColorM.r);
        float isDarkFrontM = step(lumFrontM, 0.7) * (1.0 - isBlueFrontM);
        float isNameAreaM = step(0.55, vMapUv.y) * step(vMapUv.y, 0.65) * step(0.15, vMapUv.x) * step(vMapUv.x, 0.45);
        float isNameInkM = isDarkFrontM * isNameAreaM;
        float isBorderOrLogoAreaM = step(vMapUv.x, 0.13) + step(0.87, vMapUv.x) + step(0.81, vMapUv.y) + step(vMapUv.y, 0.14);
        isBorderOrLogoAreaM = min(isBorderOrLogoAreaM, 1.0);
        float isGoldFoilM = isDarkFrontM * isBorderOrLogoAreaM;
        float isOtherDarkM = isDarkFrontM * (1.0 - isNameAreaM) * (1.0 - isBorderOrLogoAreaM);
        float isPaperFrontM = 1.0 - clamp(isBlueFrontM + isDarkFrontM, 0.0, 1.0);
        metalnessFactor = 0.0 * isPaperFrontM + 0.95 * isGoldFoilM + 0.85 * isNameInkM + 0.5 * isBlueFrontM + 0.6 * isOtherDarkM;
      #endif
      `,
    );
  };

  material.customProgramCacheKey = () => 'jogging-president-front-v1';
  return material;
};

const createBookAwardFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) => {
  const material = createBaseFrontMaterial(texture, emissiveIntensity);

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float roughnessFactor = roughness;
      #ifdef USE_MAP
        vec3 origColor = diffuseColor.rgb;
        float lumFront = dot(origColor, vec3(0.299, 0.587, 0.114));
        float isBlueFront = smoothstep(0.05, 0.25, origColor.b - origColor.r);
        float isRedFront = smoothstep(0.15, 0.25, origColor.r - origColor.g) * smoothstep(0.15, 0.25, origColor.r - origColor.b);
        float isGoldFront = smoothstep(0.05, 0.25, origColor.r - origColor.b) * smoothstep(0.05, 0.2, origColor.g - origColor.b) * (1.0 - isRedFront);
        float isDarkFront = step(lumFront, 0.6) * (1.0 - isBlueFront) * (1.0 - isRedFront) * (1.0 - isGoldFront);
        float isPaperFront = 1.0 - clamp(isBlueFront + isRedFront + isGoldFront + isDarkFront, 0.0, 1.0);
        roughnessFactor = 0.98 * isPaperFront + 0.3 * isGoldFront + 0.3 * isRedFront + 0.35 * isBlueFront + 0.4 * isDarkFront;
      #endif
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      #ifdef USE_MAP
        vec3 origColorM = diffuseColor.rgb;
        float lumFrontM = dot(origColorM, vec3(0.299, 0.587, 0.114));
        float isBlueFrontM = smoothstep(0.05, 0.25, origColorM.b - origColorM.r);
        float isRedFrontM = smoothstep(0.15, 0.25, origColorM.r - origColorM.g) * smoothstep(0.15, 0.25, origColorM.r - origColorM.b);
        float isGoldFrontM = smoothstep(0.05, 0.25, origColorM.r - origColorM.b) * smoothstep(0.05, 0.2, origColorM.g - origColorM.b) * (1.0 - isRedFrontM);
        float isDarkFrontM = step(lumFrontM, 0.6) * (1.0 - isBlueFrontM) * (1.0 - isRedFrontM) * (1.0 - isGoldFrontM);
        float isPaperFrontM = 1.0 - clamp(isBlueFrontM + isRedFrontM + isGoldFrontM + isDarkFrontM, 0.0, 1.0);
        metalnessFactor = 0.0 * isPaperFrontM + 0.8 * isGoldFrontM + 0.65 * isRedFrontM + 0.5 * isBlueFrontM + 0.3 * isDarkFrontM;
        float isCenterLogo = isGoldFrontM * step(0.3, vMapUv.x) * step(vMapUv.x, 0.7) * step(0.2, vMapUv.y) * step(vMapUv.y, 0.8);
        float isBorderGold = isGoldFrontM * (1.0 - isCenterLogo);
        vec3 lighterGoldBorder = origColorM + vec3(0.15, 0.15, 0.10);
        vec3 fadedCenterGold = origColorM + vec3(0.45, 0.45, 0.40);
        diffuseColor.rgb = mix(diffuseColor.rgb, lighterGoldBorder, isBorderGold);
        diffuseColor.rgb = mix(diffuseColor.rgb, fadedCenterGold, isCenterLogo);
      #endif
      `,
    );
  };

  material.customProgramCacheKey = () => 'book-award-front-v1';
  return material;
};

const createMicroMovieFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) => {
  const material = createBaseFrontMaterial(texture, emissiveIntensity);

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float roughnessFactor = roughness;
      #ifdef USE_MAP
        float isRedFront = smoothstep(0.15, 0.25, diffuseColor.r - diffuseColor.g) * smoothstep(0.15, 0.25, diffuseColor.r - diffuseColor.b);
        float isGoldFront = smoothstep(0.1, 0.25, diffuseColor.r - diffuseColor.b) * smoothstep(0.05, 0.2, diffuseColor.g - diffuseColor.b) * (1.0 - isRedFront);
        float lumFront = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float isDarkFront = smoothstep(0.6, 0.3, lumFront) * (1.0 - isRedFront) * (1.0 - isGoldFront);
        float isPaperFront = 1.0 - clamp(isRedFront + isGoldFront + isDarkFront, 0.0, 1.0);
        roughnessFactor = 0.98 * isPaperFront + 0.3 * isRedFront + 0.35 * isGoldFront + 0.4 * isDarkFront;
      #endif
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      #ifdef USE_MAP
        float isRedFrontM = smoothstep(0.15, 0.25, diffuseColor.r - diffuseColor.g) * smoothstep(0.15, 0.25, diffuseColor.r - diffuseColor.b);
        float isGoldFrontM = smoothstep(0.1, 0.25, diffuseColor.r - diffuseColor.b) * smoothstep(0.05, 0.2, diffuseColor.g - diffuseColor.b) * (1.0 - isRedFrontM);
        float lumFrontM = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float isDarkFrontM = smoothstep(0.6, 0.3, lumFrontM) * (1.0 - isRedFrontM) * (1.0 - isGoldFrontM);
        float isPaperFrontM = 1.0 - clamp(isRedFrontM + isGoldFrontM + isDarkFrontM, 0.0, 1.0);
        metalnessFactor = 0.0 * isPaperFrontM + 0.65 * isRedFrontM + 0.7 * isGoldFrontM + 0.5 * isDarkFrontM;
      #endif
      `,
    );
  };

  material.customProgramCacheKey = () => 'micro-movie-front-v1';
  return material;
};

const createFulbrightFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) => {
  const material = createBaseFrontMaterial(texture, emissiveIntensity);

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float roughnessFactor = roughness;
      #ifdef USE_MAP
        float isRedFront = smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.g) * smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.b);
        float isBlueFront = smoothstep(0.1, 0.2, diffuseColor.b - diffuseColor.r) * smoothstep(0.05, 0.15, diffuseColor.b - diffuseColor.g);
        float isGoldFront = smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.b) * smoothstep(0.1, 0.2, diffuseColor.g - diffuseColor.b) * (1.0 - isRedFront);
        float lumFront = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float isDarkFront = smoothstep(0.5, 0.2, lumFront) * (1.0 - isRedFront) * (1.0 - isBlueFront) * (1.0 - isGoldFront);
        float isNameArea = step(0.44, vMapUv.y) * step(vMapUv.y, 0.55) * step(0.2, vMapUv.x) * step(vMapUv.x, 0.8);
        float isNameInk = isDarkFront * isNameArea;
        float isOtherDark = isDarkFront * (1.0 - isNameArea);
        float isPaperFront = 1.0 - clamp(isRedFront + isBlueFront + isGoldFront + isDarkFront, 0.0, 1.0);
        roughnessFactor = 0.98 * isPaperFront + 0.3 * isRedFront + 0.35 * isBlueFront + 0.25 * isGoldFront + 0.15 * isNameInk + 0.4 * isOtherDark;
      #endif
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      #ifdef USE_MAP
        float isRedFrontM = smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.g) * smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.b);
        float isBlueFrontM = smoothstep(0.1, 0.2, diffuseColor.b - diffuseColor.r) * smoothstep(0.05, 0.15, diffuseColor.b - diffuseColor.g);
        float isGoldFrontM = smoothstep(0.1, 0.2, diffuseColor.r - diffuseColor.b) * smoothstep(0.1, 0.2, diffuseColor.g - diffuseColor.b) * (1.0 - isRedFrontM);
        float lumFrontM = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float isDarkFrontM = smoothstep(0.5, 0.2, lumFrontM) * (1.0 - isRedFrontM) * (1.0 - isBlueFrontM) * (1.0 - isGoldFrontM);
        float isNameAreaM = step(0.44, vMapUv.y) * step(vMapUv.y, 0.55) * step(0.2, vMapUv.x) * step(vMapUv.x, 0.8);
        float isNameInkM = isDarkFrontM * isNameAreaM;
        float isOtherDarkM = isDarkFrontM * (1.0 - isNameAreaM);
        float isPaperFrontM = 1.0 - clamp(isRedFrontM + isBlueFrontM + isGoldFrontM + isDarkFrontM, 0.0, 1.0);
        metalnessFactor = 0.0 * isPaperFrontM + 0.6 * isRedFrontM + 0.4 * isBlueFrontM + 0.7 * isGoldFrontM + 0.85 * isNameInkM + 0.3 * isOtherDarkM;
      #endif
      `,
    );
  };

  material.customProgramCacheKey = () => 'fulbright-front-v1';
  return material;
};

const createTexturedFoilBackMaterial = (texture: THREE.Texture) => {
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.5,
    metalness: 0.5,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.12,
  });

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float lumBack = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float isDark = step(lumBack, 0.7);
      float isPaper = 1.0 - isDark;
      float roughnessFactor = roughness;
      roughnessFactor = 0.45 * isPaper + 0.25 * isDark;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      float lumBackM = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float isDarkM = step(lumBackM, 0.7);
      float isPaperM = 1.0 - isDarkM;
      metalnessFactor = 0.1 * isPaperM + 0.85 * isDarkM;
      `,
    );
  };

  material.customProgramCacheKey = () => 'textured-foil-back-v1';
  return material;
};

const createMicroMovieBackMaterial = (texture: THREE.Texture) => {
  texture.repeat.set(4, 4);
  texture.offset.set(-1.5, -1.5);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.5,
    metalness: 0.5,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.12,
  });

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      float isRed = step(diffuseColor.g + 0.15, diffuseColor.r) * step(diffuseColor.b + 0.15, diffuseColor.r);
      float lumBack = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float isBlack = (1.0 - isRed) * step(lumBack, 0.6);
      float isPaper = (1.0 - isRed) * step(0.6, lumBack);

      vec3 redFoil = vec3(0.88, 0.12, 0.18);
      vec3 blackFoil = vec3(0.20, 0.20, 0.20);
      vec3 pearlYellow = vec3(1.0, 0.965, 0.875);
      vec3 paperColor = diffuseColor.rgb * pearlYellow;

      diffuseColor.rgb = paperColor * isPaper + redFoil * isRed + blackFoil * isBlack;

      float roughnessFactor = roughness;
      roughnessFactor = 0.35 * isPaper + 0.25 * isRed + 0.25 * isBlack;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      float metalnessFactor = metalness;
      float isRedM = step(diffuseColor.g + 0.15, diffuseColor.r) * step(diffuseColor.b + 0.15, diffuseColor.r);
      float lumBackM = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float isBlackM = (1.0 - isRedM) * step(lumBackM, 0.6);
      float isPaperM = (1.0 - isRedM) * step(0.6, lumBackM);
      metalnessFactor = 0.12 * isPaperM + 0.75 * isRedM + 0.8 * isBlackM;
      `,
    );
  };

  material.customProgramCacheKey = () => 'micro-movie-back-v1';
  return material;
};

const createIsrpFrontMaterial = (texture: THREE.Texture, emissiveIntensity: number) => {
  const material = new THREE.MeshPhysicalMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity,
    clearcoat: 1,
    clearcoatRoughness: 0.22,
  });

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        // Read the printed inks from the original scan in linear RGB. UV bounds keep the
        // signatures and body copy on uncoated paper even where their ink is also navy.
        float goldInk = smoothstep(0.10, 0.32, diffuseColor.r - diffuseColor.b)
          * smoothstep(0.035, 0.15, diffuseColor.g - diffuseColor.b);
        float corner = max(smoothstep(1.42, 1.48, vMapUv.x + vMapUv.y),
                           1.0 - smoothstep(0.30, 0.36, vMapUv.x + vMapUv.y));
        float navyVarnish = corner * (1.0 - smoothstep(0.07, 0.18, max(diffuseColor.r, diffuseColor.b)));
        float grainPhase = dot(vMapUv, vec2(73.0, 249.0)) * 6.2831853;
        float brushed = sin(grainPhase) * (1.0 - smoothstep(0.65, 3.0, fwidth(grainPhase)));
        float roughnessFactor = mix(0.93, mix(0.32, 0.44, corner) + 0.035 * brushed, goldInk);
        roughnessFactor = mix(roughnessFactor, 0.22, navyVarnish);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.0, 0.58, goldInk);')
      .replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        material.clearcoat *= max(0.25 * goldInk, 0.8 * navyVarnish);
      `);
  };
  material.customProgramCacheKey = () => 'ucsd-isrp-satin-gold-spot-varnish';
  return material;
};

const createShanghaiPrint = (texture: THREE.Texture, intensity = .12) => {
  const material = createBaseFrontMaterial(texture, intensity);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        float blueVarnish = smoothstep(.04, .22, diffuseColor.b - diffuseColor.r);
        float redInk = smoothstep(.08, .38, diffuseColor.r - max(diffuseColor.b, diffuseColor.g));
        float roughnessFactor = mix(mix(.92, .44, redInk), .24, blueVarnish);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .23 * redInk + .34 * blueVarnish;');
  };
  material.customProgramCacheKey = () => 'shanghai-booklet-ink';
  return material;
};

const createPaperBackMaterial = (color = 0xfdfdfd) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.8,
    metalness: 0.0,
  });

export function createHonorMesh(artifact: HonorArtifactConfig, front: THREE.Texture, back?: THREE.Texture) {
  const image = front.image as HTMLImageElement;
  const scale = 2.8 / Math.max(image.naturalWidth, image.naturalHeight);
  const booklet = artifact.recipe === 'shanghai-finalist';
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  const geometry = booklet ? createBookletGeometry(width, height) : new THREE.BoxGeometry(width, height, 0.025);
  // BoxGeometry lays out the four thin edges first, followed by the front and back.
  if (!booklet) {
    geometry.clearGroups();
    geometry.addGroup(0, 24, 0);
    geometry.addGroup(24, 6, 1);
    geometry.addGroup(30, 6, 2);
  }

  const isIsrp = artifact.recipe === 'ucsd-isrp';
  const side = new THREE.MeshStandardMaterial({ color: booklet ? 0x773c46 : isIsrp ? 0xdccead : 0x111111, roughness: 0.9 });
  const intensity = artifact.emissiveIntensity ?? 0.12;
  const frontMaterials = {
    'book-award': createBookAwardFrontMaterial,
    'jogging-president': createJoggingFrontMaterial,
    'micro-movie-gold': createMicroMovieFrontMaterial,
    'fulbright-emi': createFulbrightFrontMaterial,
    'ucsd-isrp': createIsrpFrontMaterial,
    'shanghai-finalist': createShanghaiPrint,
  };
  const backMaterial = back
    ? (booklet ? createShanghaiPrint(back) : artifact.recipe === 'micro-movie-gold' ? createMicroMovieBackMaterial(back) : createTexturedFoilBackMaterial(back))
    : createPaperBackMaterial(isIsrp ? 0xf4eee1 : undefined);
  const mesh = new THREE.Mesh(geometry, [side, frontMaterials[artifact.recipe](front, intensity), backMaterial]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(artifact.scale ?? 1);
  return mesh;
}
