import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import { SEED_SCRIPTS } from './server/seedScripts.ts';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminRoomDetail,
  AssignMode,
  ChatMessage,
  ClueHotspot,
  DiscoveredClue,
  EndingCondition,
  EndingConditionType,
  EndingDef,
  GamePhase,
  HiddenStatusTag,
  OwnedSpecialItem,
  PlatformSettings,
  PlatformStatsOverview,
  PlatformUser,
  PlatformUserRole,
  PlatformUserStatus,
  PlayerReport,
  PlayerScoreSummary,
  PlayerState,
  PrivateChatRequest,
  PrivateChatSession,
  PrivateMessage,
  ReportStatus,
  ReviewQuestionDef,
  ReviewQuestionResult,
  RoomListing,
  RoomReviewData,
  RoomSnapshot,
  RoundBonusApEntry,
  ScenePortal,
  ScriptDef,
  ScriptSummary,
  SpecialItemDef,
  TriggeredEnding,
  VoteResultItem,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const SCRIPTS_FILE = path.join(DATA_DIR, 'scripts.json');
const DELETED_SCRIPTS_FILE = path.join(DATA_DIR, 'deleted-scripts.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface AdminCredential {
  salt: string;
  hash: string;
}

const adminSessions = new Map<string, number>();

function hashSecret(password: string, saltHex?: string): AdminCredential {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvAdminPassword(): string {
  return String(process.env.ADMIN_PASSWORD ?? '').trim();
}

function loadAdminCredential(): AdminCredential | null {
  ensureDataFile();
  if (!fs.existsSync(ADMIN_FILE)) return null;
  try {
    const raw = fs.readFileSync(ADMIN_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.salt.length > 0 &&
      parsed.hash.length > 0
    ) {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvAdminPassword() || loadAdminCredential());
}

function verifyAdminPassword(password: string): boolean {
  const envPass = getEnvAdminPassword();
  if (envPass) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const cred = loadAdminCredential();
  if (!cred) return false;
  const candidate = hashSecret(password, cred.salt);
  return safeEqualHex(candidate.hash, cred.hash);
}

function issueAdminSession(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + ADMIN_SESSION_TTL_MS);
  return token;
}

function extractBearerToken(req: express.Request): string | null {
  const header = String(req.headers.authorization ?? '');
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function isAuthenticatedAdmin(req: express.Request): boolean {
  const token = extractBearerToken(req);
  if (!token) return false;
  const exp = adminSessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!isAuthenticatedAdmin(req)) {
    res.status(401).json({ error: '仅管理员可执行此操作，请先登录管理员账号' });
    return;
  }
  next();
}

function sanitizeImageUrl(raw: unknown, fallback: string): string {
  const url = String(raw ?? '').trim();
  if (!url) return fallback;
  if (url.startsWith('/src/assets/')) return url;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    if (url.length > 3_500_000) return fallback;
    return url;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return url;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function safeEqualStringNormalized(a: string, b: string): boolean {
  const normA = crypto.createHash('sha256').update(a.trim().toLowerCase()).digest();
  const normB = crypto.createHash('sha256').update(b.trim().toLowerCase()).digest();
  return crypto.timingSafeEqual(normA, normB);
}

function sanitizeClueForClient(clue: ClueHotspot): ClueHotspot {
  const {
    encryptAnswer: _ea,
    requiredCharacterId: _rc,
    requiredClueId: _rcl,
    restrictedCharacterIds: _rci,
    itemEffectLabel: _iel,
    ...rest
  } = clue;
  return rest;
}

function toPublicScriptPreview(script: ScriptDef): ScriptDef {
  return {
    ...script,
    characters: script.characters.map((c) => ({
      ...c,
      secretStory: '',
      tasks: [],
      timeline: [],
      isMurderer: false,
    })),
    scenes: script.scenes.map((sc) => ({
      ...sc,
      clues: sc.clues.map((cl) => ({
        ...sanitizeClueForClient(cl),
        summary: '',
        detail: '',
        imageUrl: undefined,
        deepText: undefined,
        linkedCharacterId: undefined,
      })),
    })),
    specialItems: [],
    reviewQuestions: [],
    truthSummary: '',
    motiveDetail: '',
    methodDetail: '',
    truthTimeline: [],
    endings: [],
  };
}

const PLAYER_COLORS = [
  '#C8A25A',
  '#7A9BB8',
  '#B87474',
  '#7CA88A',
  '#9E82B5',
  '#B89572',
  '#6E9EA8',
  '#A88C68',
];

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SCRIPTS_FILE)) {
    fs.writeFileSync(SCRIPTS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
  if (!fs.existsSync(DELETED_SCRIPTS_FILE)) {
    fs.writeFileSync(DELETED_SCRIPTS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readJsonArrayFile<T>(filePath: string): T[] {
  ensureDataFile();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonFile(filePath: string, data: unknown) {
  ensureDataFile();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function loadUsers(): PlatformUser[] {
  return readJsonArrayFile<PlatformUser>(USERS_FILE);
}

function saveUsers(users: PlatformUser[]) {
  writeJsonFile(USERS_FILE, users);
}

function getUserById(userId: string): PlatformUser | undefined {
  return loadUsers().find((u) => u.id === userId);
}

function upsertUserOnJoin(userId: string, name: string, countJoin = true) {
  const users = loadUsers();
  const now = new Date().toISOString();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    users.unshift({
      id: userId,
      name,
      role: 'player',
      status: 'active',
      roomsJoined: countJoin ? 1 : 0,
      createdAt: now,
      lastSeenAt: now,
    });
  } else {
    users[idx] = {
      ...users[idx],
      name,
      roomsJoined: users[idx].roomsJoined + (countJoin ? 1 : 0),
      lastSeenAt: now,
    };
  }
  saveUsers(users);
}

function loadOrders(): AdminOrder[] {
  return readJsonArrayFile<AdminOrder>(ORDERS_FILE);
}

function saveOrders(orders: AdminOrder[]) {
  writeJsonFile(ORDERS_FILE, orders);
}

function loadReports(): PlayerReport[] {
  return readJsonArrayFile<PlayerReport>(REPORTS_FILE);
}

function saveReports(reports: PlayerReport[]) {
  writeJsonFile(REPORTS_FILE, reports);
}

const DEFAULT_SETTINGS: PlatformSettings = {
  platformName: '谜局',
  allowPublicRoomCreation: true,
  allowVoiceChat: true,
  maxRoomsLimit: 50,
  announcementText: '',
};

function loadSettings(): PlatformSettings {
  ensureDataFile();
  if (!fs.existsSync(SETTINGS_FILE)) return { ...DEFAULT_SETTINGS };
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      platformName: String(parsed?.platformName || DEFAULT_SETTINGS.platformName).trim() || '谜局',
      allowPublicRoomCreation:
        parsed?.allowPublicRoomCreation !== undefined
          ? Boolean(parsed.allowPublicRoomCreation)
          : true,
      allowVoiceChat:
        parsed?.allowVoiceChat !== undefined ? Boolean(parsed.allowVoiceChat) : true,
      maxRoomsLimit: Math.max(
        1,
        Math.min(500, Math.floor(Number(parsed?.maxRoomsLimit) || 50))
      ),
      announcementText: String(parsed?.announcementText ?? '').trim().slice(0, 300),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(next: PlatformSettings) {
  writeJsonFile(SETTINGS_FILE, next);
}

interface PersistedStats {
  gamesCreated: number;
  gamesCompleted: number;
  cluesDiscovered: number;
  playsByScript: Record<string, number>;
}

function loadPersistedStats(): PersistedStats {
  ensureDataFile();
  if (!fs.existsSync(STATS_FILE)) {
    return { gamesCreated: 0, gamesCompleted: 0, cluesDiscovered: 0, playsByScript: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(STATS_FILE, 'utf-8'));
    return {
      gamesCreated: Math.max(0, Number(parsed?.gamesCreated) || 0),
      gamesCompleted: Math.max(0, Number(parsed?.gamesCompleted) || 0),
      cluesDiscovered: Math.max(0, Number(parsed?.cluesDiscovered) || 0),
      playsByScript:
        parsed?.playsByScript && typeof parsed.playsByScript === 'object'
          ? parsed.playsByScript
          : {},
    };
  } catch {
    return { gamesCreated: 0, gamesCompleted: 0, cluesDiscovered: 0, playsByScript: {} };
  }
}

function savePersistedStats(st: PersistedStats) {
  writeJsonFile(STATS_FILE, st);
}

function recordGameCreatedStat(scriptId: string) {
  const st = loadPersistedStats();
  st.gamesCreated += 1;
  st.playsByScript[scriptId] = (st.playsByScript[scriptId] || 0) + 1;
  savePersistedStats(st);
}

function recordGameCompletedStat() {
  const st = loadPersistedStats();
  st.gamesCompleted += 1;
  savePersistedStats(st);
}

function recordClueDiscoveredStat() {
  const st = loadPersistedStats();
  st.cluesDiscovered += 1;
  savePersistedStats(st);
}

function loadDeletedScriptIds(): Set<string> {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DELETED_SCRIPTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed) ? parsed.map((id) => String(id).trim()).filter(Boolean) : []
    );
  } catch {
    return new Set();
  }
}

function saveDeletedScriptIds(ids: Set<string>) {
  ensureDataFile();
  fs.writeFileSync(
    DELETED_SCRIPTS_FILE,
    JSON.stringify(Array.from(ids), null, 2),
    'utf-8'
  );
}

function loadCustomScripts(): ScriptDef[] {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(SCRIPTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomScripts(scripts: ScriptDef[]) {
  ensureDataFile();
  fs.writeFileSync(SCRIPTS_FILE, JSON.stringify(scripts, null, 2), 'utf-8');
}

function getAllScripts(): ScriptDef[] {
  const custom = loadCustomScripts();
  const deletedIds = loadDeletedScriptIds();
  const customIds = new Set(custom.map((s) => s.id));
  // Custom scripts can override built-in scripts with same id; deleted scripts are excluded
  return [
    ...SEED_SCRIPTS.filter((s) => !customIds.has(s.id) && !deletedIds.has(s.id)),
    ...custom.filter((s) => !deletedIds.has(s.id)),
  ];
}

function getScriptById(id: string): ScriptDef | undefined {
  return getAllScripts().find((s) => s.id === id);
}

function toScriptSummary(script: ScriptDef): ScriptSummary {
  const clueCount = script.scenes.reduce((sum, sc) => sum + sc.clues.length, 0);
  return {
    id: script.id,
    title: script.title,
    subtitle: script.subtitle,
    genre: script.genre,
    difficulty: script.difficulty,
    duration: script.duration,
    minPlayers: script.minPlayers,
    maxPlayers: script.maxPlayers,
    coverUrl: script.coverUrl,
    synopsis: script.synopsis,
    settingEra: script.settingEra,
    sceneCount: script.scenes.length,
    clueCount,
    isCustom: Boolean(script.isCustom),
    updatedAt: script.updatedAt,
  };
}

interface InternalPrivateSession {
  id: string;
  playerAId: string;
  playerBId: string;
  messages: PrivateMessage[];
}

interface InternalRoom {
  id: string;
  code: string;
  name: string;
  scriptId: string;
  script: ScriptDef;
  assignMode: AssignMode;
  phase: GamePhase;
  round: number;
  hostId: string;
  password: string;
  players: Map<string, PlayerState>;
  // clueId -> discovery record (public or per player)
  discoveredByPlayer: Map<string, Map<string, DiscoveredClue>>;
  publicClues: Map<string, DiscoveredClue>;
  itemsByPlayer: Map<string, OwnedSpecialItem[]>;
  hiddenTagsByPlayer: Map<string, HiddenStatusTag[]>;
  questionAnswersByPlayer: Map<string, Map<string, string>>;
  messages: ChatMessage[];
  privateChatRequests: Map<string, PrivateChatRequest>;
  privateSessions: Map<string, InternalPrivateSession>;
  phaseDeadline: number | null;
  createdAt: string;
  lastActiveAt: number;
}

const rooms = new Map<string, InternalRoom>();
// ws -> { roomId, playerId }
const socketMeta = new Map<WebSocket, { roomId: string; playerId: string }>();
// roomId -> Map<playerId, WebSocket>
const roomSockets = new Map<string, Map<string, WebSocket>>();

function generateCode(): string {
  return String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

function formatNowTime(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function pushSystemMessage(room: InternalRoom, text: string) {
  room.messages.push({
    id: crypto.randomUUID(),
    senderId: 'system',
    senderName: '主持播报',
    text,
    timestamp: formatNowTime(),
    type: 'system',
  });
  if (room.messages.length > 200) {
    room.messages = room.messages.slice(-200);
  }
}

function getRoundBonusAp(script: ScriptDef, round: number): number {
  const entry = script.roundBonusAp?.find((e) => e.round === round);
  if (!entry) return 0;
  return Math.max(0, Math.min(10, Math.floor(Number(entry.amount) || 0)));
}

function getActiveParticipants(room: InternalRoom): PlayerState[] {
  return Array.from(room.players.values()).filter((p) => !p.isSpectator);
}

function isPrivateChatAllowedNow(room: InternalRoom): boolean {
  if (room.phase !== 'discussion') return false;
  const disabled = room.script.privateChatDisabledRounds ?? [];
  return !disabled.includes(room.round);
}

const VOTE_CORRECT_POINTS = 20;

const SERVER_ALLOWED_HTML_TAGS = new Set([
  'p',
  'br',
  'div',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'span',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
]);

const SERVER_SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|[a-zA-Z]{3,20})$/;
const SERVER_SAFE_ALIGN_RE = /^(left|center|right|justify)$/;
const SERVER_SAFE_FONT_SIZE_RE = /^(\d{1,2}(\.\d+)?(px|em|rem|%)|small|medium|large|x-large|xx-large)$/;
const SERVER_SAFE_DECORATION_RE = /^(none|underline|line-through|underline line-through|line-through underline)$/;
const SERVER_SAFE_WEIGHT_RE = /^(normal|bold|bolder|lighter|[1-9]00)$/;
const SERVER_SAFE_STYLE_RE = /^(normal|italic|oblique)$/;

function sanitizeServerStyle(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const idx = decl.indexOf(':');
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val) continue;
    if ((prop === 'color' || prop === 'background-color') && SERVER_SAFE_COLOR_RE.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'text-align' && SERVER_SAFE_ALIGN_RE.test(val.toLowerCase())) {
      safeParts.push(`${prop}: ${val.toLowerCase()}`);
    } else if (prop === 'font-size' && SERVER_SAFE_FONT_SIZE_RE.test(val.toLowerCase())) {
      safeParts.push(`${prop}: ${val.toLowerCase()}`);
    } else if (prop === 'text-decoration' && SERVER_SAFE_DECORATION_RE.test(val.toLowerCase())) {
      safeParts.push(`${prop}: ${val.toLowerCase()}`);
    } else if (prop === 'font-weight' && SERVER_SAFE_WEIGHT_RE.test(val.toLowerCase())) {
      safeParts.push(`${prop}: ${val.toLowerCase()}`);
    } else if (prop === 'font-style' && SERVER_SAFE_STYLE_RE.test(val.toLowerCase())) {
      safeParts.push(`${prop}: ${val.toLowerCase()}`);
    }
  }
  return safeParts.join('; ');
}

function sanitizeServerRichText(input: unknown): string {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  // Remove dangerous container tags and their contents first
  let cleaned = raw.replace(
    /<(script|style|iframe|object|embed|svg)\b[\s\S]*?<\/\1>/gi,
    ''
  );
  cleaned = cleaned.replace(/<(script|style|iframe|object|embed|svg)\b[^>]*\/?>/gi, '');
  // Strictly allowlist tags and attributes
  cleaned = cleaned.replace(/<(\/?)([a-zA-Z0-9]+)\b([^>]*)>/g, (match, slash: string, tagRaw: string, attrs: string) => {
    const tag = tagRaw.toLowerCase();
    if (tag === 'strike') return slash ? '</s>' : '<s>';
    if (!SERVER_ALLOWED_HTML_TAGS.has(tag)) return '';
    if (slash) {
      return tag === 'br' || tag === 'hr' ? '' : `</${tag}>`;
    }
    if (tag === 'br') return '<br>';
    if (tag === 'hr') {
      return /data-page-break\s*=\s*["']true["']/i.test(attrs)
        ? '<hr data-page-break="true">'
        : '<hr>';
    }
    const styleMatch = attrs.match(/\bstyle\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (styleMatch) {
      const safeStyle = sanitizeServerStyle(styleMatch[2] ?? styleMatch[3] ?? '');
      if (safeStyle) {
        return `<${tag} style="${safeStyle.replace(/"/g, '&quot;')}">`;
      }
    }
    return `<${tag}>`;
  });
  return cleaned.trim();
}

const VALID_ITEM_PHASES: GamePhase[] = [
  'reading',
  'searching',
  'discussion',
  'voting',
];

function formatHiddenStatusTagLabel(effectLabel: string): string {
  const cleaned = String(effectLabel ?? '').trim();
  if (!cleaned) return '状态：已标记';
  if (cleaned.startsWith('状态：')) return cleaned;
  if (cleaned.startsWith('已')) return `状态：${cleaned}`;
  return `状态：已${cleaned}`;
}

function resolveClueItemConfig(
  script: ScriptDef,
  clue: ClueHotspot
): {
  name: string;
  effectLabel: string;
  description?: string;
  usablePhases: GamePhase[];
  canTargetSelf: boolean;
} {
  const tpl = clue.itemTemplateId
    ? script.specialItems?.find((it) => it.id === clue.itemTemplateId)
    : undefined;
  const usableRaw: GamePhase[] =
    Array.isArray(clue.itemUsablePhases) && clue.itemUsablePhases.length > 0
      ? clue.itemUsablePhases
      : Array.isArray(tpl?.usablePhases) && tpl.usablePhases.length > 0
        ? tpl.usablePhases
        : ['searching', 'discussion'];
  const usablePhases = usableRaw.filter((ph) =>
    VALID_ITEM_PHASES.includes(ph)
  );
  return {
    name: (clue.itemName || tpl?.name || clue.title || '特殊道具').trim(),
    effectLabel: (clue.itemEffectLabel || tpl?.effectLabel || '标记').trim(),
    description: (clue.itemDescription || tpl?.description || '').trim() || undefined,
    usablePhases: usablePhases.length > 0 ? usablePhases : ['searching', 'discussion'],
    canTargetSelf:
      clue.itemCanTargetSelf !== undefined
        ? Boolean(clue.itemCanTargetSelf)
        : Boolean(tpl?.canTargetSelf),
  };
}

function evaluateEndings(
  room: InternalRoom,
  voteResults: VoteResultItem[],
  correctVoters: { playerId: string; playerName: string }[],
  questionResults: ReviewQuestionResult[]
): TriggeredEnding[] {
  const endings = room.script.endings ?? [];
  if (endings.length === 0) return [];

  const murdererIds = room.script.characters
    .filter((c) => c.isMurderer)
    .map((c) => c.id);
  const charNameMap = new Map(room.script.characters.map((c) => [c.id, c.name]));
  const questionMap = new Map(questionResults.map((q) => [q.id, q]));
  const maxVotes = Math.max(0, ...voteResults.map((v) => v.votes));
  const topVotedIds =
    maxVotes > 0
      ? voteResults.filter((v) => v.votes === maxVotes).map((v) => v.characterId)
      : [];
  const murdererCaught =
    topVotedIds.length === 1 && murdererIds.includes(topVotedIds[0]);
  const murdererEscaped = !murdererCaught;

  const players = getActiveParticipants(room);

  const checkCondition = (
    cond: EndingCondition
  ): { ok: boolean; label: string } => {
    switch (cond.type) {
      case 'murderer_caught':
        return { ok: murdererCaught, label: '真凶被抓获' };
      case 'murderer_escaped':
        return { ok: murdererEscaped, label: '真凶逃脱' };
      case 'vote_character': {
        const cid = cond.characterId ?? '';
        const name = charNameMap.get(cid) ?? '指定角色';
        return {
          ok: Boolean(cid && topVotedIds.includes(cid)),
          label: `${name} 得票最高`,
        };
      }
      case 'character_accused': {
        const cid = cond.characterId ?? '';
        const name = charNameMap.get(cid) ?? '指定角色';
        return {
          ok: Boolean(
            cid && topVotedIds.length === 1 && topVotedIds[0] === cid
          ),
          label: `${name} 被指认为真凶`,
        };
      }
      case 'character_alive': {
        const cid = cond.characterId ?? '';
        const name = charNameMap.get(cid) ?? '指定角色';
        const holder = players.find((p) => p.characterId === cid);
        return {
          ok: Boolean(holder && holder.alive),
          label: `${name} 存活`,
        };
      }
      case 'character_dead': {
        const cid = cond.characterId ?? '';
        const name = charNameMap.get(cid) ?? '指定角色';
        const holder = players.find((p) => p.characterId === cid);
        return {
          ok: Boolean(holder && !holder.alive),
          label: `${name} 死亡`,
        };
      }
      case 'correct_votes_min': {
        const minCount = Math.max(1, Number(cond.minCount) || 1);
        return {
          ok: correctVoters.length >= minCount,
          label: `投中真凶 ≥ ${minCount} 人`,
        };
      }
      case 'answer_question_correct': {
        if (cond.questionId) {
          const qr = questionMap.get(cond.questionId);
          return {
            ok: Boolean(qr && qr.correctPlayers.length > 0),
            label: qr ? `正确回答「${qr.prompt.slice(0, 12)}」` : '正确回答指定问题',
          };
        }
        return {
          ok: questionResults.some((q) => q.correctPlayers.length > 0),
          label: '正确回答任意问题',
        };
      }
      default:
        return { ok: false, label: '' };
    }
  };

  const unlocked: TriggeredEnding[] = [];
  for (const ending of endings) {
    if (!ending.conditions || ending.conditions.length === 0) continue;
    const results = ending.conditions.map(checkCondition);
    if (results.every((r) => r.ok)) {
      unlocked.push({
        id: ending.id,
        title: ending.title,
        ...(ending.subtitle ? { subtitle: ending.subtitle } : {}),
        description: ending.description,
        matchedLabels: results.map((r) => r.label).filter(Boolean),
      });
    }
  }
  return unlocked;
}

function buildReview(room: InternalRoom): RoomReviewData {
  const murdererIds = room.script.characters
    .filter((c) => c.isMurderer)
    .map((c) => c.id);
  const charMap = new Map(room.script.characters.map((c) => [c.id, c]));

  const voteMap = new Map<
    string,
    { voters: { playerId: string; playerName: string }[] }
  >();
  for (const ch of room.script.characters) {
    voteMap.set(ch.id, { voters: [] });
  }

  const participants = getActiveParticipants(room);

  const correctVoters: { playerId: string; playerName: string }[] = [];
  for (const p of participants) {
    if (p.votedForCharacterId) {
      const bucket = voteMap.get(p.votedForCharacterId);
      if (bucket) {
        bucket.voters.push({ playerId: p.id, playerName: p.name });
      }
      if (murdererIds.includes(p.votedForCharacterId)) {
        correctVoters.push({ playerId: p.id, playerName: p.name });
      }
    }
  }

  const voteResults: VoteResultItem[] = room.script.characters
    .map((ch) => {
      const voters = voteMap.get(ch.id)?.voters ?? [];
      return {
        characterId: ch.id,
        characterName: ch.name,
        votes: voters.length,
        voters,
        isMurderer: ch.isMurderer,
      };
    })
    .sort((a, b) => b.votes - a.votes);

  const murderers = room.script.characters
    .filter((c) => c.isMurderer)
    .map((c) => ({
      id: c.id,
      name: c.name,
      title: c.title,
      avatarColor: c.avatarColor,
      ...(c.avatarUrl ? { avatarUrl: c.avatarUrl } : {}),
    }));

  const questionResults: ReviewQuestionResult[] = (
    room.script.reviewQuestions ?? []
  ).map((q) => {
    const correctPlayers: { playerId: string; playerName: string }[] = [];
    for (const p of participants) {
      const ans = room.questionAnswersByPlayer.get(p.id)?.get(q.id) ?? '';
      if (ans.trim() && q.answer.trim() && safeEqualStringNormalized(ans, q.answer)) {
        correctPlayers.push({ playerId: p.id, playerName: p.name });
      }
    }
    return {
      id: q.id,
      prompt: q.prompt,
      answer: q.answer,
      points: Math.max(0, Math.floor(Number(q.points) || 10)),
      correctPlayers,
    };
  });

  const triggeredEndings = evaluateEndings(
    room,
    voteResults,
    correctVoters,
    questionResults
  );

  const playerScores: PlayerScoreSummary[] = participants
    .map((p) => {
      const ch = p.characterId ? charMap.get(p.characterId) : undefined;
      const voteCorrect = Boolean(
        p.votedForCharacterId && murdererIds.includes(p.votedForCharacterId)
      );
      const votePoints = voteCorrect ? VOTE_CORRECT_POINTS : 0;

      let questionCorrectCount = 0;
      let questionPoints = 0;
      for (const qr of questionResults) {
        if (qr.correctPlayers.some((cp) => cp.playerId === p.id)) {
          questionCorrectCount += 1;
          questionPoints += qr.points;
        }
      }

      return {
        playerId: p.id,
        playerName: p.name,
        characterId: p.characterId,
        characterName: ch?.name ?? null,
        voteCorrect,
        votePoints,
        questionCorrectCount,
        questionPoints,
        totalPoints: votePoints + questionPoints,
      };
    })
    .sort((a, b) => b.totalPoints - a.totalPoints);

  const playerHiddenTags = participants.map((p) => ({
    playerId: p.id,
    playerName: p.name,
    characterName: p.characterId ? charMap.get(p.characterId)?.name ?? null : null,
    tags: room.hiddenTagsByPlayer.get(p.id) ?? [],
  }));

  return {
    murdererCharacterIds: murdererIds,
    murderers,
    voteResults,
    correctVoters,
    truthSummary: room.script.truthSummary,
    motiveDetail: room.script.motiveDetail,
    methodDetail: room.script.methodDetail,
    truthTimeline: room.script.truthTimeline,
    triggeredEndings,
    questionResults,
    playerScores,
    playerHiddenTags,
  };
}

function buildRoomSnapshot(room: InternalRoom, viewerId: string): RoomSnapshot {
  const viewer = room.players.get(viewerId);
  const myChar = viewer?.characterId
    ? room.script.characters.find((c) => c.id === viewer.characterId) ?? null
    : null;
  const viewerPrivateMap =
    room.discoveredByPlayer.get(viewerId) ?? new Map<string, DiscoveredClue>();

  const playersArray = Array.from(room.players.values()).map((p) => ({
    ...p,
    // Hide secret vote choice until review phase!
    votedForCharacterId:
      room.phase === 'review' || p.id === viewerId
        ? p.votedForCharacterId
        : null,
    // Hidden status tags are strictly revealed ONLY in review phase!
    hiddenTags:
      room.phase === 'review'
        ? room.hiddenTagsByPlayer.get(p.id) ?? []
        : undefined,
  }));

  const myAnswerMap = room.questionAnswersByPlayer.get(viewerId);
  const myQuestionAnswers: Record<string, string> = {};
  if (myAnswerMap) {
    for (const [qid, val] of myAnswerMap.entries()) {
      myQuestionAnswers[qid] = val;
    }
  }

  const votedCount = getActiveParticipants(room).filter(
    (p) => p.hasVoted
  ).length;

  const incomingRequests = Array.from(room.privateChatRequests.values()).filter(
    (r) => r.toPlayerId === viewerId && r.status === 'pending'
  );
  const outgoingRequests = Array.from(room.privateChatRequests.values()).filter(
    (r) => r.fromPlayerId === viewerId && r.status === 'pending'
  );
  const charNameMap = new Map(room.script.characters.map((c) => [c.id, c.name]));
  const sessions: PrivateChatSession[] = Array.from(
    room.privateSessions.values()
  )
    .filter((s) => s.playerAId === viewerId || s.playerBId === viewerId)
    .map((s) => {
      const peerId = s.playerAId === viewerId ? s.playerBId : s.playerAId;
      const peer = room.players.get(peerId);
      return {
        id: s.id,
        peerId,
        peerName: peer?.name || '已离开玩家',
        peerRole: peer?.characterId ? charNameMap.get(peer.characterId) : undefined,
        peerColor: peer?.color,
        messages: s.messages,
      };
    });

  return {
    id: room.id,
    code: room.code,
    name: room.name,
    scriptId: room.script.id,
    scriptTitle: room.script.title,
    scriptCoverUrl: room.script.coverUrl,
    scriptGenre: room.script.genre,
    scriptDifficulty: room.script.difficulty,
    scriptDuration: room.script.duration,
    scriptMaxPlayers: room.script.maxPlayers,
    scriptMinPlayers: room.script.minPlayers,
    assignMode: room.assignMode,
    phase: room.phase,
    round: room.round,
    totalRounds: room.script.totalRounds,
    apPerRound: room.script.apPerRound,
    roundBonusAp: room.script.roundBonusAp ?? [],
    carryOverAp: Boolean(room.script.carryOverAp),
    privateChatDisabledRounds: room.script.privateChatDisabledRounds ?? [],
    enableSpecialItems: Boolean(room.script.enableSpecialItems),
    hostId: room.hostId,
    hasPassword: room.password.length > 0,
    players: playersArray,
    characters: room.script.characters.map((c) => ({
      id: c.id,
      name: c.name,
      title: c.title,
      gender: c.gender,
      age: c.age,
      avatarColor: c.avatarColor,
      ...(c.avatarUrl ? { avatarUrl: c.avatarUrl } : {}),
      publicBio: c.publicBio,
    })),
    myCharacter: myChar,
    myItems: room.itemsByPlayer.get(viewerId) ?? [],
    reviewQuestions: (room.script.reviewQuestions ?? []).map((q) => ({
      id: q.id,
      prompt: q.prompt,
      ...(q.hint ? { hint: q.hint } : {}),
      points: Math.max(0, Math.floor(Number(q.points) || 10)),
    })),
    myQuestionAnswers,
    scenes: room.script.scenes.map((sc) => ({
      id: sc.id,
      name: sc.name,
      subtitle: sc.subtitle,
      description: sc.description,
      imageUrl: sc.imageUrl,
      ambientTone: sc.ambientTone,
      ...(sc.isMainScene ? { isMainScene: true } : {}),
      ...(sc.availableRound ? { availableRound: sc.availableRound } : {}),
      ...(Array.isArray(sc.portals) && sc.portals.length > 0
        ? { portals: sc.portals }
        : {}),
      hotspots: sc.isMainScene
        ? []
        : sc.clues.map((clue) => {
            const myDisc = viewerPrivateMap.get(clue.id);
            const pubDisc = room.publicClues.get(clue.id);
            let anyDiscovered = Boolean(pubDisc);
            if (!anyDiscovered) {
              for (const pMap of room.discoveredByPlayer.values()) {
                if (pMap.has(clue.id)) {
                  anyDiscovered = true;
                  break;
                }
              }
            }
            const discoveredByOther = anyDiscovered && !myDisc && !pubDisc;
            const restrictedFromMe = Boolean(
              viewer?.characterId &&
                clue.restrictedCharacterIds?.includes(viewer.characterId)
            );
            const itemCfg = clue.isSpecialItem
              ? resolveClueItemConfig(room.script, clue)
              : null;
            return {
              id: clue.id,
              sceneId: clue.sceneId,
              x: clue.x,
              y: clue.y,
              cost: clue.cost,
              category: clue.category,
              titleHint: clue.title,
              summary: clue.summary || '发现一处可疑线索',
              discoveredByMe: Boolean(myDisc),
              discoveredPublic: Boolean(pubDisc),
              ...(discoveredByOther ? { discoveredByOther: true } : {}),
              isDeep: clue.isDeep,
              deepUnlockedByMe: Boolean(
                myDisc?.deepUnlocked || pubDisc?.deepUnlocked
              ),
              deepCost: clue.deepCost ?? 1,
              ...(clue.forcePublic ? { forcePublic: true } : {}),
              ...(clue.isSecret ? { isSecret: true } : {}),
              ...(clue.conditionHint
                ? { conditionHint: clue.conditionHint }
                : {}),
              ...(clue.isEncrypted ? { isEncrypted: true } : {}),
              ...(clue.encryptHint ? { encryptHint: clue.encryptHint } : {}),
              ...(restrictedFromMe ? { restrictedFromMe: true } : {}),
              ...(clue.isSpecialItem ? { isSpecialItem: true } : {}),
              ...(itemCfg && (myDisc || pubDisc || room.phase === 'review')
                ? { itemName: itemCfg.name }
                : {}),
            };
          }),
    })),
    publicClues: Array.from(room.publicClues.values()).map((d) => ({
      ...d,
      clue: sanitizeClueForClient(d.clue),
    })),
    myPrivateClues: Array.from(viewerPrivateMap.values())
      .filter((d) => !room.publicClues.has(d.clue.id))
      .map((d) => ({
        ...d,
        clue: sanitizeClueForClient(d.clue),
      })),
    messages: room.messages,
    privateChat: {
      incomingRequests,
      outgoingRequests,
      sessions,
    },
    victimName: room.script.victimName,
    victimSummary: room.script.victimSummary,
    votedCount,
    review: room.phase === 'review' ? buildReview(room) : null,
    phaseDeadline: room.phaseDeadline,
    createdAt: room.createdAt,
  };
}

function sendJson(ws: WebSocket | undefined, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sendRoomStateToPlayer(room: InternalRoom, playerId: string) {
  const ws = roomSockets.get(room.id)?.get(playerId);
  if (!ws) return;
  sendJson(ws, {
    type: 'room:state',
    payload: buildRoomSnapshot(room, playerId),
  });
}

function broadcastRoomState(room: InternalRoom) {
  const sockets = roomSockets.get(room.id);
  if (!sockets) return;
  for (const [playerId, ws] of sockets.entries()) {
    sendJson(ws, {
      type: 'room:state',
      payload: buildRoomSnapshot(room, playerId),
    });
  }
}

function toRoomListing(room: InternalRoom): RoomListing {
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    scriptId: room.script.id,
    scriptTitle: room.script.title,
    scriptCoverUrl: room.script.coverUrl,
    scriptGenre: room.script.genre,
    scriptDifficulty: room.script.difficulty,
    phase: room.phase,
    playerCount: getActiveParticipants(room).length,
    maxPlayers: room.script.maxPlayers,
    hasPassword: room.password.length > 0,
    assignMode: room.assignMode,
  };
}

function toAdminRoomDetail(room: InternalRoom): AdminRoomDetail {
  const charNameMap = new Map(room.script.characters.map((c) => [c.id, c.name]));
  return {
    ...toRoomListing(room),
    round: room.round,
    totalRounds: room.script.totalRounds,
    hostId: room.hostId,
    createdAt: room.createdAt,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      connected: p.connected,
      characterName: p.characterId ? charNameMap.get(p.characterId) ?? null : null,
      ready: p.ready,
      hasVoted: p.hasVoted,
      isSpectator: Boolean(p.isSpectator),
    })),
  };
}

function closeRoomInstance(roomId: string, reasonMessage: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;
  const sockets = roomSockets.get(roomId);
  if (sockets) {
    for (const ws of sockets.values()) {
      sendJson(ws, { type: 'room:closed', message: reasonMessage });
      socketMeta.delete(ws);
    }
    roomSockets.delete(roomId);
  }
  rooms.delete(roomId);
  return true;
}

function resetRoomInstance(room: InternalRoom, actorLabel: string) {
  room.phase = 'lobby';
  room.round = 1;
  room.publicClues.clear();
  room.discoveredByPlayer.clear();
  room.itemsByPlayer.clear();
  room.hiddenTagsByPlayer.clear();
  room.questionAnswersByPlayer.clear();
  room.privateChatRequests.clear();
  room.privateSessions.clear();
  const round1Bonus = getRoundBonusAp(room.script, 1);
  for (const p of room.players.values()) {
    p.ready = false;
    p.alive = true;
    p.apRemaining = room.script.apPerRound + round1Bonus;
    p.votedForCharacterId = null;
    p.hasVoted = false;
    room.discoveredByPlayer.set(p.id, new Map());
    room.itemsByPlayer.set(p.id, []);
    room.hiddenTagsByPlayer.set(p.id, []);
    room.questionAnswersByPlayer.set(p.id, new Map());
  }
  pushSystemMessage(room, `${actorLabel}已重置对局，返回候场大厅。`);
  broadcastRoomState(room);
}

function resetAllPlayersReady(room: InternalRoom) {
  for (const p of room.players.values()) {
    p.ready = false;
  }
}

function isSequentialNextPhase(room: InternalRoom, nextPhase: GamePhase): boolean {
  if (room.phase === 'lobby') return nextPhase === 'reading';
  if (room.phase === 'reading') return nextPhase === 'searching';
  if (room.phase === 'searching') return nextPhase === 'discussion';
  if (room.phase === 'discussion') {
    return nextPhase === 'voting' && room.round >= room.script.totalRounds;
  }
  if (room.phase === 'voting') return nextPhase === 'review';
  return false;
}

function advanceToNextRoundSearching(room: InternalRoom, prefixText?: string) {
  if (room.round >= room.script.totalRounds) return false;
  room.round += 1;
  const carryOver = Boolean(room.script.carryOverAp);
  const bonusAp = getRoundBonusAp(room.script, room.round);
  const roundGain = room.script.apPerRound + bonusAp;
  for (const p of room.players.values()) {
    p.apRemaining = carryOver ? p.apRemaining + roundGain : roundGain;
    p.ready = false;
  }
  room.phase = 'searching';
  const bonusText = bonusAp > 0 ? `（含本轮预设额外 +${bonusAp} 点）` : '';
  const lead = prefixText ? `${prefixText}，` : '';
  pushSystemMessage(
    room,
    carryOver
      ? `${lead}进入第 ${room.round} 轮「现场搜证」，全体玩家保留剩余行动点并额外获得 ${roundGain} 点${bonusText}！`
      : `${lead}进入第 ${room.round} 轮「现场搜证」，全体玩家行动点已补满至 ${roundGain} 点${bonusText}！`
  );
  broadcastRoomState(room);
  return true;
}

function applyRoomPhaseChange(
  room: InternalRoom,
  nextPhase: GamePhase,
  options?: { allowAny?: boolean; prefixText?: string }
): boolean {
  const validPhases: GamePhase[] = [
    'lobby',
    'reading',
    'searching',
    'discussion',
    'voting',
    'review',
  ];
  if (!validPhases.includes(nextPhase)) return false;
  if (!options?.allowAny && !isSequentialNextPhase(room, nextPhase)) {
    return false;
  }

  const lead = options?.prefixText ? `${options.prefixText}，` : '';

  if (nextPhase === 'reading' && room.phase === 'lobby') {
    const participants = getActiveParticipants(room);
    const taken = new Set(
      participants
        .map((p) => p.characterId)
        .filter(Boolean)
    );
    const freeChars = room.script.characters.filter((c) => !taken.has(c.id));
    const round1Bonus = getRoundBonusAp(room.script, 1);
    for (const p of room.players.values()) {
      if (p.isSpectator) {
        p.characterId = null;
        p.apRemaining = 0;
        continue;
      }
      if (!p.characterId && freeChars.length > 0) {
        const pickIdx = Math.floor(Math.random() * freeChars.length);
        p.characterId = freeChars.splice(pickIdx, 1)[0].id;
      }
      p.alive = true;
      p.apRemaining = room.script.apPerRound + round1Bonus;
    }
    pushSystemMessage(
      room,
      round1Bonus > 0
        ? `${lead}剧目开场！进入「阅读剧本」阶段（第 1 轮搜证自动额外增加 ${round1Bonus} 点行动点）。`
        : `${lead}剧目开场！进入「阅读剧本」阶段，请查阅各自秘密档案。`
    );
  } else if (nextPhase === 'searching') {
    pushSystemMessage(
      room,
      `${lead}第 ${room.round} 轮「现场搜证」开始，每人拥有行动点可调查场景线索。`
    );
  } else if (nextPhase === 'discussion') {
    const chatBlocked = (room.script.privateChatDisabledRounds ?? []).includes(
      room.round
    );
    pushSystemMessage(
      room,
      chatBlocked
        ? `${lead}进入第 ${room.round} 轮「自由讨论」阶段（本轮禁止玩家私聊）。`
        : `${lead}进入「自由讨论」阶段，请结合语音连麦与公共线索盘点时间线。`
    );
  } else if (nextPhase === 'voting') {
    pushSystemMessage(room, `${lead}进入「指认投票」阶段，请秘密投出你认为的真凶。`);
  } else if (nextPhase === 'review') {
    if (room.phase !== 'review') {
      recordGameCompletedStat();
    }
    pushSystemMessage(room, `${lead}投票揭晓！已公布真凶与案件真相时间线。`);
  }

  room.phase = nextPhase;
  resetAllPlayersReady(room);
  broadcastRoomState(room);
  return true;
}

function checkAndAutoAdvancePhase(room: InternalRoom): boolean {
  const connectedPlayers = getActiveParticipants(room).filter(
    (p) => p.connected
  );
  if (connectedPlayers.length === 0) return false;
  if (
    room.phase !== 'lobby' &&
    room.phase !== 'reading' &&
    room.phase !== 'searching' &&
    room.phase !== 'discussion'
  ) {
    return false;
  }
  const allReady = connectedPlayers.every((p) => p.ready);
  if (!allReady) return false;

  if (room.phase === 'lobby') {
    const requiredCount = Math.max(
      1,
      Math.min(room.script.maxPlayers, room.script.characters.length)
    );
    const assignedRoleIds = new Set(
      connectedPlayers.map((p) => p.characterId).filter(Boolean)
    );
    if (
      connectedPlayers.length < requiredCount ||
      assignedRoleIds.size < requiredCount ||
      !connectedPlayers.every((p) => Boolean(p.characterId))
    ) {
      pushSystemMessage(
        room,
        `当前角色尚未选满（${assignedRoleIds.size}/${requiredCount}），全员选角且满员后方可开启剧本。`
      );
      return false;
    }
    return applyRoomPhaseChange(room, 'reading', {
      prefixText: '全员已准备',
    });
  }
  if (room.phase === 'reading') {
    return applyRoomPhaseChange(room, 'searching', {
      prefixText: '全员已准备',
    });
  }
  if (room.phase === 'searching') {
    return applyRoomPhaseChange(room, 'discussion', {
      prefixText: '全员已准备',
    });
  }
  if (room.phase === 'discussion') {
    if (room.round < room.script.totalRounds) {
      return advanceToNextRoundSearching(room, '全员已准备');
    }
    return applyRoomPhaseChange(room, 'voting', {
      prefixText: '全员已准备',
    });
  }
  return false;
}

function removePlayerFromRoom(
  room: InternalRoom,
  targetPlayerId: string,
  options?: { kickedMessage?: string; systemNote?: string }
): boolean {
  const target = room.players.get(targetPlayerId);
  if (!target) return false;
  room.players.delete(targetPlayerId);
  for (const [reqId, req] of room.privateChatRequests.entries()) {
    if (req.fromPlayerId === targetPlayerId || req.toPlayerId === targetPlayerId) {
      room.privateChatRequests.delete(reqId);
    }
  }
  for (const [sid, session] of room.privateSessions.entries()) {
    if (session.playerAId === targetPlayerId || session.playerBId === targetPlayerId) {
      room.privateSessions.delete(sid);
    }
  }
  const sockets = roomSockets.get(room.id);
  const targetWs = sockets?.get(targetPlayerId);
  if (targetWs) {
    if (options?.kickedMessage) {
      sendJson(targetWs, { type: 'room:kicked', message: options.kickedMessage });
    }
    socketMeta.delete(targetWs);
    sockets?.delete(targetPlayerId);
  }
  const remaining = Array.from(room.players.values());
  const hasRemainingConnected = remaining.some((p) => p.connected);
  if (room.players.size === 0 || !hasRemainingConnected) {
    closeRoomInstance(
      room.id,
      room.players.size === 0
        ? '房间成员已全部离开，房间已自动解散'
        : '在线玩家已全部离开，房间已自动关闭'
    );
    return true;
  }
  pushSystemMessage(room, options?.systemNote || `${target.name} 离开了房间。`);
  if (room.hostId === targetPlayerId) {
    const nextHost =
      remaining.find((p) => !p.isSpectator && p.connected) ??
      remaining.find((p) => p.connected);
    if (nextHost) {
      room.hostId = nextHost.id;
      for (const p of room.players.values()) {
        p.isHost = p.id === nextHost.id;
      }
      pushSystemMessage(room, `${nextHost.name} 自动成为新房主。`);
      sendJson(roomSockets.get(room.id)?.get(nextHost.id), {
        type: 'private:notice',
        message: '原房主已退出房间，你已成为新房主',
      });
    }
  }
  room.lastActiveAt = Date.now();
  if (!checkAndAutoAdvancePhase(room)) {
    broadcastRoomState(room);
  }
  return true;
}

function createRoomInstance(params: {
  name: string;
  script: ScriptDef;
  assignMode: AssignMode;
  password: string;
  hostId: string;
}): InternalRoom {
  let code = generateCode();
  while (Array.from(rooms.values()).some((r) => r.code === code)) {
    code = generateCode();
  }
  const nowMs = Date.now();
  const room: InternalRoom = {
    id: crypto.randomUUID(),
    code,
    name: params.name.trim() || `${params.script.title} · 推理局`,
    scriptId: params.script.id,
    script: params.script,
    assignMode: params.assignMode,
    phase: 'lobby',
    round: 1,
    hostId: params.hostId,
    password: params.password.trim(),
    players: new Map(),
    discoveredByPlayer: new Map(),
    publicClues: new Map(),
    itemsByPlayer: new Map(),
    hiddenTagsByPlayer: new Map(),
    questionAnswersByPlayer: new Map(),
    messages: [],
    privateChatRequests: new Map(),
    privateSessions: new Map(),
    phaseDeadline: null,
    createdAt: new Date(nowMs).toISOString(),
    lastActiveAt: nowMs,
  };
  pushSystemMessage(room, `房间「${room.name}」已创建，邀请码 ${room.code}。`);
  rooms.set(room.id, room);
  return room;
}

function autoAssignRoles(room: InternalRoom) {
  const players = getActiveParticipants(room);
  const chars = [...room.script.characters];
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  players.forEach((p, idx) => {
    p.characterId = chars[idx % chars.length]?.id ?? null;
  });
  pushSystemMessage(room, '已完成随机角色分配，请查看各自角色档案。');
}

function validateScriptPayload(body: any): ScriptDef | null {
  if (!body || typeof body !== 'object') return null;
  const title = String(body.title ?? '').trim();
  if (!title) return null;
  const id =
    typeof body.id === 'string' && body.id.trim()
      ? body.id.trim().replace(/[^a-zA-Z0-9_-]/g, '')
      : `custom-${crypto.randomUUID().slice(0, 8)}`;

  const characters = Array.isArray(body.characters) ? body.characters : [];
  const scenes = Array.isArray(body.scenes) ? body.scenes : [];

  return {
    id,
    title,
    subtitle: String(body.subtitle ?? '').trim() || '自定义悬疑剧本',
    genre: String(body.genre ?? '').trim() || '悬疑推理',
    difficulty:
      body.difficulty === '新手' ||
      body.difficulty === '进阶' ||
      body.difficulty === '硬核'
        ? body.difficulty
        : '进阶',
    duration: String(body.duration ?? '').trim() || '2小时',
    minPlayers: Math.max(1, Number(body.minPlayers) || 2),
    maxPlayers: Math.max(2, Number(body.maxPlayers) || Math.max(4, characters.length)),
    coverUrl: sanitizeImageUrl(
      body.coverUrl,
      '/src/assets/images/hero_mystery_parlor_1797860676424.jpg'
    ),
    synopsis: sanitizeServerRichText(body.synopsis) || '暂未填写剧情简介。',
    victimName: String(body.victimName ?? '').trim() || '神秘受害者',
    victimSummary: String(body.victimSummary ?? '').trim() || '案发经过待补充。',
    settingEra: String(body.settingEra ?? '').trim() || '架空背景',
    apPerRound: Math.max(1, Math.min(12, Number(body.apPerRound) || 4)),
    totalRounds: Math.max(1, Math.min(5, Number(body.totalRounds) || 2)),
    roundBonusAp: Array.isArray(body.roundBonusAp)
      ? body.roundBonusAp
          .map((e: any): RoundBonusApEntry => ({
            round: Math.max(
              1,
              Math.min(
                Math.max(1, Math.min(5, Number(body.totalRounds) || 2)),
                Math.floor(Number(e?.round) || 1)
              )
            ),
            amount: Math.max(0, Math.min(10, Math.floor(Number(e?.amount) || 0))),
          }))
          .filter((e: RoundBonusApEntry) => e.amount > 0)
      : [],
    carryOverAp: Boolean(body.carryOverAp),
    privateChatDisabledRounds: Array.isArray(body.privateChatDisabledRounds)
      ? Array.from(
          new Set<number>(
            body.privateChatDisabledRounds
              .map((n: any) => Math.floor(Number(n)))
              .filter(
                (n: number) =>
                  Number.isFinite(n) &&
                  n >= 1 &&
                  n <= Math.max(1, Math.min(5, Number(body.totalRounds) || 2))
              )
          )
        ).sort((a, b) => a - b)
      : [],
    enableSpecialItems: Boolean(body.enableSpecialItems),
    specialItems: Array.isArray(body.specialItems)
      ? body.specialItems
          .map((it: any, idx: number): SpecialItemDef => {
            const phases = Array.isArray(it?.usablePhases)
              ? it.usablePhases.filter((ph: any): ph is GamePhase =>
                  VALID_ITEM_PHASES.includes(ph)
                )
              : [];
            return {
              id: String(it?.id || `item-${idx + 1}`).trim(),
              name: String(it?.name || `特殊道具 ${idx + 1}`).trim(),
              effectLabel: String(it?.effectLabel || '标记').trim(),
              ...(it?.description
                ? { description: String(it.description).trim() }
                : {}),
              usablePhases:
                phases.length > 0 ? phases : ['searching', 'discussion'],
              canTargetSelf: Boolean(it?.canTargetSelf),
            };
          })
          .filter((it: SpecialItemDef) => Boolean(it.name))
      : [],
    reviewQuestions: Array.isArray(body.reviewQuestions)
      ? body.reviewQuestions
          .map((q: any, idx: number): ReviewQuestionDef => ({
            id: String(q?.id || `q-${idx + 1}`).trim(),
            prompt: String(q?.prompt || '').trim(),
            answer: String(q?.answer || '').trim(),
            ...(q?.hint ? { hint: String(q.hint).trim() } : {}),
            points: Math.max(
              0,
              Math.min(100, Math.floor(Number(q?.points ?? 10) || 0))
            ),
          }))
          .filter((q: ReviewQuestionDef) => Boolean(q.prompt && q.answer))
      : [],
    characters: characters.map((ch: any, idx: number) => {
      const charId = String(ch.id || `char-${idx + 1}`);
      const tasks = Array.isArray(ch.tasks)
        ? ch.tasks.map((t: any) => String(t).trim()).filter(Boolean)
        : [];
      const timeline = Array.isArray(ch.timeline)
        ? ch.timeline
            .map((t: any) => ({
              time: String(t?.time ?? '').trim(),
              event: String(t?.event ?? '').trim(),
            }))
            .filter((t: { time: string; event: string }) => Boolean(t.time || t.event))
        : [];
      return {
        id: charId,
        name: String(ch.name || `角色${idx + 1}`).trim(),
        title: String(ch.title || '宾客').trim(),
        gender: String(ch.gender || '未知').trim(),
        age: Number(ch.age) || 28,
        avatarColor: String(ch.avatarColor || PLAYER_COLORS[idx % PLAYER_COLORS.length]),
        ...(sanitizeImageUrl(ch.avatarUrl, '')
          ? { avatarUrl: sanitizeImageUrl(ch.avatarUrl, '') }
          : {}),
        publicBio: String(ch.publicBio || '').trim(),
        secretStory: sanitizeServerRichText(ch.secretStory),
        tasks,
        timeline,
        isMurderer: Boolean(ch.isMurderer),
      };
    }),
    scenes: scenes.map((sc: any, sIdx: number) => {
      const isMainScene = Boolean(sc.isMainScene);
      const rawRound = Number(sc.availableRound) || 0;
      const maxRounds = Math.max(1, Math.min(5, Number(body.totalRounds) || 2));
      const availableRound =
        rawRound > 0 ? Math.max(1, Math.min(maxRounds, rawRound)) : 0;
      const portals: ScenePortal[] =
        isMainScene && Array.isArray(sc.portals)
          ? sc.portals
              .map((pt: any, pIdx: number) => ({
                id: String(pt.id || `portal-${sIdx + 1}-${pIdx + 1}`),
                targetSceneId: String(pt.targetSceneId || '').trim(),
                label: String(pt.label || '').trim(),
                x: Math.max(4, Math.min(96, Number(pt.x) || 50)),
                y: Math.max(6, Math.min(94, Number(pt.y) || 50)),
              }))
              .filter((pt: ScenePortal) => Boolean(pt.targetSceneId))
          : [];
      return {
        id: String(sc.id || `scene-${sIdx + 1}`),
        name: String(sc.name || `场景${sIdx + 1}`).trim(),
        subtitle: String(sc.subtitle || '').trim(),
        description: String(sc.description || '').trim(),
        imageUrl: sanitizeImageUrl(
          sc.imageUrl,
          '/src/assets/images/scene_apothecary_study_1797860678986.jpg'
        ),
        ambientTone:
          sc.ambientTone === 'warm' ||
          sc.ambientTone === 'cold' ||
          sc.ambientTone === 'candle' ||
          sc.ambientTone === 'rain'
            ? sc.ambientTone
            : 'warm',
        ...(isMainScene ? { isMainScene: true } : {}),
        ...(availableRound > 0 ? { availableRound } : {}),
        ...(isMainScene ? { portals } : {}),
        clues:
          !isMainScene && Array.isArray(sc.clues)
            ? sc.clues.map((cl: any, cIdx: number) => {
                const itemUsablePhases = Array.isArray(cl.itemUsablePhases)
                  ? cl.itemUsablePhases.filter((ph: any): ph is GamePhase =>
                      VALID_ITEM_PHASES.includes(ph)
                    )
                  : undefined;
                const restrictedCharacterIds = Array.isArray(
                  cl.restrictedCharacterIds
                )
                  ? Array.from(
                      new Set<string>(
                        cl.restrictedCharacterIds
                          .map((cid: any) => String(cid).trim())
                          .filter(Boolean)
                      )
                    )
                  : [];
                return {
                  id: String(cl.id || `clue-${sIdx + 1}-${cIdx + 1}`),
                  sceneId: String(sc.id || `scene-${sIdx + 1}`),
                  title: String(cl.title || `线索${cIdx + 1}`).trim(),
                  category:
                    cl.category === '物证' ||
                    cl.category === '文书' ||
                    cl.category === '目击' ||
                    cl.category === '机关' ||
                    cl.category === '人物'
                      ? cl.category
                      : '物证',
                  x: Math.max(4, Math.min(96, Number(cl.x) || 50)),
                  y: Math.max(6, Math.min(94, Number(cl.y) || 50)),
                  cost: Math.max(0, Math.min(5, Number(cl.cost ?? 1))),
                  summary: String(cl.summary || '').trim(),
                  detail: String(cl.detail || '').trim(),
                  ...(sanitizeImageUrl(cl.imageUrl, '')
                    ? { imageUrl: sanitizeImageUrl(cl.imageUrl, '') }
                    : {}),
                  isDeep: Boolean(cl.isDeep),
                  deepText: cl.deepText ? String(cl.deepText).trim() : undefined,
                  deepCost: Math.max(1, Number(cl.deepCost ?? 1)),
                  linkedCharacterId: cl.linkedCharacterId
                    ? String(cl.linkedCharacterId)
                    : undefined,
                  ...(restrictedCharacterIds.length > 0
                    ? { restrictedCharacterIds }
                    : {}),
                  ...(cl.forcePublic ? { forcePublic: true } : {}),
                  ...(cl.isSecret ? { isSecret: true } : {}),
                  ...(cl.isSecret && cl.requiredCharacterId
                    ? { requiredCharacterId: String(cl.requiredCharacterId).trim() }
                    : {}),
                  ...(cl.isSecret && cl.requiredClueId
                    ? { requiredClueId: String(cl.requiredClueId).trim() }
                    : {}),
                  ...(cl.isSecret && cl.conditionHint
                    ? { conditionHint: String(cl.conditionHint).trim() }
                    : {}),
                  ...(cl.isEncrypted ? { isEncrypted: true } : {}),
                  ...(cl.isEncrypted && cl.encryptHint
                    ? { encryptHint: String(cl.encryptHint).trim() }
                    : {}),
                  ...(cl.isEncrypted && cl.encryptAnswer
                    ? { encryptAnswer: String(cl.encryptAnswer).trim() }
                    : {}),
                  ...(cl.isSpecialItem ? { isSpecialItem: true } : {}),
                  ...(cl.isSpecialItem && cl.itemTemplateId
                    ? { itemTemplateId: String(cl.itemTemplateId).trim() }
                    : {}),
                  ...(cl.isSpecialItem && cl.itemName
                    ? { itemName: String(cl.itemName).trim() }
                    : {}),
                  ...(cl.isSpecialItem && cl.itemEffectLabel
                    ? { itemEffectLabel: String(cl.itemEffectLabel).trim() }
                    : {}),
                  ...(cl.isSpecialItem && cl.itemDescription
                    ? { itemDescription: String(cl.itemDescription).trim() }
                    : {}),
                  ...(cl.isSpecialItem &&
                  itemUsablePhases &&
                  itemUsablePhases.length > 0
                    ? { itemUsablePhases }
                    : {}),
                  ...(cl.isSpecialItem && cl.itemCanTargetSelf !== undefined
                    ? { itemCanTargetSelf: Boolean(cl.itemCanTargetSelf) }
                    : {}),
                };
              })
            : [],
      };
    }),
    truthSummary: sanitizeServerRichText(body.truthSummary) || '真相复盘待补充。',
    motiveDetail: sanitizeServerRichText(body.motiveDetail) || '',
    methodDetail: sanitizeServerRichText(body.methodDetail) || '',
    truthTimeline: Array.isArray(body.truthTimeline)
      ? body.truthTimeline
          .map((t: any) => ({
            time: String(t?.time ?? '').trim(),
            event: String(t?.event ?? '').trim(),
          }))
          .filter((t: { time: string; event: string }) => Boolean(t.time || t.event))
      : [],
    endings: Array.isArray(body.endings)
      ? body.endings
          .map((en: any, idx: number): EndingDef => {
            const validTypes: EndingConditionType[] = [
              'murderer_caught',
              'murderer_escaped',
              'vote_character',
              'character_accused',
              'character_alive',
              'character_dead',
              'correct_votes_min',
              'answer_question_correct',
            ];
            const conditions: EndingCondition[] = Array.isArray(en?.conditions)
              ? en.conditions
                  .filter((c: any) => validTypes.includes(c?.type))
                  .map((c: any) => ({
                    type: c.type as EndingConditionType,
                    ...(c.characterId
                      ? { characterId: String(c.characterId).trim() }
                      : {}),
                    ...(c.type === 'correct_votes_min'
                      ? { minCount: Math.max(1, Math.floor(Number(c.minCount) || 1)) }
                      : {}),
                    ...(c.type === 'answer_question_correct' && c.questionId
                      ? { questionId: String(c.questionId).trim() }
                      : {}),
                  }))
              : [];
            return {
              id: String(en?.id || `ending-${idx + 1}`).trim(),
              title: String(en?.title || `结局 ${idx + 1}`).trim(),
              ...(en?.subtitle ? { subtitle: String(en.subtitle).trim() } : {}),
              description: String(en?.description || '').trim(),
              conditions,
            };
          })
          .filter((en: EndingDef) => Boolean(en.title) && en.conditions.length > 0)
      : [],
    updatedAt: new Date().toISOString(),
    isCustom: true,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Admin Auth API
  app.get('/api/admin/status', (req, res) => {
    res.json({
      configured: isAdminConfigured(),
      authenticated: isAuthenticatedAdmin(req),
      envManaged: Boolean(getEnvAdminPassword()),
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (getEnvAdminPassword()) {
      res.status(409).json({ error: '管理员密码已由环境变量管理' });
      return;
    }
    if (loadAdminCredential()) {
      res.status(409).json({ error: '管理员密码已初始化，请直接登录' });
      return;
    }
    const password = String(req.body?.password ?? '').trim();
    if (password.length < 6) {
      res.status(400).json({ error: '管理员密码长度至少为 6 位' });
      return;
    }
    ensureDataFile();
    const cred = hashSecret(password);
    try {
      fs.writeFileSync(ADMIN_FILE, JSON.stringify(cred, null, 2), {
        encoding: 'utf-8',
        flag: 'wx',
      });
    } catch {
      res.status(409).json({ error: '管理员密码已初始化，请直接登录' });
      return;
    }
    const token = issueAdminSession();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!isAdminConfigured()) {
      res.status(400).json({ error: '尚未设置管理员密码，请先完成初始化' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (!verifyAdminPassword(password)) {
      res.status(401).json({ error: '管理员密码不正确' });
      return;
    }
    const token = issueAdminSession();
    res.json({ token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      adminSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Scripts API (public reads exclude spoilers; all mutations require admin auth)
  app.get('/api/scripts', (_req, res) => {
    const summaries = getAllScripts().map(toScriptSummary);
    res.json({ scripts: summaries });
  });

  app.get('/api/scripts/:id', (req, res) => {
    const script = getScriptById(req.params.id);
    if (!script) {
      res.status(404).json({ error: '剧本不存在' });
      return;
    }
    if (isAuthenticatedAdmin(req)) {
      res.json({ script });
      return;
    }
    res.json({ script: toPublicScriptPreview(script) });
  });

  app.post('/api/scripts', requireAdmin, (req, res) => {
    const parsed = validateScriptPayload(req.body);
    if (!parsed) {
      res.status(400).json({ error: '请填写有效的剧本标题' });
      return;
    }
    const deletedIds = loadDeletedScriptIds();
    if (deletedIds.delete(parsed.id)) {
      saveDeletedScriptIds(deletedIds);
    }
    const custom = loadCustomScripts().filter((s) => s.id !== parsed.id);
    custom.push(parsed);
    saveCustomScripts(custom);
    res.status(201).json({ script: parsed });
  });

  app.put('/api/scripts/:id', requireAdmin, (req, res) => {
    const parsed = validateScriptPayload({ ...req.body, id: req.params.id });
    if (!parsed) {
      res.status(400).json({ error: '剧本数据无效' });
      return;
    }
    const deletedIds = loadDeletedScriptIds();
    if (deletedIds.delete(parsed.id)) {
      saveDeletedScriptIds(deletedIds);
    }
    const custom = loadCustomScripts().filter((s) => s.id !== parsed.id);
    custom.push(parsed);
    saveCustomScripts(custom);
    // Update live rooms still in lobby if using same script
    for (const room of rooms.values()) {
      if (room.scriptId === parsed.id && room.phase === 'lobby') {
        room.script = parsed;
        broadcastRoomState(room);
      }
    }
    res.json({ script: parsed });
  });

  app.delete('/api/scripts/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const existsInSeed = SEED_SCRIPTS.some((s) => s.id === id);
    const custom = loadCustomScripts();
    const next = custom.filter((s) => s.id !== id);
    const removedCustom = next.length !== custom.length;

    if (!existsInSeed && !removedCustom) {
      res.status(404).json({ error: '剧本不存在' });
      return;
    }
    if (removedCustom) {
      saveCustomScripts(next);
    }
    if (existsInSeed) {
      const deletedIds = loadDeletedScriptIds();
      deletedIds.add(id);
      saveDeletedScriptIds(deletedIds);
    }
    res.json({ ok: true });
  });

  // Rooms API
  app.get('/api/rooms', (_req, res) => {
    const listings = Array.from(rooms.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toRoomListing);
    res.json({ rooms: listings });
  });

  app.get('/api/rooms/code/:code', (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = Array.from(rooms.values()).find((r) => r.code === code);
    if (!room) {
      res.status(404).json({ error: '未找到该邀请码对应的房间' });
      return;
    }
    res.json({ room: toRoomListing(room) });
  });

  app.post('/api/rooms', (req, res) => {
    const settings = loadSettings();
    if (!settings.allowPublicRoomCreation) {
      res.status(403).json({ error: '管理员暂已关闭玩家自由创建房间功能' });
      return;
    }
    if (rooms.size >= settings.maxRoomsLimit) {
      res.status(429).json({
        error: `当前在线房间数已达上限（${settings.maxRoomsLimit}），请加入现有房间或稍后再试`,
      });
      return;
    }
    const scriptId = String(req.body?.scriptId ?? '');
    const script = getScriptById(scriptId);
    if (!script) {
      res.status(400).json({ error: '请选择有效的剧本' });
      return;
    }
    const assignMode: AssignMode =
      req.body?.assignMode === 'auto' ? 'auto' : 'manual';
    const name = String(req.body?.name ?? '').trim();
    const password = String(req.body?.password ?? '').trim();
    const hostId = String(req.body?.hostId ?? '').trim() || crypto.randomUUID();

    const room = createRoomInstance({
      name,
      script,
      assignMode,
      password,
      hostId,
    });
    recordGameCreatedStat(script.id);
    res.status(201).json({ room: toRoomListing(room) });
  });

  // Public Platform Config & Player Report API
  app.get('/api/platform/public', (_req, res) => {
    const s = loadSettings();
    res.json({
      platformName: s.platformName,
      allowPublicRoomCreation: s.allowPublicRoomCreation,
      allowVoiceChat: s.allowVoiceChat,
      announcementText: s.announcementText,
    });
  });

  app.post('/api/reports', (req, res) => {
    const reporterId = String(req.body?.reporterId ?? '').trim();
    const reporterName = String(req.body?.reporterName ?? '').trim() || '匿名玩家';
    const targetPlayerId = String(req.body?.targetPlayerId ?? '').trim();
    const targetPlayerName = String(req.body?.targetPlayerName ?? '').trim() || '未知玩家';
    const reason = String(req.body?.reason ?? '').trim();
    const detail = String(req.body?.detail ?? '').trim().slice(0, 500);
    const roomId = req.body?.roomId ? String(req.body.roomId).trim() : undefined;
    const roomCode = req.body?.roomCode ? String(req.body.roomCode).trim() : undefined;

    if (!reporterId || !targetPlayerId || !reason) {
      res.status(400).json({ error: '请填写完整的举报对象和违规原因' });
      return;
    }
    if (reporterId === targetPlayerId) {
      res.status(400).json({ error: '不能举报自己' });
      return;
    }

    const reports = loadReports();
    const item: PlayerReport = {
      id: crypto.randomUUID(),
      reporterId,
      reporterName,
      targetPlayerId,
      targetPlayerName,
      ...(roomId ? { roomId } : {}),
      ...(roomCode ? { roomCode } : {}),
      reason,
      detail,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    reports.unshift(item);
    saveReports(reports);
    res.status(201).json({ report: item });
  });

  // Admin Dashboard Overview & Stats API
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const allScripts = getAllScripts();
    const users = loadUsers();
    const orders = loadOrders();
    const reports = loadReports();
    const stats = loadPersistedStats();
    const settings = loadSettings();

    const totalClues = allScripts.reduce(
      (sum, sc) =>
        sum +
        sc.scenes
          .filter((s) => !s.isMainScene)
          .reduce((cSum, s) => cSum + s.clues.length, 0),
      0
    );

    const onlinePlayers = Array.from(rooms.values()).reduce(
      (sum, r) => sum + Array.from(r.players.values()).filter((p) => p.connected).length,
      0
    );

    const phasesOrder: GamePhase[] = [
      'lobby',
      'reading',
      'searching',
      'discussion',
      'voting',
      'review',
    ];
    const phaseDistribution = phasesOrder.map((ph) => ({
      phase: ph,
      count: Array.from(rooms.values()).filter((r) => r.phase === ph).length,
    }));

    const scriptStats = allScripts.map((sc) => ({
      scriptId: sc.id,
      title: sc.title,
      genre: sc.genre,
      difficulty: sc.difficulty,
      sceneCount: sc.scenes.length,
      clueCount: sc.scenes
        .filter((s) => !s.isMainScene)
        .reduce((sum, s) => sum + s.clues.length, 0),
      activeRooms: Array.from(rooms.values()).filter((r) => r.scriptId === sc.id)
        .length,
      playsCount: stats.playsByScript[sc.id] || 0,
    }));

    const overview: PlatformStatsOverview = {
      totalScripts: allScripts.length,
      customScripts: allScripts.filter((s) => s.isCustom).length,
      totalClues,
      activeRooms: rooms.size,
      onlinePlayers,
      totalUsers: users.length,
      mutedOrBannedUsers: users.filter((u) => u.status !== 'active').length,
      totalOrders: orders.length,
      paidRevenue: orders
        .filter((o) => o.status === 'paid')
        .reduce((sum, o) => sum + (Number(o.amount) || 0), 0),
      pendingReports: reports.filter((r) => r.status === 'pending').length,
      totalReports: reports.length,
      gamesCreated: stats.gamesCreated,
      gamesCompleted: stats.gamesCompleted,
      cluesDiscovered: stats.cluesDiscovered,
      phaseDistribution,
      scriptStats,
    };

    res.json({ overview, settings });
  });

  // Admin Users API
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = loadUsers();
    res.json({ users });
  });

  app.post('/api/admin/users', requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: '请输入玩家昵称' });
      return;
    }
    const role: PlatformUserRole =
      req.body?.role === 'dm' || req.body?.role === 'vip'
        ? req.body.role
        : 'player';
    const note = String(req.body?.note ?? '').trim().slice(0, 120);
    const now = new Date().toISOString();
    const user: PlatformUser = {
      id: `user-${Date.now().toString(36)}`,
      name,
      role,
      status: 'active',
      roomsJoined: 0,
      ...(note ? { note } : {}),
      createdAt: now,
      lastSeenAt: now,
    };
    const users = loadUsers();
    users.unshift(user);
    saveUsers(users);
    res.status(201).json({ user });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '用户不存在' });
      return;
    }
    const cur = users[idx];
    const nextRole: PlatformUserRole =
      req.body?.role === 'player' ||
      req.body?.role === 'dm' ||
      req.body?.role === 'vip'
        ? req.body.role
        : cur.role;
    const nextStatus: PlatformUserStatus =
      req.body?.status === 'active' ||
      req.body?.status === 'muted' ||
      req.body?.status === 'banned'
        ? req.body.status
        : cur.status;
    const nextNote =
      req.body?.note !== undefined
        ? String(req.body.note).trim().slice(0, 120)
        : cur.note;
    users[idx] = {
      ...cur,
      role: nextRole,
      status: nextStatus,
      ...(nextNote ? { note: nextNote } : { note: undefined }),
    };
    saveUsers(users);

    // If banned right now, remove from any active room immediately
    if (nextStatus === 'banned') {
      for (const room of rooms.values()) {
        if (room.players.has(cur.id)) {
          removePlayerFromRoom(room, cur.id, {
            kickedMessage: '您的账号已被管理员封禁，已自动退出房间',
            systemNote: `${cur.name} 因账号封禁被移出房间。`,
          });
        }
      }
    }

    res.json({ user: users[idx] });
  });

  // Admin Orders API
  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const orders = loadOrders();
    res.json({ orders });
  });

  app.post('/api/admin/orders', requireAdmin, (req, res) => {
    const playerName = String(req.body?.playerName ?? '').trim();
    const scriptId = String(req.body?.scriptId ?? '').trim();
    const script = getScriptById(scriptId);
    const scriptTitle =
      script?.title || String(req.body?.scriptTitle ?? '').trim() || '自定义剧本';
    const amount = Math.max(0, Number(req.body?.amount) || 0);
    const status: AdminOrderStatus =
      req.body?.status === 'pending' || req.body?.status === 'refunded'
        ? req.body.status
        : 'paid';
    const paymentMethod = String(req.body?.paymentMethod ?? '微信支付').trim();
    const note = String(req.body?.note ?? '').trim().slice(0, 120);

    if (!playerName) {
      res.status(400).json({ error: '请填写下单玩家昵称' });
      return;
    }

    const now = new Date().toISOString();
    const order: AdminOrder = {
      id: crypto.randomUUID(),
      orderNo: `MJ${Date.now().toString().slice(-8)}${Math.floor(10 + Math.random() * 89)}`,
      playerName,
      scriptId,
      scriptTitle,
      amount,
      status,
      paymentMethod,
      ...(note ? { note } : {}),
      createdAt: now,
      updatedAt: now,
    };
    const orders = loadOrders();
    orders.unshift(order);
    saveOrders(orders);
    res.status(201).json({ order });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const orders = loadOrders();
    const idx = orders.findIndex((o) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '订单不存在' });
      return;
    }
    const status: AdminOrderStatus =
      req.body?.status === 'paid' ||
      req.body?.status === 'pending' ||
      req.body?.status === 'refunded'
        ? req.body.status
        : orders[idx].status;
    orders[idx] = {
      ...orders[idx],
      status,
      ...(req.body?.note !== undefined
        ? { note: String(req.body.note).trim().slice(0, 120) }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    saveOrders(orders);
    res.json({ order: orders[idx] });
  });

  // Admin Reports API
  app.get('/api/admin/reports', requireAdmin, (_req, res) => {
    const reports = loadReports();
    res.json({ reports });
  });

  app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
    const reports = loadReports();
    const idx = reports.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '举报记录不存在' });
      return;
    }
    const status: ReportStatus =
      req.body?.status === 'pending' ||
      req.body?.status === 'resolved' ||
      req.body?.status === 'dismissed'
        ? req.body.status
        : reports[idx].status;
    const adminNote =
      req.body?.adminNote !== undefined
        ? String(req.body.adminNote).trim().slice(0, 200)
        : reports[idx].adminNote;

    reports[idx] = {
      ...reports[idx],
      status,
      ...(adminNote ? { adminNote } : {}),
      resolvedAt: status === 'pending' ? undefined : new Date().toISOString(),
    };
    saveReports(reports);

    // Optional enforcement against reported player
    const applyUserStatus = req.body?.applyUserStatus as
      | PlatformUserStatus
      | undefined;
    if (
      applyUserStatus &&
      (applyUserStatus === 'muted' || applyUserStatus === 'banned')
    ) {
      const targetId = reports[idx].targetPlayerId;
      const users = loadUsers();
      const uIdx = users.findIndex((u) => u.id === targetId);
      if (uIdx !== -1) {
        users[uIdx] = { ...users[uIdx], status: applyUserStatus };
        saveUsers(users);
      } else {
        const now = new Date().toISOString();
        users.unshift({
          id: targetId,
          name: reports[idx].targetPlayerName,
          role: 'player',
          status: applyUserStatus,
          roomsJoined: 1,
          createdAt: now,
          lastSeenAt: now,
        });
        saveUsers(users);
      }
      if (applyUserStatus === 'banned') {
        for (const room of rooms.values()) {
          if (room.players.has(targetId)) {
            removePlayerFromRoom(room, targetId, {
              kickedMessage: '您因违规举报处理被管理员封禁，已自动退出房间',
              systemNote: `${reports[idx].targetPlayerName} 已被管理员封禁并移出房间。`,
            });
          }
        }
      }
    }

    res.json({ report: reports[idx] });
  });

  // Admin Settings & Password API
  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    res.json({ settings: loadSettings(), envManaged: Boolean(getEnvAdminPassword()) });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const current = loadSettings();
    const next: PlatformSettings = {
      platformName:
        String(req.body?.platformName ?? current.platformName).trim().slice(0, 24) ||
        '谜局',
      allowPublicRoomCreation:
        req.body?.allowPublicRoomCreation !== undefined
          ? Boolean(req.body.allowPublicRoomCreation)
          : current.allowPublicRoomCreation,
      allowVoiceChat:
        req.body?.allowVoiceChat !== undefined
          ? Boolean(req.body.allowVoiceChat)
          : current.allowVoiceChat,
      maxRoomsLimit: Math.max(
        1,
        Math.min(
          500,
          Math.floor(Number(req.body?.maxRoomsLimit) || current.maxRoomsLimit)
        )
      ),
      announcementText: String(req.body?.announcementText ?? '')
        .trim()
        .slice(0, 300),
    };
    saveSettings(next);
    res.json({ settings: next });
  });

  app.post('/api/admin/password', requireAdmin, (req, res) => {
    if (getEnvAdminPassword()) {
      res.status(409).json({ error: '管理员密码由环境变量管理，无法在后台直接修改' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '').trim();
    if (!verifyAdminPassword(currentPassword)) {
      res.status(401).json({ error: '当前管理员密码不正确' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: '新密码长度至少为 6 位' });
      return;
    }
    const cred = hashSecret(newPassword);
    writeJsonFile(ADMIN_FILE, cred);
    res.json({ ok: true });
  });

  // Admin Rooms Management API
  app.get('/api/admin/rooms', requireAdmin, (_req, res) => {
    const list = Array.from(rooms.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toAdminRoomDetail);
    res.json({ rooms: list });
  });

  app.post('/api/admin/rooms/:id/phase', requireAdmin, (req, res) => {
    const room = rooms.get(req.params.id);
    if (!room) {
      res.status(404).json({ error: '房间不存在或已关闭' });
      return;
    }
    const nextPhase = String(req.body?.phase ?? '') as GamePhase;
    if (!applyRoomPhaseChange(room, nextPhase, { allowAny: true })) {
      res.status(400).json({ error: '无效的游戏阶段' });
      return;
    }
    res.json({ room: toAdminRoomDetail(room) });
  });

  app.post('/api/admin/rooms/:id/reset', requireAdmin, (req, res) => {
    const room = rooms.get(req.params.id);
    if (!room) {
      res.status(404).json({ error: '房间不存在或已关闭' });
      return;
    }
    resetRoomInstance(room, '管理员');
    res.json({ room: toAdminRoomDetail(room) });
  });

  app.delete('/api/admin/rooms/:id', requireAdmin, (req, res) => {
    const ok = closeRoomInstance(req.params.id, '管理员已关闭该房间');
    if (!ok) {
      res.status(404).json({ error: '房间不存在或已关闭' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete(
    '/api/admin/rooms/:id/players/:playerId',
    requireAdmin,
    (req, res) => {
      const room = rooms.get(req.params.id);
      if (!room) {
        res.status(404).json({ error: '房间不存在或已关闭' });
        return;
      }
      const target = room.players.get(req.params.playerId);
      if (!target) {
        res.status(404).json({ error: '玩家不在该房间内' });
        return;
      }
      removePlayerFromRoom(room, target.id, {
        kickedMessage: '你已被管理员移出该房间',
        systemNote: `${target.name} 已被管理员移出房间。`,
      });
      const updatedRoom = rooms.get(req.params.id);
      res.json({
        room: updatedRoom ? toAdminRoomDetail(updatedRoom) : null,
        closed: !updatedRoom,
      });
    }
  );

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const heartbeatClients = new WeakMap<WebSocket, boolean>();
  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (heartbeatClients.get(client) === false) {
        client.terminate();
        continue;
      }
      heartbeatClients.set(client, false);
      try {
        client.ping();
      } catch {
        // ignore ping failure
      }
    }
  }, 25_000);
  wsHeartbeatTimer.unref?.();

  wss.on('connection', (ws) => {
    heartbeatClients.set(ws, true);
    ws.on('pong', () => {
      heartbeatClients.set(ws, true);
    });

    ws.on('message', (raw) => {
      heartbeatClients.set(ws, true);
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg?.type ?? '');
      const payload = msg?.payload ?? {};

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'room:join') {
        const roomId = String(payload.roomId ?? '');
        const code = String(payload.code ?? '').trim().toUpperCase();
        const playerId = String(payload.playerId ?? '').trim();
        const playerName = String(payload.playerName ?? '').trim() || '神秘侦探';
        const password = String(payload.password ?? '').trim();

        const room = roomId
          ? rooms.get(roomId)
          : Array.from(rooms.values()).find((r) => r.code === code);

        if (!room) {
          sendJson(ws, { type: 'room:error', message: '房间不存在或已解散' });
          return;
        }
        const asSpectator = Boolean(payload.asSpectator);

        if (!room.players.has(playerId) && room.phase !== 'lobby') {
          sendJson(ws, {
            type: 'room:error',
            message: '该房间游戏正在进行中，无法进入',
          });
          return;
        }
        if (
          room.password &&
          !room.players.has(playerId) &&
          room.password !== password
        ) {
          sendJson(ws, { type: 'room:error', message: '房间密码不正确' });
          return;
        }
        if (
          !room.players.has(playerId) &&
          !asSpectator &&
          getActiveParticipants(room).length >= room.script.maxPlayers
        ) {
          sendJson(ws, {
            type: 'room:error',
            message: '房间人数已满（可勾选旁观模式加入）',
          });
          return;
        }

        const existingAccount = getUserById(playerId);
        if (existingAccount?.status === 'banned') {
          sendJson(ws, {
            type: 'room:error',
            message: '您的账号已被管理员封禁，无法加入房间',
          });
          return;
        }

        // Remove from previous room if any
        const prev = socketMeta.get(ws);
        if (prev && prev.roomId !== room.id) {
          socketMeta.delete(ws);
          const prevRoom = rooms.get(prev.roomId);
          if (prevRoom) {
            removePlayerFromRoom(prevRoom, prev.playerId);
          }
        }

        const sanitizeText = (val: unknown, maxLen: number) =>
          typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
        const sanitizeAvatar = (val: unknown): string | undefined => {
          if (typeof val !== 'string') return undefined;
          const trimmed = val.trim();
          if (!trimmed) return undefined;
          if (trimmed.length <= 32) return trimmed;
          if (
            trimmed.length <= 120_000 &&
            /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
          ) {
            return trimmed;
          }
          return undefined;
        };
        const avatar = sanitizeAvatar(payload.avatar);
        const bio = sanitizeText(payload.bio, 60);
        const totalGamesRaw = Number(payload.totalGames);
        const totalGames =
          Number.isFinite(totalGamesRaw) && totalGamesRaw >= 0
            ? Math.floor(totalGamesRaw)
            : 0;
        const winRateRaw = Number(payload.winRate);
        const winRate =
          Number.isFinite(winRateRaw) && winRateRaw >= 0
            ? Math.min(100, Math.round(winRateRaw))
            : 0;

        let player = room.players.get(playerId);
        if (!player) {
          upsertUserOnJoin(playerId, playerName, true);
          const isFirstRealHost =
            room.hostId === 'seed-open' || room.players.size === 0;
          if (isFirstRealHost) {
            room.hostId = playerId;
          }
          const isHost = room.hostId === playerId;
          const color = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
          player = {
            id: playerId,
            name: playerName,
            isHost,
            connected: true,
            characterId: null,
            ready: false,
            alive: true,
            apRemaining: asSpectator
              ? 0
              : room.script.apPerRound + getRoundBonusAp(room.script, room.round),
            muted: false,
            votedForCharacterId: null,
            hasVoted: false,
            color,
            isSpectator: asSpectator,
            ...(avatar ? { avatar } : {}),
            bio,
            totalGames,
            winRate,
          };
          room.players.set(playerId, player);
          if (!room.discoveredByPlayer.has(playerId)) {
            room.discoveredByPlayer.set(playerId, new Map());
          }
          if (!room.itemsByPlayer.has(playerId)) {
            room.itemsByPlayer.set(playerId, []);
          }
          if (!room.hiddenTagsByPlayer.has(playerId)) {
            room.hiddenTagsByPlayer.set(playerId, []);
          }
          if (!room.questionAnswersByPlayer.has(playerId)) {
            room.questionAnswersByPlayer.set(playerId, new Map());
          }
          pushSystemMessage(
            room,
            asSpectator
              ? `${player.name} 以旁观身份加入了房间。`
              : `${player.name} 加入了房间。`
          );
        } else {
          upsertUserOnJoin(playerId, playerName, false);
          player.name = playerName;
          player.connected = true;
          player.isHost = room.hostId === playerId;
          if (avatar !== undefined) player.avatar = avatar;
          if (payload.bio !== undefined) player.bio = bio;
          if (payload.totalGames !== undefined) player.totalGames = totalGames;
          if (payload.winRate !== undefined) player.winRate = winRate;
        }

        room.lastActiveAt = Date.now();

        if (!roomSockets.has(room.id)) {
          roomSockets.set(room.id, new Map());
        }
        roomSockets.get(room.id)!.set(playerId, ws);
        socketMeta.set(ws, { roomId: room.id, playerId });

        // Notify existing peers so WebRTC can establish audio links
        const peers = roomSockets.get(room.id)!;
        for (const [peerId, peerWs] of peers.entries()) {
          if (peerId !== playerId) {
            sendJson(peerWs, {
              type: 'rtc:peer-joined',
              payload: { peerId: playerId, peerName: player.name },
            });
          }
        }

        broadcastRoomState(room);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;
      room.lastActiveAt = Date.now();

      switch (type) {
        case 'room:leave': {
          removePlayerFromRoom(room, player.id);
          break;
        }

        case 'room:update-profile': {
          const nextName =
            typeof payload.playerName === 'string'
              ? payload.playerName.trim().slice(0, 16)
              : '';
          if (nextName) {
            player.name = nextName;
            upsertUserOnJoin(player.id, nextName, false);
          }
          if (typeof payload.avatar === 'string') {
            const trimmed = payload.avatar.trim();
            if (
              trimmed &&
              (trimmed.length <= 32 ||
                (trimmed.length <= 120_000 &&
                  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
                    trimmed
                  )))
            ) {
              player.avatar = trimmed;
            }
          }
          if (typeof payload.bio === 'string') {
            player.bio = payload.bio.trim().slice(0, 60);
          }
          if (payload.totalGames !== undefined) {
            const tg = Number(payload.totalGames);
            if (Number.isFinite(tg) && tg >= 0) {
              player.totalGames = Math.floor(tg);
            }
          }
          if (payload.winRate !== undefined) {
            const wr = Number(payload.winRate);
            if (Number.isFinite(wr) && wr >= 0) {
              player.winRate = Math.min(100, Math.round(wr));
            }
          }
          room.lastActiveAt = Date.now();
          broadcastRoomState(room);
          break;
        }

        case 'room:transfer-host': {
          if (room.hostId !== player.id) return;
          const targetPlayerId = String(payload.targetPlayerId ?? '').trim();
          if (!targetPlayerId || targetPlayerId === player.id) return;
          const targetPlayer = room.players.get(targetPlayerId);
          if (!targetPlayer) {
            sendJson(ws, { type: 'room:error', message: '目标成员不在当前房间内' });
            return;
          }
          room.hostId = targetPlayer.id;
          for (const p of room.players.values()) {
            p.isHost = p.id === targetPlayer.id;
          }
          pushSystemMessage(
            room,
            `房主 ${player.name} 已将房主权限转移给 ${targetPlayer.name}。`
          );
          sendJson(roomSockets.get(room.id)?.get(targetPlayer.id), {
            type: 'private:notice',
            message: `${player.name} 已将房主权限转移给你`,
          });
          broadcastRoomState(room);
          break;
        }

        case 'room:kick': {
          if (room.hostId !== player.id) return;
          const targetPlayerId = String(payload.targetPlayerId ?? '').trim();
          if (!targetPlayerId || targetPlayerId === player.id) return;
          const targetPlayer = room.players.get(targetPlayerId);
          if (!targetPlayer) {
            sendJson(ws, { type: 'room:error', message: '目标成员不在当前房间内' });
            return;
          }
          removePlayerFromRoom(room, targetPlayer.id, {
            kickedMessage: `你已被房主 ${player.name} 移出房间`,
            systemNote: `${targetPlayer.name} 已被房主移出房间。`,
          });
          break;
        }

        case 'room:close': {
          if (room.hostId !== player.id) return;
          const hasOtherConnected = Array.from(room.players.values()).some(
            (p) => p.id !== player.id && p.connected
          );
          if (hasOtherConnected) {
            removePlayerFromRoom(room, player.id, {
              kickedMessage: '你已离开房间，房主已自动顺位移交在线玩家',
              systemNote: `${player.name} 离开了房间。`,
            });
            break;
          }
          closeRoomInstance(room.id, `房主 ${player.name} 已关闭该房间`);
          break;
        }

        case 'room:toggle-spectator': {
          if (room.phase !== 'lobby') {
            sendJson(ws, {
              type: 'room:error',
              message: '仅可在候场阶段切换旁观状态',
            });
            return;
          }
          if (player.isSpectator) {
            if (getActiveParticipants(room).length >= room.script.maxPlayers) {
              sendJson(ws, {
                type: 'room:error',
                message: `当前剧本参与席位已满（${room.script.maxPlayers} 人），暂时无法取消旁观`,
              });
              return;
            }
            player.isSpectator = false;
            player.ready = false;
            player.apRemaining =
              room.script.apPerRound + getRoundBonusAp(room.script, 1);
            pushSystemMessage(room, `${player.name} 取消旁观，加入本局游戏。`);
          } else {
            player.isSpectator = true;
            player.characterId = null;
            player.ready = false;
            player.apRemaining = 0;
            pushSystemMessage(room, `${player.name} 切换为旁观模式。`);
          }
          if (!checkAndAutoAdvancePhase(room)) {
            broadcastRoomState(room);
          }
          break;
        }

        case 'room:toggle-ready': {
          if (player.isSpectator) {
            sendJson(ws, {
              type: 'room:error',
              message: '旁观玩家无需点击准备',
            });
            return;
          }
          if (
            room.phase !== 'lobby' &&
            room.phase !== 'reading' &&
            room.phase !== 'searching' &&
            room.phase !== 'discussion'
          ) {
            return;
          }
          player.ready = !player.ready;
          if (!checkAndAutoAdvancePhase(room)) {
            broadcastRoomState(room);
          }
          break;
        }

        case 'room:change-script': {
          if (room.hostId !== player.id) return;
          if (room.phase !== 'lobby') {
            sendJson(ws, {
              type: 'room:error',
              message: '仅在候场/选角阶段可替换剧本',
            });
            return;
          }
          const nextScriptId = String(payload.scriptId ?? '').trim();
          const nextScript = getScriptById(nextScriptId);
          if (!nextScript) {
            sendJson(ws, { type: 'room:error', message: '所选剧本不存在' });
            return;
          }
          if (nextScript.id === room.scriptId) {
            return;
          }
          const activeCount = getActiveParticipants(room).length;
          if (activeCount > nextScript.maxPlayers) {
            sendJson(ws, {
              type: 'room:error',
              message: `当前房间已有 ${activeCount} 名在局玩家，超出「${nextScript.title}」的人数上限（${nextScript.maxPlayers} 人）`,
            });
            return;
          }
          room.scriptId = nextScript.id;
          room.script = nextScript;
          room.round = 1;
          room.publicClues.clear();
          room.discoveredByPlayer.clear();
          room.itemsByPlayer.clear();
          room.hiddenTagsByPlayer.clear();
          room.questionAnswersByPlayer.clear();
          room.privateChatRequests.clear();
          room.privateSessions.clear();
          const round1Bonus = getRoundBonusAp(nextScript, 1);
          for (const p of room.players.values()) {
            p.characterId = null;
            p.ready = false;
            p.alive = true;
            p.apRemaining = nextScript.apPerRound + round1Bonus;
            p.votedForCharacterId = null;
            p.hasVoted = false;
            room.discoveredByPlayer.set(p.id, new Map());
            room.itemsByPlayer.set(p.id, []);
            room.hiddenTagsByPlayer.set(p.id, []);
            room.questionAnswersByPlayer.set(p.id, new Map());
          }
          pushSystemMessage(
            room,
            `房主将剧本替换为「${nextScript.title}」，请重新选择角色并点击准备。`
          );
          broadcastRoomState(room);
          break;
        }

        case 'room:set-assign-mode': {
          if (room.hostId !== player.id || room.phase !== 'lobby') return;
          room.assignMode = payload.mode === 'auto' ? 'auto' : 'manual';
          pushSystemMessage(
            room,
            `房主将角色分配模式切换为「${room.assignMode === 'auto' ? '自动随机分配' : '玩家自由选择'}」。`
          );
          broadcastRoomState(room);
          break;
        }

        case 'room:assign-role': {
          if (room.phase !== 'lobby') return;
          const targetPlayerId =
            room.hostId === player.id && payload.targetPlayerId
              ? String(payload.targetPlayerId)
              : player.id;
          const targetPlayer = room.players.get(targetPlayerId);
          if (!targetPlayer) return;
          if (targetPlayer.isSpectator) {
            sendJson(ws, {
              type: 'room:error',
              message: '旁观玩家不可认领角色',
            });
            return;
          }
          const characterId = payload.characterId
            ? String(payload.characterId)
            : null;
          if (characterId) {
            const validChar = room.script.characters.some(
              (c) => c.id === characterId
            );
            if (!validChar) return;
            // Release character if already taken by another player
            for (const other of room.players.values()) {
              if (other.id !== targetPlayer.id && other.characterId === characterId) {
                other.characterId = null;
              }
            }
          }
          targetPlayer.characterId = characterId;
          if (!characterId && room.assignMode === 'manual') {
            targetPlayer.ready = false;
          }
          broadcastRoomState(room);
          break;
        }

        case 'room:auto-assign': {
          if (room.hostId !== player.id || room.phase !== 'lobby') return;
          autoAssignRoles(room);
          resetAllPlayersReady(room);
          broadcastRoomState(room);
          break;
        }

        case 'room:remind-ready': {
          if (room.hostId !== player.id) return;
          if (
            room.phase !== 'lobby' &&
            room.phase !== 'reading' &&
            room.phase !== 'searching' &&
            room.phase !== 'discussion'
          ) {
            return;
          }
          const unready = getActiveParticipants(room).filter(
            (p) => p.connected && !p.ready
          );
          if (unready.length === 0) return;
          const names = unready.map((p) => p.name).join('、');
          pushSystemMessage(
            room,
            `房主提醒未准备玩家（${names}）尽快点击准备，全员准备后将自动进入下一环节。`
          );
          for (const target of unready) {
            sendJson(roomSockets.get(room.id)?.get(target.id), {
              type: 'private:notice',
              message: `房主提醒你尽快点击「准备」，大家正在等你推进下一环节`,
            });
          }
          broadcastRoomState(room);
          break;
        }

        case 'room:set-phase':
        case 'room:next-round': {
          sendJson(ws, {
            type: 'room:error',
            message: '环节由全员准备与投票自动推进，房主不可手动修改该阶段',
          });
          break;
        }

        case 'room:inspect-clue': {
          if (room.phase !== 'searching' && room.phase !== 'discussion') return;
          if (player.isSpectator) {
            sendJson(ws, {
              type: 'room:error',
              message: '旁观玩家不可进行搜证',
            });
            return;
          }
          const clueId = String(payload.clueId ?? '');
          const requestedPublic = Boolean(payload.makePublic);
          const submittedAnswer = String(payload.answer ?? '');
          let foundClue: ClueHotspot | null = null;
          let foundScene: ScriptDef['scenes'][number] | null = null;
          for (const sc of room.script.scenes) {
            if (sc.isMainScene) continue;
            const match = sc.clues.find((c) => c.id === clueId);
            if (match) {
              foundClue = match;
              foundScene = sc;
              break;
            }
          }
          if (!foundClue || !foundScene) return;

          if (
            foundScene.availableRound &&
            foundScene.availableRound > 0 &&
            room.round < foundScene.availableRound
          ) {
            sendJson(ws, {
              type: 'room:error',
              message: `该场景属于第 ${foundScene.availableRound} 轮搜证，当前尚未开放`,
            });
            return;
          }

          if (!room.discoveredByPlayer.has(player.id)) {
            room.discoveredByPlayer.set(player.id, new Map());
          }
          const myMap = room.discoveredByPlayer.get(player.id)!;
          if (myMap.has(clueId) || room.publicClues.has(clueId)) {
            // Already discovered - no double charge
            broadcastRoomState(room);
            return;
          }

          const claimedByOther = Array.from(
            room.discoveredByPlayer.values()
          ).some((pMap) => pMap.has(clueId));
          if (claimedByOther) {
            sendJson(ws, {
              type: 'room:error',
              message: '该线索已被其他玩家搜得，无法重复搜证（未扣除行动点）',
            });
            broadcastRoomState(room);
            return;
          }

          // Server-side restriction: player cannot obtain clues linked/restricted to their own character
          if (
            player.characterId &&
            foundClue.restrictedCharacterIds?.includes(player.characterId)
          ) {
            sendJson(ws, {
              type: 'room:error',
              message: '此线索与你的角色相关，你无法获取（未扣除行动点）',
            });
            return;
          }

          // Server-side verification for secret/conditional clues
          if (foundClue.isSecret) {
            const roleOk =
              !foundClue.requiredCharacterId ||
              player.characterId === foundClue.requiredCharacterId;
            const clueOk =
              !foundClue.requiredClueId ||
              myMap.has(foundClue.requiredClueId) ||
              room.publicClues.has(foundClue.requiredClueId);
            if (!roleOk || !clueOk) {
              sendJson(ws, {
                type: 'room:error',
                message: foundClue.conditionHint
                  ? `未满足获取条件：${foundClue.conditionHint}`
                  : '这是秘密/特定线索，当前未满足获取条件',
              });
              return;
            }
          }

          // Server-side verification for encrypted clues
          if (foundClue.isEncrypted && foundClue.encryptAnswer) {
            if (!submittedAnswer.trim()) {
              sendJson(ws, {
                type: 'room:error',
                message: foundClue.encryptHint
                  ? `该线索已加密，请输入密码/答案（提示：${foundClue.encryptHint}）`
                  : '该线索已加密，请输入正确的密码或答案后解锁',
              });
              return;
            }
            if (!safeEqualStringNormalized(submittedAnswer, foundClue.encryptAnswer)) {
              sendJson(ws, {
                type: 'room:error',
                message: '密码或答案不正确，无法解锁该线索（未扣除行动点）',
              });
              return;
            }
          }

          if (player.apRemaining < foundClue.cost) {
            sendJson(ws, { type: 'room:error', message: '行动点不足，无法继续搜证' });
            return;
          }

          const effectivePublic = Boolean(foundClue.forcePublic) || requestedPublic;
          player.apRemaining -= foundClue.cost;
          recordClueDiscoveredStat();
          const record: DiscoveredClue = {
            clue: foundClue,
            sceneName: foundScene.name,
            discoveredByPlayerId: player.id,
            discoveredByName: player.name,
            discoveredAt: formatNowTime(),
            isPublic: effectivePublic,
            deepUnlocked: false,
          };
          myMap.set(clueId, record);
          if (effectivePublic) {
            room.publicClues.set(clueId, record);
            pushSystemMessage(
              room,
              `${player.name} 在「${foundScene.name}」发现了线索「${foundClue.title}」${
                foundClue.forcePublic ? '（强制公开至线索墙）' : '并公开至线索墙'
              }。`
            );
          }

          // Grant retained special item if clue is marked as special item
          if (foundClue.isSpecialItem) {
            if (!room.itemsByPlayer.has(player.id)) {
              room.itemsByPlayer.set(player.id, []);
            }
            const cfg = resolveClueItemConfig(room.script, foundClue);
            const itemList = room.itemsByPlayer.get(player.id)!;
            if (!itemList.some((it) => it.clueId === foundClue!.id)) {
              itemList.push({
                id: crypto.randomUUID(),
                clueId: foundClue.id,
                name: cfg.name,
                effectLabel: cfg.effectLabel,
                ...(cfg.description ? { description: cfg.description } : {}),
                usablePhases: cfg.usablePhases,
                canTargetSelf: cfg.canTargetSelf,
                used: false,
              });
              sendJson(ws, {
                type: 'private:notice',
                message: `获得特殊道具「${cfg.name}」，可在「我的剧本 → 我的道具」中保留并在指定阶段使用`,
              });
            }
          }

          broadcastRoomState(room);
          break;
        }

        case 'room:use-item': {
          if (player.isSpectator) return;
          const itemId = String(payload.itemId ?? '');
          const targetPlayerId = String(payload.targetPlayerId ?? '');
          const myItems = room.itemsByPlayer.get(player.id) ?? [];
          const item = myItems.find((it) => it.id === itemId);
          if (!item) {
            sendJson(ws, { type: 'room:error', message: '未找到该特殊道具' });
            return;
          }
          if (item.used) {
            sendJson(ws, { type: 'room:error', message: '该道具已经使用过了' });
            return;
          }
          if (!item.usablePhases.includes(room.phase)) {
            sendJson(ws, {
              type: 'room:error',
              message: '当前阶段不可使用该道具',
            });
            return;
          }
          const target = room.players.get(targetPlayerId);
          if (!target || target.isSpectator) {
            sendJson(ws, { type: 'room:error', message: '请选择有效的在局目标玩家' });
            return;
          }
          if (!item.canTargetSelf && target.id === player.id) {
            sendJson(ws, {
              type: 'room:error',
              message: '该道具不可对自己使用',
            });
            return;
          }

          item.used = true;
          item.usedOnPlayerName = target.name;
          if (!room.hiddenTagsByPlayer.has(target.id)) {
            room.hiddenTagsByPlayer.set(target.id, []);
          }
          room.hiddenTagsByPlayer.get(target.id)!.push({
            id: crypto.randomUUID(),
            label: formatHiddenStatusTagLabel(item.effectLabel),
            itemName: item.name,
            usedByPlayerId: player.id,
            usedByPlayerName: player.name,
            usedPhase: room.phase,
            usedRound: room.round,
          });
          // Strictly private confirmation — hidden tag is NOT revealed until review phase!
          sendRoomStateToPlayer(room, player.id);
          sendJson(ws, {
            type: 'private:notice',
            message: `已对 ${target.name} 成功使用道具「${item.name}」（隐藏状态标签将在真相复盘时揭晓）`,
          });
          break;
        }

        case 'room:unlock-deep': {
          const clueId = String(payload.clueId ?? '');
          const myMap = room.discoveredByPlayer.get(player.id);
          const pubRecord = room.publicClues.get(clueId);
          const record = myMap?.get(clueId) ?? pubRecord;
          if (!record || !record.clue.isDeep || record.deepUnlocked) return;
          const deepCost = record.clue.deepCost ?? 1;
          if (player.apRemaining < deepCost) {
            sendJson(ws, { type: 'room:error', message: '行动点不足，无法深入调查' });
            return;
          }
          player.apRemaining -= deepCost;
          record.deepUnlocked = true;
          if (myMap?.has(clueId)) {
            myMap.get(clueId)!.deepUnlocked = true;
          }
          if (room.publicClues.has(clueId)) {
            room.publicClues.get(clueId)!.deepUnlocked = true;
          }
          pushSystemMessage(
            room,
            `${player.name} 对线索「${record.clue.title}」完成了深入调查。`
          );
          broadcastRoomState(room);
          break;
        }

        case 'room:share-clue': {
          const clueId = String(payload.clueId ?? '');
          const myMap = room.discoveredByPlayer.get(player.id);
          const record = myMap?.get(clueId);
          if (!record) return;
          record.isPublic = true;
          room.publicClues.set(clueId, { ...record, isPublic: true });
          pushSystemMessage(
            room,
            `${player.name} 公开了私密线索「${record.clue.title}」。`
          );
          broadcastRoomState(room);
          break;
        }

        case 'room:save-answers': {
          if (player.isSpectator) return;
          if (room.phase !== 'voting' && room.phase !== 'discussion') return;
          const answers = payload.answers;
          if (!answers || typeof answers !== 'object') return;
          if (!room.questionAnswersByPlayer.has(player.id)) {
            room.questionAnswersByPlayer.set(player.id, new Map());
          }
          const ansMap = room.questionAnswersByPlayer.get(player.id)!;
          for (const q of room.script.reviewQuestions ?? []) {
            if (typeof answers[q.id] === 'string') {
              ansMap.set(q.id, answers[q.id].trim().slice(0, 200));
            }
          }
          sendRoomStateToPlayer(room, player.id);
          break;
        }

        case 'room:cast-vote': {
          if (player.isSpectator) return;
          if (room.phase !== 'voting') return;
          const characterId = String(payload.characterId ?? '');
          const valid = room.script.characters.some((c) => c.id === characterId);
          if (!valid) return;
          if (payload.answers && typeof payload.answers === 'object') {
            if (!room.questionAnswersByPlayer.has(player.id)) {
              room.questionAnswersByPlayer.set(player.id, new Map());
            }
            const ansMap = room.questionAnswersByPlayer.get(player.id)!;
            for (const q of room.script.reviewQuestions ?? []) {
              if (typeof payload.answers[q.id] === 'string') {
                ansMap.set(q.id, payload.answers[q.id].trim().slice(0, 200));
              }
            }
          }
          player.votedForCharacterId = characterId;
          player.hasVoted = true;
          const activeVoters = getActiveParticipants(room).filter(
            (p) => p.connected
          );
          const allVoted =
            activeVoters.length > 0 && activeVoters.every((p) => p.hasVoted);
          if (allVoted) {
            room.phase = 'review';
            recordGameCompletedStat();
            pushSystemMessage(room, '全员投票完成！揭晓真凶与真相时间线。');
          }
          broadcastRoomState(room);
          break;
        }

        case 'room:reset': {
          if (room.hostId !== player.id) return;
          resetRoomInstance(room, '房主');
          break;
        }

        case 'chat:send': {
          const account = getUserById(player.id);
          if (account?.status === 'muted') {
            sendJson(ws, {
              type: 'room:error',
              message: '您已被管理员禁言，暂时无法发送聊天消息',
            });
            return;
          }
          const text = String(payload.text ?? '').trim().slice(0, 500);
          if (!text) return;
          const char = room.script.characters.find(
            (c) => c.id === player.characterId
          );
          room.messages.push({
            id: crypto.randomUUID(),
            senderId: player.id,
            senderName: player.name,
            senderRole: char?.name,
            text,
            timestamp: formatNowTime(),
            type: 'chat',
          });
          if (room.messages.length > 200) {
            room.messages = room.messages.slice(-200);
          }
          broadcastRoomState(room);
          break;
        }

        case 'private:request': {
          if (player.isSpectator) {
            sendJson(ws, {
              type: 'room:error',
              message: '旁观玩家不可参与私聊',
            });
            return;
          }
          if (!isPrivateChatAllowedNow(room)) {
            sendJson(ws, {
              type: 'room:error',
              message:
                room.phase !== 'discussion'
                  ? '仅在自由讨论阶段可发起私聊'
                  : `第 ${room.round} 轮搜证禁止玩家私聊`,
            });
            return;
          }
          const targetPlayerId = String(payload.targetPlayerId ?? '');
          if (!targetPlayerId || targetPlayerId === player.id) return;
          const target = room.players.get(targetPlayerId);
          if (!target || !target.connected) {
            sendJson(ws, { type: 'room:error', message: '对方当前不在线' });
            return;
          }
          if (target.isSpectator) {
            sendJson(ws, {
              type: 'room:error',
              message: '不可与旁观玩家进行私聊',
            });
            return;
          }
          // Check if active session already exists
          const existingSession = Array.from(room.privateSessions.values()).find(
            (s) =>
              (s.playerAId === player.id && s.playerBId === targetPlayerId) ||
              (s.playerAId === targetPlayerId && s.playerBId === player.id)
          );
          if (existingSession) {
            sendRoomStateToPlayer(room, player.id);
            return;
          }
          // Check duplicate pending request
          const existingReq = Array.from(room.privateChatRequests.values()).find(
            (r) =>
              r.status === 'pending' &&
              ((r.fromPlayerId === player.id && r.toPlayerId === targetPlayerId) ||
                (r.fromPlayerId === targetPlayerId && r.toPlayerId === player.id))
          );
          if (existingReq) {
            sendJson(ws, {
              type: 'room:error',
              message: '已存在待处理的私聊邀请',
            });
            return;
          }
          const reqItem: PrivateChatRequest = {
            id: crypto.randomUUID(),
            fromPlayerId: player.id,
            fromPlayerName: player.name,
            toPlayerId: target.id,
            toPlayerName: target.name,
            status: 'pending',
            createdAt: formatNowTime(),
          };
          room.privateChatRequests.set(reqItem.id, reqItem);
          sendRoomStateToPlayer(room, player.id);
          sendRoomStateToPlayer(room, target.id);
          sendJson(roomSockets.get(room.id)?.get(target.id), {
            type: 'private:notice',
            message: `${player.name} 邀请你进行私聊，请在聊天室选择同意或拒绝`,
          });
          break;
        }

        case 'private:respond': {
          const requestId = String(payload.requestId ?? '');
          const accept = Boolean(payload.accept);
          const reqItem = room.privateChatRequests.get(requestId);
          if (
            !reqItem ||
            reqItem.toPlayerId !== player.id ||
            reqItem.status !== 'pending'
          ) {
            return;
          }
          room.privateChatRequests.delete(requestId);
          const fromWs = roomSockets.get(room.id)?.get(reqItem.fromPlayerId);
          if (!accept) {
            sendRoomStateToPlayer(room, player.id);
            sendRoomStateToPlayer(room, reqItem.fromPlayerId);
            sendJson(fromWs, {
              type: 'private:notice',
              message: `${player.name} 拒绝了你的私聊邀请`,
            });
            return;
          }
          if (!isPrivateChatAllowedNow(room)) {
            sendJson(ws, {
              type: 'room:error',
              message:
                room.phase !== 'discussion'
                  ? '当前阶段已关闭私聊功能'
                  : `第 ${room.round} 轮搜证禁止玩家私聊`,
            });
            sendRoomStateToPlayer(room, player.id);
            sendRoomStateToPlayer(room, reqItem.fromPlayerId);
            return;
          }
          const already = Array.from(room.privateSessions.values()).find(
            (s) =>
              (s.playerAId === reqItem.fromPlayerId && s.playerBId === player.id) ||
              (s.playerAId === player.id && s.playerBId === reqItem.fromPlayerId)
          );
          if (!already) {
            const session: InternalPrivateSession = {
              id: crypto.randomUUID(),
              playerAId: reqItem.fromPlayerId,
              playerBId: player.id,
              messages: [],
            };
            room.privateSessions.set(session.id, session);
          }
          sendRoomStateToPlayer(room, player.id);
          sendRoomStateToPlayer(room, reqItem.fromPlayerId);
          sendJson(fromWs, {
            type: 'private:notice',
            message: `${player.name} 同意了你的私聊邀请，可以开始私密沟通`,
          });
          break;
        }

        case 'private:send': {
          const account = getUserById(player.id);
          if (account?.status === 'muted') {
            sendJson(ws, {
              type: 'room:error',
              message: '您已被管理员禁言，暂时无法发送私聊消息',
            });
            return;
          }
          if (!isPrivateChatAllowedNow(room)) {
            sendJson(ws, {
              type: 'room:error',
              message:
                room.phase !== 'discussion'
                  ? '当前阶段不允许发送私聊消息'
                  : `第 ${room.round} 轮搜证禁止玩家私聊`,
            });
            return;
          }
          const sessionId = String(payload.sessionId ?? '');
          const text = String(payload.text ?? '').trim().slice(0, 500);
          if (!sessionId || !text) return;
          const session = room.privateSessions.get(sessionId);
          if (
            !session ||
            (session.playerAId !== player.id && session.playerBId !== player.id)
          ) {
            return;
          }
          session.messages.push({
            id: crypto.randomUUID(),
            senderId: player.id,
            senderName: player.name,
            text,
            timestamp: formatNowTime(),
          });
          if (session.messages.length > 200) {
            session.messages = session.messages.slice(-200);
          }
          // Deliver ONLY to the two participants — never broadcast to room
          sendRoomStateToPlayer(room, session.playerAId);
          sendRoomStateToPlayer(room, session.playerBId);
          break;
        }

        case 'private:close': {
          const sessionId = String(payload.sessionId ?? '');
          const session = room.privateSessions.get(sessionId);
          if (
            !session ||
            (session.playerAId !== player.id && session.playerBId !== player.id)
          ) {
            return;
          }
          room.privateSessions.delete(sessionId);
          const peerId =
            session.playerAId === player.id ? session.playerBId : session.playerAId;
          sendRoomStateToPlayer(room, player.id);
          sendRoomStateToPlayer(room, peerId);
          sendJson(roomSockets.get(room.id)?.get(peerId), {
            type: 'private:notice',
            message: `${player.name} 已结束私聊会话`,
          });
          break;
        }

        case 'rtc:mute-state': {
          player.muted = Boolean(payload.muted);
          broadcastRoomState(room);
          break;
        }

        case 'rtc:offer':
        case 'rtc:answer':
        case 'rtc:ice': {
          const targetId = String(payload.targetPlayerId ?? '');
          const targetWs = roomSockets.get(room.id)?.get(targetId);
          sendJson(targetWs, {
            type,
            payload: {
              fromPlayerId: player.id,
              data: payload.data,
            },
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      socketMeta.delete(ws);
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const sockets = roomSockets.get(meta.roomId);
      if (sockets?.get(meta.playerId) === ws) {
        sockets.delete(meta.playerId);
      }
      const player = room.players.get(meta.playerId);
      if (player) {
        player.connected = false;
        room.lastActiveAt = Date.now();
        const hasConnected = Array.from(room.players.values()).some(
          (p) => p.connected
        );
        broadcastRoomState(room);
        setTimeout(() => {
          const currentRoom = rooms.get(room.id);
          if (!currentRoom) return;
          const currentPlayer = currentRoom.players.get(meta.playerId);
          if (currentPlayer?.connected) return;
          if (currentRoom.phase === 'voting') {
            const activeVoters = getActiveParticipants(currentRoom).filter(
              (p) => p.connected
            );
            if (activeVoters.length > 0 && activeVoters.every((p) => p.hasVoted)) {
              currentRoom.phase = 'review';
              recordGameCompletedStat();
              pushSystemMessage(
                currentRoom,
                '剩余在线玩家均已完成投票！揭晓真凶与真相时间线。'
              );
              broadcastRoomState(currentRoom);
              return;
            }
          }
          checkAndAutoAdvancePhase(currentRoom);
        }, 4000);
        if (room.hostId === player.id && hasConnected) {
          const disconnectedHostId = player.id;
          setTimeout(() => {
            const currentRoom = rooms.get(room.id);
            if (!currentRoom || currentRoom.hostId !== disconnectedHostId) return;
            const hostPlayer = currentRoom.players.get(disconnectedHostId);
            if (hostPlayer?.connected) return;
            const candidates = Array.from(currentRoom.players.values()).filter(
              (p) => p.id !== disconnectedHostId && p.connected
            );
            const nextHost =
              candidates.find((p) => !p.isSpectator) ?? candidates[0];
            if (!nextHost) return;
            currentRoom.hostId = nextHost.id;
            for (const p of currentRoom.players.values()) {
              p.isHost = p.id === nextHost.id;
            }
            pushSystemMessage(
              currentRoom,
              `原房主已离线，${nextHost.name} 自动成为新房主。`
            );
            sendJson(roomSockets.get(currentRoom.id)?.get(nextHost.id), {
              type: 'private:notice',
              message: '原房主已离开房间，你已成为新房主',
            });
            broadcastRoomState(currentRoom);
          }, 2500);
        }
      }
    });
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Miju Jubensha server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
