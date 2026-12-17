import React from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { CATEGORY_BORDER_MAP, CATEGORY_COLOR_MAP, ViewMode, WorldCategory } from '../types/worlds';

interface TopBarProps {
  activeCategory: WorldCategory;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetView: () => void;
}

const VIEW_MODES: Array<{ id: ViewMode; label: string }> = [
  { id: 'portal', label: 'بوابة' },
  { id: 'blend', label: 'دمج' },
  { id: 'full', label: 'كامل' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeCategory,
  viewMode,
  onChangeViewMode,
  isMuted,
  onToggleMute,
  onResetView,
}) => {
  const categoryDotColor = CATEGORY_COLOR_MAP[activeCategory];
  const categoryBorderColor = CATEGORY_BORDER_MAP[activeCategory];

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 pt-safe pl-safe pr-safe"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Brand pill: keep MirageAR in English LTR with pastel category dot */}
      <div
        dir="ltr"
        className="pointer-events-auto flex h-11 items-center gap-2 rounded-full mirage-glass px-3.5 sm:px-4 shrink-0"
      >
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full shrink-0 transition-colors duration-300"
          style={{
            backgroundColor: categoryDotColor,
            boxShadow: `0 0 0 1px ${categoryBorderColor}66`,
          }}
        />
        <span className="text-[13px] sm:text-sm font-semibold tracking-[-0.015em] text-[#1E2429] whitespace-nowrap">
          MirageAR
        </span>
      </div>

      {/* View Mode segmented pill + Sound & Reset buttons */}
      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
        <div
          role="group"
          aria-label="وضع العرض"
          className="flex h-11 items-center rounded-full mirage-glass p-1 shrink-0"
        >
          {VIEW_MODES.map((mode) => {
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeViewMode(mode.id)}
                className={`h-9 rounded-full px-3 sm:px-3.5 text-xs sm:text-[13px] leading-none whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7FA6B8] cursor-pointer ${
                  active
                    ? 'bg-[#7FA6B8]/28 font-semibold text-[#1E2429] shadow-[inset_0_0_0_1px_rgba(74,116,136,0.45)]'
                    : 'font-medium text-[#4A5259] hover:text-[#1E2429]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
          title={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
          className="flex h-11 w-11 items-center justify-center rounded-full mirage-glass text-[#1E2429] transition-all duration-200 hover:bg-[#FAF8F5] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] shrink-0 cursor-pointer"
        >
          {isMuted ? (
            <VolumeX className="h-[18px] w-[18px] text-[#4A5259]" strokeWidth={1.9} />
          ) : (
            <Volume2 className="h-[18px] w-[18px] text-[#1E2429]" strokeWidth={1.9} />
          )}
        </button>

        <button
          type="button"
          onClick={onResetView}
          aria-label="إعادة ضبط الاتجاه"
          title="إعادة ضبط الاتجاه"
          className="flex h-11 w-11 items-center justify-center rounded-full mirage-glass text-[#1E2429] transition-all duration-200 hover:bg-[#FAF8F5] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-[17px] w-[17px] text-[#1E2429]" strokeWidth={1.9} />
        </button>
      </div>
    </header>
  );
};
