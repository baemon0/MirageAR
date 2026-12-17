import React from 'react';
import { Camera, Compass } from 'lucide-react';

interface StartScreenProps {
  isRequestingCamera: boolean;
  onOpenCamera: () => void;
  onExploreWithoutCamera: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  isRequestingCamera,
  onOpenCamera,
  onExploreWithoutCamera,
}) => {
  return (
    <main className="fixed inset-0 z-30 flex flex-col items-center justify-center start-canvas-bg px-6 pt-safe pb-safe overflow-hidden">
      {/* Gentle animated pearl-blue aura in CSS */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <div
          className="animate-aura-primary h-[420px] w-[420px] sm:h-[540px] sm:w-[540px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(127, 166, 184, 0.28) 0%, rgba(168, 200, 216, 0.16) 44%, rgba(250, 248, 245, 0) 74%)',
          }}
        />
        <div
          className="animate-aura-secondary absolute h-[320px] w-[320px] sm:h-[440px] sm:w-[440px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(179, 162, 199, 0.18) 0%, rgba(143, 177, 157, 0.14) 50%, rgba(250, 248, 245, 0) 76%)',
          }}
        />
      </div>

      {/* Centered serene brand & entry controls */}
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        <div
          aria-hidden="true"
          className="mb-7 flex h-16 w-16 items-center justify-center rounded-full mirage-glass"
        >
          <div
            className="h-9 w-9 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 35% 35%, #FAF8F5 0%, #B8D2DE 45%, #7FA6B8 100%)',
              boxShadow: 'inset 0 1px 4px rgba(255,255,255,0.75)',
            }}
          />
        </div>

        <h1
          dir="ltr"
          className="text-4xl sm:text-[42px] font-semibold tracking-[-0.025em] text-[#1E2429] leading-tight"
        >
          MirageAR
        </h1>

        <p className="mt-3 text-[15px] sm:text-base font-normal text-[#4A5259] leading-relaxed">
          عوالم تُرسم بالضوء عبر عدستك
        </p>

        <div className="mt-10 flex w-full flex-col gap-3.5">
          <button
            type="button"
            disabled={isRequestingCamera}
            onClick={onOpenCamera}
            className="group relative flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full border border-[#7FA6B8]/60 bg-[#7FA6B8]/28 px-6 py-3.5 text-[15px] font-semibold text-[#1E2429] shadow-[0_8px_24px_rgba(127,166,184,0.22)] backdrop-blur-md transition-all duration-200 hover:bg-[#7FA6B8]/38 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] disabled:opacity-65 cursor-pointer"
          >
            <Camera className="h-[18px] w-[18px] text-[#1E2429] shrink-0" strokeWidth={1.9} />
            <span className="whitespace-nowrap leading-snug">
              {isRequestingCamera ? 'جاري فتح الكاميرا...' : 'افتح الكاميرا'}
            </span>
          </button>

          <button
            type="button"
            disabled={isRequestingCamera}
            onClick={onExploreWithoutCamera}
            className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-full mirage-glass px-6 py-3 text-[15px] font-medium text-[#1E2429] transition-all duration-200 hover:bg-[#FAF8F5] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] disabled:opacity-60 cursor-pointer"
          >
            <Compass className="h-[18px] w-[18px] text-[#4A5259] shrink-0" strokeWidth={1.9} />
            <span className="whitespace-nowrap leading-snug">استكشف بدون كاميرا</span>
          </button>
        </div>
      </div>
    </main>
  );
};
