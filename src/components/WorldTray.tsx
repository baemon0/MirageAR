import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  CATEGORY_BORDER_MAP,
  CATEGORY_COLOR_MAP,
  CATEGORY_META,
  getWorldsByCategory,
  WorldCategory,
  WorldDefinition,
  WorldId,
} from '../types/worlds';

interface WorldTrayProps {
  activeCategory: WorldCategory;
  activeWorld: WorldDefinition;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onSelectCategory: (category: WorldCategory) => void;
  onSelectWorld: (worldId: WorldId) => void;
}

export const WorldTray: React.FC<WorldTrayProps> = ({
  activeCategory,
  activeWorld,
  isExpanded,
  onToggleExpanded,
  onSelectCategory,
  onSelectWorld,
}) => {
  const categoryWorlds = getWorldsByCategory(activeCategory);
  const activeCatColor = CATEGORY_COLOR_MAP[activeCategory];
  const activeCatBorder = CATEGORY_BORDER_MAP[activeCategory];

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center pb-safe pl-safe pr-safe"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Compact chevron toggle pill */}
      <div className="pointer-events-auto mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'إخفاء القائمة' : 'إظهار العوالم'}
          title={isExpanded ? 'إخفاء القائمة' : 'إظهار العوالم'}
          className="flex h-8 items-center gap-1.5 rounded-full mirage-glass px-3.5 py-1 text-xs font-medium text-[#4A5259] transition-all duration-200 hover:bg-[#FAF8F5] hover:text-[#1E2429] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FA6B8] cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#4A5259]" strokeWidth={2.1} />
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#4A5259]" strokeWidth={2.1} />
              <span className="max-w-[180px] truncate font-semibold text-[#1E2429]">
                {activeWorld.name}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Collapsible bottom frosted glass tray */}
      <div
        className={`pointer-events-auto w-full max-w-2xl origin-bottom transition-all duration-300 ease-out ${
          isExpanded
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-[115%] opacity-0 max-h-0 overflow-hidden'
        }`}
      >
        <section
          aria-label="اختيار العالم"
          className="rounded-[28px] mirage-glass px-3.5 pt-3 pb-3.5 sm:px-4"
        >
          {/* 3 Category Tabs with crisp pastel tint & matching border on selected tab */}
          <div
            role="tablist"
            aria-label="فئات العوالم"
            className="flex items-center justify-center gap-1.5 sm:gap-2"
          >
            {CATEGORY_META.map((cat) => {
              const selected = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`relative flex min-h-[38px] items-center justify-center rounded-full px-3.5 sm:px-4 py-1.5 text-xs sm:text-[13px] leading-snug whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7FA6B8] cursor-pointer ${
                    selected
                      ? 'font-semibold text-[#1E2429]'
                      : 'font-medium text-[#4A5259] hover:text-[#1E2429] hover:bg-[#FAF8F5]/70'
                  }`}
                  style={
                    selected
                      ? {
                          backgroundColor: `${cat.glowColor}4D`,
                          border: `1px solid ${cat.borderColor}`,
                          boxShadow: `0 2px 12px ${cat.glowColor}38`,
                        }
                      : {
                          border: '1px solid transparent',
                        }
                  }
                >
                  <span>
                    {cat.label} ({cat.count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Horizontal scrollable RTL row of world pill chips */}
          <div
            role="listbox"
            aria-label={`عوالم ${CATEGORY_META.find((c) => c.id === activeCategory)?.label ?? ''}`}
            className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1 pt-0.5"
          >
            {categoryWorlds.map((world) => {
              const isSelected = activeWorld.id === world.id;
              return (
                <button
                  key={world.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => onSelectWorld(world.id)}
                  className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] leading-snug whitespace-nowrap transition-all duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7FA6B8] cursor-pointer ${
                    isSelected
                      ? 'bg-[#FAF8F5] font-semibold text-[#1E2429] shadow-[0_3px_12px_rgba(11,14,18,0.12)]'
                      : 'bg-[#FAF8F5]/65 font-medium text-[#4A5259] border border-[#2F3438]/14 hover:bg-[#FAF8F5]/92 hover:text-[#1E2429]'
                  }`}
                  style={
                    isSelected
                      ? {
                          border: `1.5px solid ${activeCatBorder}`,
                        }
                      : undefined
                  }
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: activeCatBorder,
                        boxShadow: `0 0 0 2px ${activeCatColor}55`,
                      }}
                    />
                  )}
                  <span>{world.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
