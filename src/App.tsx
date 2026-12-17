import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { StartScreen } from './components/StartScreen';
import { TopBar } from './components/TopBar';
import { VirtualJoystick } from './components/VirtualJoystick';
import { WorldTray } from './components/WorldTray';
import { useAmbientAudio } from './hooks/useAmbientAudio';
import { useCamera } from './hooks/useCamera';
import { useSpatialControls } from './hooks/useSpatialControls';
import { useWebGLRenderer } from './hooks/useWebGLRenderer';
import { getWorldShaderEntry } from './shaders/registry';
import {
  getWorldsByCategory,
  ViewMode,
  WORLD_BY_ID,
  WorldCategory,
  WorldId,
} from './types/worlds';

interface ToastNotice {
  id: number;
  message: string;
}

export default function App() {
  const [hasEntered, setHasEntered] = useState(false);
  const [activeWorldId, setActiveWorldId] = useState<WorldId>('golden-dune-desert');
  const [activeCategory, setActiveCategory] = useState<WorldCategory>('nature');
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  const [isTrayExpanded, setIsTrayExpanded] = useState(true);
  const [isFlashing, setIsFlashing] = useState(false);
  const [showControlHint, setShowControlHint] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const hintShownOnceRef = useRef(false);
  const tapDownRef = useRef<{ id: number; x: number; y: number; time: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const activeWorld = WORLD_BY_ID[activeWorldId];
  const activeShaderEntry = getWorldShaderEntry(activeWorldId);

  const showToast = useCallback((message: string, durationMs = 4600) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    if (!hasEntered || hintShownOnceRef.current) return;
    hintShownOnceRef.current = true;
    setShowControlHint(true);
    const timer = window.setTimeout(() => {
      setShowControlHint(false);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [hasEntered]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const camera = useCamera();
  const audio = useAmbientAudio(activeShaderEntry.soundProfile);

  const spatial = useSpatialControls(
    activeShaderEntry.defaultCamPos,
    activeShaderEntry.defaultYawPitch,
    activeShaderEntry.walkSpeed
  );

  const renderer = useWebGLRenderer({
    worldId: activeWorldId,
    viewMode,
    stepSpatial: spatial.step,
    enabled: hasEntered,
  });

  const handleOpenCamera = useCallback(async () => {
    void audio.unlock();
    void spatial.requestGyroPermission();

    const result = await camera.startCamera();
    if (result.ok) {
      setViewMode('portal');
      setHasEntered(true);
    } else {
      setViewMode('full');
      setHasEntered(true);
      showToast(
        result.message ?? 'تعذّر الوصول للكاميرا — تم التبديل لوضع العالم الكامل',
        5500
      );
    }
  }, [audio, camera, showToast, spatial]);

  const handleExploreWithoutCamera = useCallback(() => {
    void audio.unlock();
    void spatial.requestGyroPermission();
    setViewMode('full');
    setHasEntered(true);
  }, [audio, spatial]);

  const handleSelectWorld = useCallback(
    (nextId: WorldId) => {
      if (nextId === activeWorldId) return;
      const entry = getWorldShaderEntry(nextId);
      setActiveWorldId(nextId);
      setActiveCategory(entry.world.category);
      spatial.resetView(entry.defaultCamPos, entry.defaultYawPitch, true);
    },
    [activeWorldId, spatial]
  );

  const handleSelectCategory = useCallback(
    (category: WorldCategory) => {
      setActiveCategory(category);
      if (activeWorld.category !== category) {
        const categoryWorlds = getWorldsByCategory(category);
        if (categoryWorlds.length > 0) {
          handleSelectWorld(categoryWorlds[0].id);
        }
      }
    },
    [activeWorld.category, handleSelectWorld]
  );

  const handleResetView = useCallback(() => {
    spatial.resetView(
      activeShaderEntry.defaultCamPos,
      activeShaderEntry.defaultYawPitch,
      false
    );
  }, [activeShaderEntry, spatial]);

  const handleChangeViewMode = useCallback(
    async (mode: ViewMode) => {
      setViewMode(mode);
      if (mode !== 'full' && !camera.isActive && camera.status === 'idle') {
        const res = await camera.startCamera();
        if (!res.ok) {
          showToast(
            'تعذّر الوصول للكاميرا — يمكنك المتابعة في الوضع الكامل أو الشفاف',
            4200
          );
        }
      }
    },
    [camera, showToast]
  );

  const handleCaptureSnapshot = useCallback(async () => {
    setIsFlashing(true);
    window.setTimeout(() => setIsFlashing(false), 380);

    const result = await renderer.captureSnapshot(
      camera.videoRef.current,
      camera.isActive,
      spatial.poseRef.current
    );

    if (result === 'shared' || result === 'downloaded') {
      showToast('تم حفظ الصورة', 2600);
    } else if (result === 'failed') {
      showToast('تعذّر حفظ الصورة في هذا المتصفح', 3200);
    }
  }, [camera.isActive, camera.videoRef, renderer, showToast, spatial.poseRef]);

  const handleViewportPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      spatial.lookHandlers.onPointerDown(e);
      if (e.target === renderer.canvasRef.current || e.target === e.currentTarget) {
        tapDownRef.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
        };
      }
    },
    [renderer.canvasRef, spatial.lookHandlers]
  );

  const handleViewportPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      spatial.lookHandlers.onPointerUp(e);
      const down = tapDownRef.current;
      if (!down || down.id !== e.pointerId) return;
      tapDownRef.current = null;

      const now = performance.now();
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved >= 12 || now - down.time >= 260) {
        lastTapRef.current = null;
        return;
      }

      const prev = lastTapRef.current;
      if (prev && now - prev.time < 320 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 32) {
        lastTapRef.current = null;
        handleResetView();
      } else {
        lastTapRef.current = { x: e.clientX, y: e.clientY, time: now };
      }
    },
    [handleResetView, spatial.lookHandlers]
  );

  const handleViewportPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      spatial.lookHandlers.onPointerCancel(e);
      if (tapDownRef.current?.id === e.pointerId) {
        tapDownRef.current = null;
      }
    },
    [spatial.lookHandlers]
  );

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        hasEntered ? 'bg-[#0B0E12]' : 'start-canvas-bg'
      }`}
    >
      {!hasEntered ? (
        <StartScreen
          isRequestingCamera={camera.status === 'requesting'}
          onOpenCamera={handleOpenCamera}
          onExploreWithoutCamera={handleExploreWithoutCamera}
        />
      ) : (
        <div
          dir="ltr"
          className="relative h-full w-full overflow-hidden bg-[#0B0E12] touch-none"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={spatial.lookHandlers.onPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerCancel}
        >
          {/* Layer 1: Live rear camera video feed underneath transparent WebGL canvas */}
          <video
            ref={camera.bindVideoRef}
            muted
            playsInline
            autoPlay
            aria-hidden="true"
            className={`pointer-events-none fixed inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              camera.isActive && viewMode !== 'full' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Layer 2: Single native WebGL fullscreen canvas (explicit LTR spatial wrapper) */}
          <canvas
            ref={renderer.canvasRef}
            aria-label={activeWorld.name}
            className="fixed inset-0 h-full w-full block cursor-grab active:cursor-grabbing"
          />

          {/* Graceful fallback notice if WebGL is unsupported */}
          {renderer.webglUnsupported && (
            <div dir="rtl" className="fixed inset-0 z-10 flex items-center justify-center p-6 start-canvas-bg">
              <div className="max-w-sm rounded-3xl mirage-glass p-6 text-center">
                <p className="text-base font-semibold text-[#1E2429]">
                  WebGL غير مدعوم على هذا الجهاز
                </p>
                <p className="mt-2 text-sm text-[#4A5259]">
                  يرجى تفعيل تسريع الرسوميات أو تجربة متصفح حديث.
                </p>
              </div>
            </div>
          )}

          {/* Subtle shutter flash */}
          {isFlashing && (
            <div
              aria-hidden="true"
              className="animate-shutter-flash pointer-events-none fixed inset-0 z-30 bg-[#FAF8F5]"
            />
          )}

          {/* Layer 3: Compact floating Top Bar (RTL UI) */}
          <div dir="rtl">
            <TopBar
              activeCategory={activeCategory}
              viewMode={viewMode}
              onChangeViewMode={handleChangeViewMode}
              isMuted={audio.isMuted}
              onToggleMute={audio.toggleMute}
              onResetView={handleResetView}
            />
          </div>

          {/* Soft dismissible Arabic toast notice */}
          {toast && (
            <div
              dir="rtl"
              role="status"
              aria-live="polite"
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed left-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.35rem)] z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full mirage-glass px-4 py-2 text-xs sm:text-[13px] font-medium text-[#1E2429]"
            >
              <span className="truncate">{toast.message}</span>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="إغلاق التنبيه"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#4A5259] hover:bg-[#1E2429]/10 hover:text-[#1E2429] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.1} />
              </button>
            </div>
          )}

          {/* Calm auto-fading control hint shown once */}
          <div
            dir="rtl"
            aria-hidden={!showControlHint}
            className={`pointer-events-none fixed left-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.4rem)] z-20 -translate-x-1/2 rounded-full mirage-glass px-3.5 py-1.5 text-[11px] sm:text-xs font-medium text-[#4A5259] whitespace-nowrap transition-opacity duration-700 ${
              showControlHint && !toast ? 'opacity-100' : 'opacity-0'
            }`}
          >
            اسحب للالتفات • العصا للمشي
          </div>

          {/* Layer 4: Floating bottom-left Virtual Joystick (explicit LTR) & bottom-right Shutter Button */}
          <div
            dir="ltr"
            className={`pointer-events-none fixed inset-x-0 z-20 flex items-end justify-between pl-safe pr-safe transition-all duration-300 ease-out ${
              isTrayExpanded
                ? 'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+10.6rem)]'
                : 'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.5rem)]'
            }`}
          >
            <div className="pointer-events-auto">
              <VirtualJoystick onMove={spatial.setJoystickVector} />
            </div>

            <div
              className="pointer-events-auto"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                aria-label="التقاط صورة"
                title="التقاط صورة"
                className="group flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#7FA6B8] bg-[#FAF8F5]/86 p-1.5 shadow-[0_6px_24px_rgba(11,14,18,0.26)] backdrop-blur-md transition-all duration-150 hover:bg-[#FAF8F5] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] cursor-pointer"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-[#FAF8F5] border border-[#1E2429]/18 transition-transform duration-150 group-active:scale-90">
                  <Camera className="h-5 w-5 text-[#1E2429]" strokeWidth={1.9} />
                </span>
              </button>
            </div>
          </div>

          {/* Layer 5: Collapsible Bottom Glass World Tray (RTL UI) */}
          <div dir="rtl">
            <WorldTray
              activeCategory={activeCategory}
              activeWorld={activeWorld}
              isExpanded={isTrayExpanded}
              onToggleExpanded={() => setIsTrayExpanded((prev) => !prev)}
              onSelectCategory={handleSelectCategory}
              onSelectWorld={handleSelectWorld}
            />
          </div>
        </div>
      )}
    </div>
  );
}
