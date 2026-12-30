export type DifficultyLevel = '新手' | '进阶' | '硬核';
export type GamePhase =
  | 'lobby'
  | 'reading'
  | 'searching'
  | 'discussion'
  | 'voting'
  | 'review';

export type AssignMode = 'auto' | 'manual';
export type ClueCategory = '物证' | '文书' | '目击' | '机关' | '人物';

export interface TimelineEntry {
  time: string;
  event: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  gender: string;
  age: number;
  avatarColor: string;
  avatarUrl?: string;
  publicBio: string;
  secretStory: string;
  tasks: string[];
  timeline: TimelineEntry[];
  isMurderer: boolean;
}

export interface ScenePortal {
  id: string;
  targetSceneId: string;
  label: string;
  x: number; // 0-100 percentage on main scene map
  y: number; // 0-100 percentage on main scene map
}

export interface SpecialItemDef {
  id: string;
  name: string;
  effectLabel: string;
  description?: string;
  usablePhases: GamePhase[];
  canTargetSelf?: boolean;
}

export interface ReviewQuestionDef {
  id: string;
  prompt: string;
  answer: string;
  hint?: string;
  points?: number;
}

export interface ClueHotspot {
  id: string;
  sceneId: string;
  title: string;
  category: ClueCategory;
  x: number; // 0-100 percentage on scene
  y: number; // 0-100 percentage on scene
  cost: number; // AP cost
  summary: string;
  detail: string;
  imageUrl?: string;
  isDeep: boolean;
  deepText?: string;
  deepCost?: number;
  linkedCharacterId?: string;
  restrictedCharacterIds?: string[];
  forcePublic?: boolean;
  isSecret?: boolean;
  requiredCharacterId?: string;
  requiredClueId?: string;
  conditionHint?: string;
  isEncrypted?: boolean;
  encryptHint?: string;
  encryptAnswer?: string;
  isSpecialItem?: boolean;
  itemTemplateId?: string;
  itemName?: string;
  itemEffectLabel?: string;
  itemDescription?: string;
  itemUsablePhases?: GamePhase[];
  itemCanTargetSelf?: boolean;
}

export interface SceneDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  ambientTone: 'warm' | 'cold' | 'candle' | 'rain';
  isMainScene?: boolean;
  availableRound?: number; // 0 or undefined = all rounds; 1..N = specific round
  portals?: ScenePortal[];
  clues: ClueHotspot[];
}

export interface RoundBonusApEntry {
  round: number;
  amount: number;
}

export type EndingConditionType =
  | 'murderer_caught'
  | 'murderer_escaped'
  | 'vote_character'
  | 'character_accused'
  | 'character_alive'
  | 'character_dead'
  | 'correct_votes_min'
  | 'answer_question_correct';

export interface EndingCondition {
  type: EndingConditionType;
  characterId?: string;
  minCount?: number;
  questionId?: string;
}

export interface EndingDef {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  conditions: EndingCondition[];
}

export interface ScriptDef {
  id: string;
  title: string;
  subtitle: string;
  genre: string;
  difficulty: DifficultyLevel;
  duration: string;
  minPlayers: number;
  maxPlayers: number;
  coverUrl: string;
  synopsis: string;
  victimName: string;
  victimSummary: string;
  settingEra: string;
  apPerRound: number;
  totalRounds: number;
  roundBonusAp?: RoundBonusApEntry[];
  carryOverAp?: boolean;
  privateChatDisabledRounds?: number[];
  enableSpecialItems?: boolean;
  specialItems?: SpecialItemDef[];
  reviewQuestions?: ReviewQuestionDef[];
  characters: CharacterDef[];
  scenes: SceneDef[];
  truthSummary: string;
  motiveDetail: string;
  methodDetail: string;
  truthTimeline: TimelineEntry[];
  endings?: EndingDef[];
  updatedAt: string;
  isCustom?: boolean;
}

export interface ScriptSummary {
  id: string;
  title: string;
  subtitle: string;
  genre: string;
  difficulty: DifficultyLevel;
  duration: string;
  minPlayers: number;
  maxPlayers: number;
  coverUrl: string;
  synopsis: string;
  settingEra: string;
  sceneCount: number;
  clueCount: number;
  isCustom?: boolean;
  updatedAt: string;
}

export interface HiddenStatusTag {
  id: string;
  label: string;
  itemName: string;
  usedByPlayerId: string;
  usedByPlayerName: string;
  usedPhase: GamePhase;
  usedRound: number;
}

export interface OwnedSpecialItem {
  id: string;
  clueId: string;
  name: string;
  effectLabel: string;
  description?: string;
  usablePhases: GamePhase[];
  canTargetSelf: boolean;
  used: boolean;
  usedOnPlayerName?: string;
}

export interface PlayedScriptRecord {
  scriptId: string;
  scriptTitle: string;
  roleName: string;
  result: string;
  playedAt: string;
  won?: boolean;
  isMvp?: boolean;
  voteCorrect?: boolean;
  isMurderer?: boolean;
  completedTasks?: number;
  totalTasks?: number;
  settlementKey?: string;
}

export interface ProfileStats {
  totalGames: number;
  wins: number;
  mvpCount: number;
  correctVotes: number;
  completedTasks: number;
  totalTasks: number;
}

export interface UserProfile {
  playerId: string;
  nickname: string;
  avatar: string;
  bio: string;
  stats: ProfileStats;
  playedScripts: PlayedScriptRecord[];
  settledKeys: string[];
}

export interface PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  characterId: string | null;
  ready: boolean;
  alive: boolean;
  apRemaining: number;
  muted: boolean;
  votedForCharacterId: string | null;
  hasVoted: boolean;
  color: string;
  isSpectator?: boolean;
  hiddenTags?: HiddenStatusTag[];
  avatar?: string;
  bio?: string;
  totalGames?: number;
  winRate?: number;
}

export interface DiscoveredClue {
  clue: ClueHotspot;
  sceneName: string;
  discoveredByPlayerId: string;
  discoveredByName: string;
  discoveredAt: string;
  isPublic: boolean;
  deepUnlocked: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  text: string;
  timestamp: string;
  type: 'chat' | 'system';
}

export interface PrivateChatRequest {
  id: string;
  fromPlayerId: string;
  fromPlayerName: string;
  toPlayerId: string;
  toPlayerName: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface PrivateMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

export interface PrivateChatSession {
  id: string;
  peerId: string;
  peerName: string;
  peerRole?: string;
  peerColor?: string;
  messages: PrivateMessage[];
}

export interface VoteResultItem {
  characterId: string;
  characterName: string;
  votes: number;
  voters: { playerId: string; playerName: string }[];
  isMurderer: boolean;
}

export interface TriggeredEnding {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  matchedLabels: string[];
}

export interface PlayerScoreSummary {
  playerId: string;
  playerName: string;
  characterId: string | null;
  characterName: string | null;
  voteCorrect: boolean;
  votePoints: number;
  questionCorrectCount: number;
  questionPoints: number;
  totalPoints: number;
}

export interface ReviewQuestionResult {
  id: string;
  prompt: string;
  answer: string;
  points: number;
  correctPlayers: { playerId: string; playerName: string }[];
}

export interface RoomReviewData {
  murdererCharacterIds: string[];
  murderers: Array<{
    id: string;
    name: string;
    title: string;
    avatarColor: string;
    avatarUrl?: string;
  }>;
  voteResults: VoteResultItem[];
  correctVoters: { playerId: string; playerName: string }[];
  truthSummary: string;
  motiveDetail: string;
  methodDetail: string;
  truthTimeline: TimelineEntry[];
  triggeredEndings: TriggeredEnding[];
  questionResults: ReviewQuestionResult[];
  playerScores: PlayerScoreSummary[];
  playerHiddenTags: Array<{
    playerId: string;
    playerName: string;
    characterName: string | null;
    tags: HiddenStatusTag[];
  }>;
}

export interface RoomSnapshot {
  id: string;
  code: string;
  name: string;
  scriptId: string;
  scriptTitle: string;
  scriptCoverUrl: string;
  scriptGenre: string;
  scriptDifficulty: DifficultyLevel;
  scriptDuration: string;
  scriptMaxPlayers: number;
  scriptMinPlayers: number;
  assignMode: AssignMode;
  phase: GamePhase;
  round: number;
  totalRounds: number;
  apPerRound: number;
  roundBonusAp: RoundBonusApEntry[];
  carryOverAp: boolean;
  privateChatDisabledRounds: number[];
  enableSpecialItems: boolean;
  hostId: string;
  hasPassword: boolean;
  players: PlayerState[];
  // Character public cards (secret fields omitted for non-self viewers)
  characters: Array<{
    id: string;
    name: string;
    title: string;
    gender: string;
    age: number;
    avatarColor: string;
    avatarUrl?: string;
    publicBio: string;
  }>;
  myCharacter: CharacterDef | null;
  myItems: OwnedSpecialItem[];
  reviewQuestions: Array<{
    id: string;
    prompt: string;
    hint?: string;
    points: number;
  }>;
  myQuestionAnswers: Record<string, string>;
  scenes: Array<{
    id: string;
    name: string;
    subtitle: string;
    description: string;
    imageUrl: string;
    ambientTone: 'warm' | 'cold' | 'candle' | 'rain';
    isMainScene?: boolean;
    availableRound?: number;
    portals?: ScenePortal[];
    hotspots: Array<{
      id: string;
      sceneId: string;
      x: number;
      y: number;
      cost: number;
      category: ClueCategory;
      titleHint: string;
      summary?: string;
      discoveredByMe: boolean;
      discoveredPublic: boolean;
      discoveredByOther?: boolean;
      isDeep: boolean;
      deepUnlockedByMe: boolean;
      deepCost?: number;
      forcePublic?: boolean;
      isSecret?: boolean;
      conditionHint?: string;
      isEncrypted?: boolean;
      encryptHint?: string;
      restrictedFromMe?: boolean;
      isSpecialItem?: boolean;
      itemName?: string;
    }>;
  }>;
  publicClues: DiscoveredClue[];
  myPrivateClues: DiscoveredClue[];
  messages: ChatMessage[];
  privateChat: {
    incomingRequests: PrivateChatRequest[];
    outgoingRequests: PrivateChatRequest[];
    sessions: PrivateChatSession[];
  };
  victimName: string;
  victimSummary: string;
  votedCount: number;
  review: RoomReviewData | null;
  phaseDeadline?: number | null;
  createdAt: string;
}

export interface RoomListing {
  id: string;
  code: string;
  name: string;
  scriptId: string;
  scriptTitle: string;
  scriptCoverUrl: string;
  scriptGenre: string;
  scriptDifficulty: DifficultyLevel;
  phase: GamePhase;
  playerCount: number;
  maxPlayers: number;
  hasPassword: boolean;
  assignMode: AssignMode;
}

export interface AdminRoomDetail extends RoomListing {
  round: number;
  totalRounds: number;
  hostId: string;
  createdAt: string;
  players: Array<{
    id: string;
    name: string;
    isHost: boolean;
    connected: boolean;
    characterName: string | null;
    ready: boolean;
    hasVoted: boolean;
    isSpectator?: boolean;
  }>;
}

export type PlatformUserRole = 'player' | 'dm' | 'vip';
export type PlatformUserStatus = 'active' | 'muted' | 'banned';

export interface PlatformUser {
  id: string;
  name: string;
  role: PlatformUserRole;
  status: PlatformUserStatus;
  roomsJoined: number;
  note?: string;
  createdAt: string;
  lastSeenAt: string;
}

export type AdminOrderStatus = 'paid' | 'pending' | 'refunded';

export interface AdminOrder {
  id: string;
  orderNo: string;
  playerId?: string;
  playerName: string;
  scriptId: string;
  scriptTitle: string;
  amount: number;
  status: AdminOrderStatus;
  paymentMethod: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReportStatus = 'pending' | 'resolved' | 'dismissed';

export interface PlayerReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetPlayerId: string;
  targetPlayerName: string;
  roomId?: string;
  roomCode?: string;
  reason: string;
  detail: string;
  status: ReportStatus;
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface PlatformSettings {
  platformName: string;
  allowPublicRoomCreation: boolean;
  allowVoiceChat: boolean;
  maxRoomsLimit: number;
  announcementText: string;
}

export interface PlatformStatsOverview {
  totalScripts: number;
  customScripts: number;
  totalClues: number;
  activeRooms: number;
  onlinePlayers: number;
  totalUsers: number;
  mutedOrBannedUsers: number;
  totalOrders: number;
  paidRevenue: number;
  pendingReports: number;
  totalReports: number;
  gamesCreated: number;
  gamesCompleted: number;
  cluesDiscovered: number;
  phaseDistribution: Array<{ phase: GamePhase; count: number }>;
  scriptStats: Array<{
    scriptId: string;
    title: string;
    genre: string;
    difficulty: DifficultyLevel;
    sceneCount: number;
    clueCount: number;
    activeRooms: number;
    playsCount: number;
  }>;
}

