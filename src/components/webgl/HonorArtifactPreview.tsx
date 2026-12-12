import React, { useEffect, useRef, useState } from 'react';
import { detectGpuTier } from './gpu-tier';
import type { createHonorScene } from './honor-artifact-scene';
import type { HonorArtifactConfig } from '@/content/achievements';
import { ZoomIn } from 'lucide-react';
import { ThreeRectangleLoader } from '@/components/ui/ThreeRectangleLoader';

type HonorScene = ReturnType<typeof createHonorScene>;

export const HonorArtifactPreview: React.FC<{ artifact: HonorArtifactConfig }> = ({ artifact }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const [scene, setScene] = useState<HonorScene | null>(null);
  const [contextAvailable, setContextAvailable] = useState(true);
  const [result, setResult] = useState<{ scene: HonorScene; artifact: HonorArtifactConfig; loaded: boolean } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (detectGpuTier().tier === 'fallback') {
      setContextAvailable(false);
      return;
    }

    let cancelled = false;
    let viewer: HonorScene | undefined;
    setContextAvailable(true);
    void import('./honor-artifact-scene').then(({ createHonorScene }) => {
      if (cancelled) return;
      viewer = createHonorScene(mount, setContextAvailable);
      setScene(viewer);
    }).catch(() => {
      if (!cancelled) setContextAvailable(false);
    });
    return () => {
      cancelled = true;
      viewer?.dispose();
      setScene(null);
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    let cancelled = false;
    void scene.show(artifact, posterRef.current, () => {
      if (!cancelled) setResult({ scene, artifact, loaded: true });
    }).catch(() => {
      if (!cancelled) setResult({ scene, artifact, loaded: false });
    });
    return () => { cancelled = true; };
  }, [artifact, scene]);

  const current = result?.scene === scene && result?.artifact === artifact;
  const ready = contextAvailable && current && result?.loaded;
  const loading = contextAvailable && !current;
  const booklet = artifact.recipe === 'shanghai-finalist';
  const cover = booklet && loading ? artifact.backTextureUrl : undefined;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[#070707] shadow-[0_32px_120px_rgba(0,0,0,0.38)] md:rounded-[2rem]">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#0b0c0f_0%,#060606_100%)]" />
      <div className="pointer-events-none absolute left-1/2 top-[42%] h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.12] blur-[110px]" style={{ backgroundColor: artifact.accentColor }} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_32%,rgba(255,255,255,0.08),transparent_36%)] opacity-60" />

      {!ready && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6 md:p-10">
          {/* Each cached texture keeps its own immutable image, even during a fast swipe. */}
          {cover ? (
            <div className="honor-cover">
              <img key={cover} ref={posterRef} crossOrigin="anonymous" decoding="async" src={cover} alt="上海 We愛短片大賽入圍證書封面" />
            </div>
          ) : (
            <img key={artifact.front.src} ref={posterRef} crossOrigin="anonymous" decoding="async" src={artifact.front.src} alt={artifact.staticImageAlt} className="h-full w-full object-contain" />
          )}
          {loading && <div className="pointer-events-none absolute bottom-4 left-4 scale-50 origin-bottom-left"><ThreeRectangleLoader ariaLabel="載入 3D 展示" /></div>}
        </div>
      )}

      <div
        ref={mountRef}
        role="img"
        aria-label={ready ? `${artifact.staticImageAlt}，拖曳或按左右方向鍵旋轉` : undefined}
        aria-hidden={!ready}
        tabIndex={ready ? 0 : -1}
        className={`relative z-0 h-full w-full select-none cursor-grab active:cursor-grabbing [touch-action:pan-y_pinch-zoom] focus-visible:outline-offset-[-4px] ${ready ? 'opacity-100' : 'opacity-0'}`}
      />

      <a
        href={artifact.documentUrl ?? artifact.front.src}
        target="_blank"
        rel="noopener"
        aria-label={`放大檢視${artifact.staticImageAlt.replace(' 3D 預覽', '')}${artifact.documentUrl ? ' PDF' : '原圖'}（另開視窗）`}
        title={artifact.documentUrl ? '開啟完整證書 PDF' : '放大檢視原圖'}
        className="absolute bottom-3 right-3 z-30 grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-black/55 text-white/80 hover:text-white focus-visible:outline-white sm:bottom-4 sm:right-4 md:bottom-5 md:right-5"
      >
        <ZoomIn size={18} aria-hidden="true" />
      </a>

      {booklet && !ready && !loading && (
        <a href={artifact.backTextureUrl} target="_blank" rel="noopener" className="absolute top-3 left-3 z-20 flex min-h-11 items-center rounded-full bg-black/75 px-4 text-xs text-white">封面 · Covers ↗</a>
      )}

      {ready && (
        <div aria-hidden="true" className="honor-drag-hint pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center sm:inset-x-4 sm:bottom-4 md:inset-x-5 md:bottom-5">
          <div className="inline-flex max-w-full flex-col items-center gap-0.5 rounded-full border border-white/[0.08] bg-black/44 px-3 py-2 text-center shadow-[0_12px_40px_rgba(0,0,0,0.28)] backdrop-blur-md min-[420px]:flex-row min-[420px]:gap-2 min-[420px]:px-4 md:px-5">
            <span className="text-[11px] font-medium tracking-[0.08em] text-white/84 md:text-[11.5px]">拖曳以欣賞</span>
            <span className="hidden text-white/28 min-[420px]:inline">/</span>
            <span className="text-[9px] uppercase tracking-[0.24em] text-white/58 md:text-[9.5px]">Drag to explore</span>
          </div>
        </div>
      )}
    </div>
  );
};
