// Generated image assets stored locally under /src/assets/images/
export const BUILTIN_ARTWORK = {
  heroParlor: '/src/assets/images/hero_mystery_parlor_1797860676424.jpg',
  republicanMansion: '/src/assets/images/script_republican_mansion_1797860677578.jpg',
  orientExpress: '/src/assets/images/script_orient_express_1797860677575.jpg',
  mountainVilla: '/src/assets/images/script_mountain_villa_1797860678900.jpg',
  apothecaryStudy: '/src/assets/images/scene_apothecary_study_1797860678986.jpg',
  manorCellar: '/src/assets/images/scene_manor_cellar_1797860679069.jpg',
} as const;

export const ARTWORK_GALLERY = [
  {
    id: 'mansion',
    label: '民国公馆夜雨',
    url: BUILTIN_ARTWORK.republicanMansion,
  },
  {
    id: 'study',
    label: '药剂书房',
    url: BUILTIN_ARTWORK.apothecaryStudy,
  },
  {
    id: 'train',
    label: '雪国餐车',
    url: BUILTIN_ARTWORK.orientExpress,
  },
  {
    id: 'cellar',
    label: '古堡酒窖',
    url: BUILTIN_ARTWORK.manorCellar,
  },
  {
    id: 'villa',
    label: '绝崖山庄',
    url: BUILTIN_ARTWORK.mountainVilla,
  },
  {
    id: 'parlor',
    label: '侦探书斋',
    url: BUILTIN_ARTWORK.heroParlor,
  },
];

export const PHASE_LABELS = {
  lobby: '候场集结',
  reading: '阅读剧本',
  searching: '现场搜证',
  discussion: '自由讨论',
  voting: '指认投票',
  review: '真相复盘',
} as const;

export const PLAYER_COLORS = [
  '#C8A25A',
  '#7A9BB8',
  '#B87474',
  '#7CA88A',
  '#9E82B5',
  '#B89572',
  '#6E9EA8',
  '#A88C68',
];
