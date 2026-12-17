export type WorldCategory = 'nature' | 'space' | 'fantasy';

export type ViewMode = 'portal' | 'blend' | 'full';

export type SoundProfile =
  | 'nature-desert'
  | 'nature-ocean'
  | 'nature-arctic'
  | 'nature-summit'
  | 'nature-forest'
  | 'nature-spring'
  | 'space-blackhole'
  | 'space-mars'
  | 'space-saturn'
  | 'space-magma'
  | 'space-europa'
  | 'space-nebula'
  | 'space-binary'
  | 'space-diamond'
  | 'fantasy-cave'
  | 'fantasy-cyberpunk'
  | 'fantasy-fractal'
  | 'fantasy-isles'
  | 'fantasy-mirror';

export type WorldId =
  // Nature (6)
  | 'golden-dune-desert'
  | 'moonlit-ocean'
  | 'arctic-aurora-peaks'
  | 'cloud-sea-summit'
  | 'misty-dawn-forest'
  | 'turquoise-geothermal-spring'
  // Space (8)
  | 'black-hole-horizon'
  | 'mars-dust-canyon'
  | 'saturn-ring-horizon'
  | 'volcanic-magma-world'
  | 'sub-ice-alien-ocean'
  | 'deep-space-nebula'
  | 'binary-sun-alien-dunes'
  | 'diamond-rain-giant'
  // Fantasy (5)
  | 'bioluminescent-crystal-cave'
  | 'cyberpunk-neon-rain'
  | 'infinite-fractal-void'
  | 'floating-mist-isles'
  | 'endless-mirror-horizon';

export interface WorldDefinition {
  id: WorldId;
  name: string;
  category: WorldCategory;
  isFlagship: boolean;
  seed: number;
  defaultCamPos: [number, number, number];
  defaultYawPitch: [number, number];
  walkSpeed: number;
  soundProfile: SoundProfile;
}

export interface CategoryMeta {
  id: WorldCategory;
  label: string;
  count: number;
  glowColor: string;
  borderColor: string;
}

export const CATEGORY_META: CategoryMeta[] = [
  { id: 'nature', label: 'طبيعة', count: 6, glowColor: '#8FB19D', borderColor: '#4D7760' },
  { id: 'space', label: 'فضاء', count: 8, glowColor: '#9AA4C4', borderColor: '#536291' },
  { id: 'fantasy', label: 'خيال', count: 5, glowColor: '#B3A2C7', borderColor: '#6E5A8A' },
];

export const CATEGORY_COLOR_MAP: Record<WorldCategory, string> = {
  nature: '#8FB19D',
  space: '#9AA4C4',
  fantasy: '#B3A2C7',
};

export const CATEGORY_BORDER_MAP: Record<WorldCategory, string> = {
  nature: '#4D7760',
  space: '#536291',
  fantasy: '#6E5A8A',
};

export const WORLDS: WorldDefinition[] = [
  // Nature (6 — all 6 complete)
  {
    id: 'golden-dune-desert',
    name: 'صحراء الغروب الذهبي',
    category: 'nature',
    isFlagship: true,
    seed: 1.13,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.35, -0.04],
    walkSpeed: 4.2,
    soundProfile: 'nature-desert',
  },
  {
    id: 'moonlit-ocean',
    name: 'المحيط تحت القمر',
    category: 'nature',
    isFlagship: true,
    seed: 2.41,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.06, -0.02],
    walkSpeed: 3.6,
    soundProfile: 'nature-ocean',
  },
  {
    id: 'arctic-aurora-peaks',
    name: 'جبال الشفق القطبي',
    category: 'nature',
    isFlagship: true,
    seed: 3.72,
    defaultCamPos: [0, 0, -2.5],
    defaultYawPitch: [0.0, 0.08],
    walkSpeed: 3.8,
    soundProfile: 'nature-arctic',
  },
  {
    id: 'cloud-sea-summit',
    name: 'بحر الغيوم وقت الشروق',
    category: 'nature',
    isFlagship: true,
    seed: 4.19,
    defaultCamPos: [0, 0, -1.5],
    defaultYawPitch: [0.22, -0.06],
    walkSpeed: 3.0,
    soundProfile: 'nature-summit',
  },
  {
    id: 'misty-dawn-forest',
    name: 'غابة الضباب الفجري',
    category: 'nature',
    isFlagship: true,
    seed: 5.55,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.30, 0.03],
    walkSpeed: 3.2,
    soundProfile: 'nature-forest',
  },
  {
    id: 'turquoise-geothermal-spring',
    name: 'الواحة الفيروزية',
    category: 'nature',
    isFlagship: true,
    seed: 6.83,
    defaultCamPos: [0, 0, 0.2],
    defaultYawPitch: [0.0, -0.18],
    walkSpeed: 2.8,
    soundProfile: 'nature-spring',
  },

  // Space (8 — all 8 complete)
  {
    id: 'black-hole-horizon',
    name: 'أفق الثقب الأسود',
    category: 'space',
    isFlagship: true,
    seed: 11.27,
    defaultCamPos: [0, 1.15, -9.2],
    defaultYawPitch: [0, -0.08],
    walkSpeed: 4.6,
    soundProfile: 'space-blackhole',
  },
  {
    id: 'mars-dust-canyon',
    name: 'وديان المريخ المغبرة',
    category: 'space',
    isFlagship: true,
    seed: 12.64,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.12, -0.04],
    walkSpeed: 4.0,
    soundProfile: 'space-mars',
  },
  {
    id: 'saturn-ring-horizon',
    name: 'جليد حلقات زحل',
    category: 'space',
    isFlagship: true,
    seed: 13.91,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.05, 0.14],
    walkSpeed: 3.8,
    soundProfile: 'space-saturn',
  },
  {
    id: 'volcanic-magma-world',
    name: 'أرض الحمم والرماد',
    category: 'space',
    isFlagship: true,
    seed: 14.35,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.18, -0.10],
    walkSpeed: 3.8,
    soundProfile: 'space-magma',
  },
  {
    id: 'sub-ice-alien-ocean',
    name: 'أعماق قمر أوروبا',
    category: 'space',
    isFlagship: true,
    seed: 15.78,
    defaultCamPos: [0, -2.6, 0],
    defaultYawPitch: [0.0, 0.16],
    walkSpeed: 3.2,
    soundProfile: 'space-europa',
  },
  {
    id: 'deep-space-nebula',
    name: 'قلب السديم الكوني',
    category: 'space',
    isFlagship: true,
    seed: 16.44,
    defaultCamPos: [0, 0, -4.0],
    defaultYawPitch: [0.10, 0.04],
    walkSpeed: 4.2,
    soundProfile: 'space-nebula',
  },
  {
    id: 'binary-sun-alien-dunes',
    name: 'صحراء الشمسين',
    category: 'space',
    isFlagship: true,
    seed: 17.89,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0.0, 0.02],
    walkSpeed: 4.0,
    soundProfile: 'space-binary',
  },
  {
    id: 'diamond-rain-giant',
    name: 'عاصفة المطر الماسي',
    category: 'space',
    isFlagship: true,
    seed: 18.52,
    defaultCamPos: [0, 3.8, 0],
    defaultYawPitch: [0.08, -0.05],
    walkSpeed: 3.6,
    soundProfile: 'space-diamond',
  },

  // Fantasy (all 5 complete)
  {
    id: 'bioluminescent-crystal-cave',
    name: 'كهف البلورات المضيئة',
    category: 'fantasy',
    isFlagship: true,
    seed: 21.37,
    defaultCamPos: [0, 0, 0],
    defaultYawPitch: [0, -0.02],
    walkSpeed: 3.0,
    soundProfile: 'fantasy-cave',
  },
  {
    id: 'cyberpunk-neon-rain',
    name: 'مدينة النيون الممطرة',
    category: 'fantasy',
    isFlagship: true,
    seed: 22.74,
    defaultCamPos: [0, 1.7, 0],
    defaultYawPitch: [0, 0.04],
    walkSpeed: 3.4,
    soundProfile: 'fantasy-cyberpunk',
  },
  {
    id: 'infinite-fractal-void',
    name: 'المعبد الفركتالي اللانهائي',
    category: 'fantasy',
    isFlagship: true,
    seed: 23.18,
    defaultCamPos: [0, 0, -3.5],
    defaultYawPitch: [0, 0.0],
    walkSpeed: 3.6,
    soundProfile: 'fantasy-fractal',
  },
  {
    id: 'floating-mist-isles',
    name: 'جزر السحاب الطافية',
    category: 'fantasy',
    isFlagship: true,
    seed: 24.62,
    defaultCamPos: [0, 1.8, 0],
    defaultYawPitch: [0, 0.02],
    walkSpeed: 3.6,
    soundProfile: 'fantasy-isles',
  },
  {
    id: 'endless-mirror-horizon',
    name: 'أفق المرايا اللامتناهي',
    category: 'fantasy',
    isFlagship: true,
    seed: 25.95,
    defaultCamPos: [0, 1.6, 0],
    defaultYawPitch: [0, -0.02],
    walkSpeed: 3.5,
    soundProfile: 'fantasy-mirror',
  },
];

export const WORLD_BY_ID: Record<WorldId, WorldDefinition> = WORLDS.reduce(
  (acc, world) => {
    acc[world.id] = world;
    return acc;
  },
  {} as Record<WorldId, WorldDefinition>
);

export function getWorldsByCategory(category: WorldCategory): WorldDefinition[] {
  return WORLDS.filter((w) => w.category === category);
}
