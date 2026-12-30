import type {
  PlayedScriptRecord,
  ProfileStats,
  RoomSnapshot,
  UserProfile,
} from '../types/game';

export const PROFILE_STORAGE_KEY = 'miju_user_profile_v1';
const LEGACY_ID_KEY = 'miju_player_id';
const LEGACY_NAME_KEY = 'miju_player_name';
const MAX_AVATAR_DATA_URL_LEN = 120_000;
const CUSTOM_AVATAR_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export interface AvatarOption {
  id: string;
  emoji: string;
  bgFrom: string;
  bgTo: string;
  ring: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'detective', emoji: '🕵️', bgFrom: '#2B2418', bgTo: '#151820', ring: '#C8A25A' },
  { id: 'magnifying', emoji: '🔍', bgFrom: '#1C2430', bgTo: '#11141C', ring: '#8FB4D9' },
  { id: 'mask', emoji: '🎭', bgFrom: '#2C1B24', bgTo: '#141219', ring: '#D67B9C' },
  { id: 'key', emoji: '🗝️', bgFrom: '#2B2314', bgTo: '#161412', ring: '#E7D3A5' },
  { id: 'lantern', emoji: '🏮', bgFrom: '#331818', bgTo: '#171112', ring: '#DF6C5E' },
  { id: 'fan', emoji: '🪭', bgFrom: '#1E2924', bgTo: '#101614', ring: '#82B89A' },
  { id: 'moon', emoji: '🌙', bgFrom: '#1C2136', bgTo: '#10121E', ring: '#A9B7E8' },
  { id: 'bamboo', emoji: '🎋', bgFrom: '#1A2B22', bgTo: '#0F1613', ring: '#7CA88A' },
  { id: 'coffee', emoji: '☕', bgFrom: '#2A201B', bgTo: '#151313', ring: '#C89B7B' },
  { id: 'camera', emoji: '📷', bgFrom: '#23262E', bgTo: '#121318', ring: '#B0B8C9' },
  { id: 'chess', emoji: '♟️', bgFrom: '#27232E', bgTo: '#131218', ring: '#B6A2E3' },
  { id: 'card', emoji: '🃏', bgFrom: '#301E1F', bgTo: '#161113', ring: '#E07A7A' },
];

const RANDOM_NICKNAME_PREFIX = [
  '雾夜', '孤灯', '听风', '执棋', '旧巷', '墨染', '青衫', '微光', '暮色', '残影',
];
const RANDOM_NICKNAME_SUFFIX = [
  '侦探', '说书人', '证人', '过客', '鉴证官', '画师', '棋手', '来信', '守夜人', '谜客',
];

export function generatePlayerId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizePlayerId(raw?: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (/^[A-Za-z0-9]{6}$/.test(str)) {
    return str.toUpperCase();
  }
  if (str.startsWith('usr_') && /^[A-Za-z0-9]{6}$/.test(str.slice(4))) {
    return str.slice(4).toUpperCase();
  }
  return generatePlayerId();
}

export function getRandomAvatarId(): string {
  return AVATAR_OPTIONS[Math.floor(Math.random() * AVATAR_OPTIONS.length)].id;
}

export function isCustomAvatarDataUrl(avatar?: string): boolean {
  return (
    typeof avatar === 'string' &&
    avatar.length <= MAX_AVATAR_DATA_URL_LEN &&
    CUSTOM_AVATAR_REGEX.test(avatar)
  );
}

export function getRandomNickname(): string {
  const p = RANDOM_NICKNAME_PREFIX[Math.floor(Math.random() * RANDOM_NICKNAME_PREFIX.length)];
  const s = RANDOM_NICKNAME_SUFFIX[Math.floor(Math.random() * RANDOM_NICKNAME_SUFFIX.length)];
  return `${p}${s}`;
}

export function getAvatarOption(avatarId?: string): AvatarOption {
  return AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
}

export function getWinRate(stats: ProfileStats): number {
  if (!stats.totalGames || stats.totalGames <= 0) return 0;
  return Math.round((stats.wins / stats.totalGames) * 100);
}

export function getVoteAccuracy(stats: ProfileStats): number {
  if (!stats.totalGames || stats.totalGames <= 0) return 0;
  return Math.min(100, Math.round((stats.correctVotes / stats.totalGames) * 100));
}

export function getTaskRate(stats: ProfileStats): number {
  if (!stats.totalTasks || stats.totalTasks <= 0) return 0;
  return Math.min(100, Math.round((stats.completedTasks / stats.totalTasks) * 100));
}

export async function compressAvatarImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('图片体积不能超过 10MB');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片加载失败，请更换其他图片'));
    el.src = dataUrl;
  });

  const targetSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器不支持图片裁剪');
  }

  // Center-crop to square
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - side) / 2);
  const sy = Math.max(0, (img.height - side) / 2);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  let compressed = canvas.toDataURL('image/jpeg', 0.82);
  if (compressed.length > MAX_AVATAR_DATA_URL_LEN) {
    compressed = canvas.toDataURL('image/jpeg', 0.65);
  }
  if (compressed.length > MAX_AVATAR_DATA_URL_LEN) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = 160;
    smallCanvas.height = 160;
    const smallCtx = smallCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, 160, 160);
      compressed = smallCanvas.toDataURL('image/jpeg', 0.72);
    }
  }
  if (!isCustomAvatarDataUrl(compressed)) {
    throw new Error('图片处理后体积过大，请换一张更简单的图片');
  }
  return compressed;
}

function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function safeNonNegInt(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export function sanitizeProfile(raw: Partial<UserProfile>, fallbackId?: string): UserProfile {
  const candidateId = typeof raw.playerId === 'string' && raw.playerId.trim()
    ? raw.playerId
    : fallbackId;
  const playerId = normalizePlayerId(candidateId);
  const nickname = clampString(raw.nickname, 16) || getRandomNickname();

  const rawAvatar = typeof raw.avatar === 'string' ? raw.avatar.trim() : '';
  const avatar = isCustomAvatarDataUrl(rawAvatar)
    ? rawAvatar
    : AVATAR_OPTIONS.some((a) => a.id === rawAvatar)
      ? rawAvatar
      : getRandomAvatarId();

  const bio = clampString(raw.bio, 60);

  const rawStats = raw.stats ?? ({} as ProfileStats);
  const stats: ProfileStats = {
    totalGames: safeNonNegInt(rawStats.totalGames),
    wins: safeNonNegInt(rawStats.wins),
    mvpCount: safeNonNegInt(rawStats.mvpCount),
    correctVotes: safeNonNegInt(rawStats.correctVotes),
    completedTasks: safeNonNegInt(rawStats.completedTasks),
    totalTasks: safeNonNegInt(rawStats.totalTasks),
  };

  const rawHistory = Array.isArray(raw.playedScripts) ? raw.playedScripts : [];
  const playedScripts: PlayedScriptRecord[] = rawHistory
    .filter((item): item is PlayedScriptRecord => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      scriptId: clampString(item.scriptId, 64),
      scriptTitle: clampString(item.scriptTitle, 64),
      roleName: clampString(item.roleName, 32) || '神秘角色',
      result: clampString(item.result, 48) || '已完赛',
      playedAt: clampString(item.playedAt, 40) || new Date().toISOString(),
      ...(typeof item.won === 'boolean' ? { won: item.won } : {}),
      ...(typeof item.isMvp === 'boolean' ? { isMvp: item.isMvp } : {}),
      ...(typeof item.voteCorrect === 'boolean' ? { voteCorrect: item.voteCorrect } : {}),
      ...(typeof item.isMurderer === 'boolean' ? { isMurderer: item.isMurderer } : {}),
      ...(typeof item.completedTasks === 'number' ? { completedTasks: safeNonNegInt(item.completedTasks) } : {}),
      ...(typeof item.totalTasks === 'number' ? { totalTasks: safeNonNegInt(item.totalTasks) } : {}),
      ...(typeof item.settlementKey === 'string' && item.settlementKey
        ? { settlementKey: clampString(item.settlementKey, 240) }
        : {}),
    }))
    .filter((item) => item.scriptId && item.scriptTitle)
    .slice(0, 120);

  const rawKeys = Array.isArray(raw.settledKeys) ? raw.settledKeys : [];
  const settledKeys = Array.from(
    new Set(rawKeys.map((k) => clampString(k, 240)).filter(Boolean))
  ).slice(-200);

  return {
    playerId,
    nickname,
    avatar,
    bio,
    stats,
    playedScripts,
    settledKeys,
  };
}

export function loadUserProfile(): UserProfile {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<UserProfile>;
      const profile = sanitizeProfile(parsed);
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      localStorage.setItem(LEGACY_ID_KEY, profile.playerId);
      localStorage.setItem(LEGACY_NAME_KEY, profile.nickname);
      return profile;
    }

    const legacyId = localStorage.getItem(LEGACY_ID_KEY)?.trim() || '';
    const legacyName = localStorage.getItem(LEGACY_NAME_KEY)?.trim() || '';
    const created = sanitizeProfile({
      playerId: normalizePlayerId(legacyId),
      nickname: legacyName || getRandomNickname(),
      avatar: getRandomAvatarId(),
      bio: '真相藏在每一个未曾说出口的细节里。',
    });
    saveUserProfile(created);
    return created;
  } catch {
    return sanitizeProfile({
      playerId: generatePlayerId(),
      nickname: getRandomNickname(),
      avatar: getRandomAvatarId(),
      bio: '真相藏在每一个未曾说出口的细节里。',
    });
  }
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    const clean = sanitizeProfile(profile, profile.playerId);
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(clean));
    localStorage.setItem(LEGACY_ID_KEY, clean.playerId);
    localStorage.setItem(LEGACY_NAME_KEY, clean.nickname);
  } catch {
    // ignore storage quota errors
  }
}

// UTF-8 safe Base64 helpers for Chinese text
export function exportProfileCode(profile: UserProfile): string {
  const payload = JSON.stringify(sanitizeProfile(profile, profile.playerId));
  const bytes = new TextEncoder().encode(payload);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function importProfileCode(code: string): UserProfile {
  const trimmed = code.trim().replace(/\s+/g, '');
  if (!trimmed) {
    throw new Error('请输入档案存档码');
  }
  let jsonStr = '';
  try {
    const binary = atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    jsonStr = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('存档码格式无效，请检查是否完整复制');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('存档码解析失败，内容可能已损坏');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('存档码数据结构无效');
  }
  const obj = parsed as Partial<UserProfile>;
  if (!obj.playerId || !obj.nickname) {
    throw new Error('存档码缺少必要玩家信息');
  }
  return sanitizeProfile(obj);
}

export function computeReviewSettlementKey(room: RoomSnapshot): string {
  const review = room.review;
  const playerPart = room.players
    .map((p) => `${p.id}:${p.characterId ?? ''}:${p.votedForCharacterId ?? ''}`)
    .sort()
    .join('|');
  const scorePart = (review?.playerScores ?? [])
    .map((s) => `${s.playerId}:${s.totalPoints}`)
    .sort()
    .join('|');
  return `${room.id}#${room.scriptId}#${playerPart}#${scorePart}`;
}

export interface SettlementResult {
  updatedProfile: UserProfile;
  settlementKey: string;
  isNewRecord: boolean;
  won: boolean;
  isMurderer: boolean;
  voteCorrect: boolean;
  isMvp: boolean;
  resultText: string;
  totalTasks: number;
  completedTasks: number;
}

export function recordGameSettlement(
  profile: UserProfile,
  room: RoomSnapshot,
  selfId: string
): SettlementResult | null {
  if (room.phase !== 'review' || !room.review) return null;
  const me = room.players.find((p) => p.id === selfId);
  if (!me || me.isSpectator) return null;

  const settlementKey = computeReviewSettlementKey(room);
  const review = room.review;
  const myChar = me.characterId
    ? room.characters.find((c) => c.id === me.characterId) ?? null
    : null;
  const isMurderer = Boolean(
    me.characterId && review.murdererCharacterIds.includes(me.characterId)
  );
  const myScore = review.playerScores.find((s) => s.playerId === selfId) ?? null;
  const voteCorrect = Boolean(
    myScore?.voteCorrect || review.correctVoters.some((v) => v.playerId === selfId)
  );

  const maxVotes = Math.max(0, ...review.voteResults.map((v) => v.votes));
  const murdererCaught =
    maxVotes > 0 && review.voteResults.some((v) => v.isMurderer && v.votes === maxVotes);
  const won = isMurderer ? !murdererCaught : voteCorrect || murdererCaught;

  const maxPoints = Math.max(0, ...review.playerScores.map((s) => s.totalPoints));
  const isMvp = Boolean(myScore && maxPoints > 0 && myScore.totalPoints === maxPoints);

  const totalTasks = room.myCharacter?.tasks?.length ?? 0;

  let resultText = '';
  if (isMurderer) {
    resultText = won ? '真凶逃脱 · 胜利' : '真凶落网 · 惜败';
  } else if (voteCorrect) {
    resultText = '投凶成功 · 胜利';
  } else if (won) {
    resultText = '阵营胜利';
  } else {
    resultText = '未能揪出真凶';
  }
  if (isMvp) {
    resultText += ' · MVP';
  }

  // Already recorded this exact match session — return recap without double counting
  if (profile.settledKeys.includes(settlementKey)) {
    const existingRecord = profile.playedScripts.find(
      (rec) => rec.settlementKey === settlementKey
    );
    return {
      updatedProfile: profile,
      settlementKey,
      isNewRecord: false,
      won: existingRecord?.won ?? won,
      isMurderer: existingRecord?.isMurderer ?? isMurderer,
      voteCorrect: existingRecord?.voteCorrect ?? voteCorrect,
      isMvp: existingRecord?.isMvp ?? isMvp,
      resultText: existingRecord?.result ?? resultText,
      totalTasks: existingRecord?.totalTasks ?? totalTasks,
      completedTasks: existingRecord?.completedTasks ?? 0,
    };
  }

  const newRecord: PlayedScriptRecord = {
    scriptId: room.scriptId,
    scriptTitle: room.scriptTitle,
    roleName: myChar?.name ?? '神秘角色',
    result: resultText,
    playedAt: new Date().toISOString(),
    won,
    isMvp,
    voteCorrect,
    isMurderer,
    completedTasks: 0,
    totalTasks,
    settlementKey,
  };

  const nextProfile: UserProfile = {
    ...profile,
    stats: {
      totalGames: profile.stats.totalGames + 1,
      wins: profile.stats.wins + (won ? 1 : 0),
      mvpCount: profile.stats.mvpCount + (isMvp ? 1 : 0),
      correctVotes: profile.stats.correctVotes + (voteCorrect ? 1 : 0),
      completedTasks: profile.stats.completedTasks,
      totalTasks: profile.stats.totalTasks + totalTasks,
    },
    playedScripts: [newRecord, ...profile.playedScripts].slice(0, 120),
    settledKeys: [...profile.settledKeys, settlementKey].slice(-200),
  };

  return {
    updatedProfile: nextProfile,
    settlementKey,
    isNewRecord: true,
    won,
    isMurderer,
    voteCorrect,
    isMvp,
    resultText,
    totalTasks,
    completedTasks: 0,
  };
}

export function updateSettlementTaskCount(
  profile: UserProfile,
  settlementKey: string,
  completedCount: number,
  totalTasks: number
): UserProfile {
  const clampedCompleted = Math.max(0, Math.min(totalTasks, Math.floor(completedCount)));
  const idx = profile.playedScripts.findIndex((r) => r.settlementKey === settlementKey);
  if (idx === -1) {
    return profile;
  }

  const record = profile.playedScripts[idx];
  const prevCompleted = record.completedTasks ?? 0;
  const delta = clampedCompleted - prevCompleted;
  if (delta === 0) {
    return profile;
  }

  const nextPlayed = [...profile.playedScripts];
  nextPlayed[idx] = { ...record, completedTasks: clampedCompleted, totalTasks };

  return {
    ...profile,
    stats: {
      ...profile.stats,
      completedTasks: Math.max(0, profile.stats.completedTasks + delta),
    },
    playedScripts: nextPlayed,
  };
}
