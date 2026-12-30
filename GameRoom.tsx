import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronDown,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Globe,
  Home,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Package,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  DiscoveredClue,
  GamePhase,
  RoomSnapshot,
  ScriptSummary,
  UserProfile,
} from '../types/game';
import { PHASE_LABELS } from '../lib/assets';
import { playChime } from '../lib/audio';
import {
  computeReviewSettlementKey,
  type SettlementResult,
} from '../lib/profile';
import { SafeImage } from './SafeImage';
import { CharacterAvatar } from './CharacterAvatar';
import { ProfileAvatar } from './ProfileAvatar';
import { PublicProfileCard } from './PublicProfileCard';
import RichTextView from './RichTextView';

interface VoiceControls {
  micActive: boolean;
  muted: boolean;
  deafened: boolean;
  playbackBlocked?: boolean;
  voiceError: string | null;
  localLevel: number;
  remoteLevels: Record<string, number>;
  connectedPeers: string[];
  startMic: (otherPlayerIds?: string[]) => Promise<void>;
  stopMic: (silent?: boolean) => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  unlockAudioPlayback?: () => void;
}

interface GameRoomProps {
  room: RoomSnapshot;
  scripts: ScriptSummary[];
  selfId: string;
  profile: UserProfile;
  allowVoiceChat?: boolean;
  voice: VoiceControls;
  sendWs: (type: string, payload?: Record<string, unknown>) => void;
  onLeaveRoom: () => void;
  onOpenReplaceScript: () => void;
  onOpenProfile: (tab?: 'stats' | 'history') => void;
  onSettleReview: (room: RoomSnapshot) => SettlementResult | null;
  onUpdateSettlementTasks: (
    settlementKey: string,
    completedCount: number,
    totalTasks: number
  ) => void;
}


function AudioMeter({ level }: { level: number }) {
  const active = level > 0.08;
  return (
    <div
      className="flex h-3.5 items-end gap-[2px]"
      aria-label={active ? '正在发言' : '安静'}
    >
      {[0.35, 0.7, 1, 0.55].map((mult, idx) => {
        const h = active ? Math.max(20, Math.min(100, level * mult * 140)) : 18;
        return (
          <span
            key={idx}
            className={`w-[2.5px] rounded-sm transition-[height,opacity] duration-100 ${
              active ? 'bg-[#C8A25A] opacity-100' : 'bg-[#3D4457] opacity-60'
            }`}
            style={{ height: `${h}%` }}
          />
        );
      })}
    </div>
  );
}

export function GameRoom({
  room,
  scripts: _scripts,
  selfId,
  profile,
  allowVoiceChat = true,
  voice,
  sendWs,
  onLeaveRoom,
  onOpenReplaceScript,
  onOpenProfile,
  onSettleReview,
  onUpdateSettlementTasks,
}: GameRoomProps) {
  const me = room.players.find((p) => p.id === selfId) ?? null;
  const isHost = room.hostId === selfId;
  const isSpectator = Boolean(me?.isSpectator);
  const hasOtherConnectedPlayers = room.players.some(
    (p) => p.id !== selfId && p.connected
  );

  const mainScene = room.scenes.find((s) => s.isMainScene) ?? null;

  const [copied, setCopied] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [selectedProfilePlayerId, setSelectedProfilePlayerId] = useState<string | null>(null);
  const [settlementRecap, setSettlementRecap] = useState<SettlementResult | null>(null);
  const [checkedTaskIndices, setCheckedTaskIndices] = useState<number[]>([]);
  const lastSettledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (room.phase !== 'review' || !room.review) {
      lastSettledKeyRef.current = null;
      setSettlementRecap(null);
      setCheckedTaskIndices([]);
      return;
    }
    const key = computeReviewSettlementKey(room);
    if (lastSettledKeyRef.current === key) return;
    lastSettledKeyRef.current = key;
    const result = onSettleReview(room);
    if (result) {
      setSettlementRecap(result);
      if (result.completedTasks > 0) {
        setCheckedTaskIndices(
          Array.from({ length: result.completedTasks }, (_, idx) => idx)
        );
      } else {
        setCheckedTaskIndices([]);
      }
    }
  }, [room, onSettleReview]);

  const [reportTarget, setReportTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('语言违规');
  const [reportDetail, setReportDetail] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'players' | 'chat' | 'board'>('players');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileDrawerHeight, setMobileDrawerHeight] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('miju_mobile_drawer_h'));
      if (Number.isFinite(saved) && saved >= 160 && saved <= 640) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 280;
  });
  const [desktopSidebarWidth, setDesktopSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('miju_desktop_sidebar_w'));
      if (Number.isFinite(saved) && saved >= 280 && saved <= 760) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 390;
  });
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const [playTab, setPlayTab] = useState<'scene' | 'dossier'>('scene');
  const [activeSceneId, setActiveSceneId] = useState(
    mainScene?.id ?? room.scenes[0]?.id ?? ''
  );
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(
    null
  );
  const [encryptAnswerInput, setEncryptAnswerInput] = useState('');
  const [lockedSceneNotice, setLockedSceneNotice] = useState<string | null>(null);
  const [clueSearch, setClueSearch] = useState('');
  const [selectedVoteCharId, setSelectedVoteCharId] = useState<string | null>(
    me?.votedForCharacterId ?? null
  );
  const [chatText, setChatText] = useState('');
  const [privateChatText, setPrivateChatText] = useState('');
  const [activeChatChannel, setActiveChatChannel] = useState<'public' | string>('public');
  const [privateInviteOpen, setPrivateInviteOpen] = useState(false);
  const [previewClueImage, setPreviewClueImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [itemTargetMap, setItemTargetMap] = useState<Record<string, string>>({});
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, string>>(
    () => room.myQuestionAnswers ?? {}
  );

  useEffect(() => {
    setQuestionAnswers((prev) => ({
      ...(room.myQuestionAnswers ?? {}),
      ...prev,
    }));
  }, [room.myQuestionAnswers]);

  const prevPhaseRef = useRef<GamePhase>(room.phase);
  const prevPrivateCountRef = useRef(0);
  const autoVoiceRoomIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const privateEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!allowVoiceChat) return;
    if (autoVoiceRoomIdRef.current === room.id) return;
    autoVoiceRoomIdRef.current = room.id;
    if (!voice.micActive) {
      const others = room.players
        .filter((p) => p.id !== selfId && p.connected)
        .map((p) => p.id);
      void voice.startMic(others);
    }
  }, [allowVoiceChat, room.id, room.players, selfId, voice]);

  const incomingPrivateRequests = room.privateChat?.incomingRequests ?? [];
  const outgoingPrivateRequests = room.privateChat?.outgoingRequests ?? [];
  const privateSessions = room.privateChat?.sessions ?? [];
  const activePrivateSession =
    activeChatChannel !== 'public'
      ? privateSessions.find((s) => s.id === activeChatChannel) ?? null
      : null;

  // Sound effects & smart view switches on phase change
  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      if (room.phase === 'review') {
        playChime('reveal');
      } else {
        playChime('phase');
      }
      if (room.phase === 'searching') setPlayTab('scene');
      if (room.phase === 'reading') setPlayTab('dossier');
      prevPhaseRef.current = room.phase;
    }
  }, [room.phase]);

  useEffect(() => {
    if (!room.scenes.some((s) => s.id === activeSceneId)) {
      setActiveSceneId(mainScene?.id ?? room.scenes[0]?.id ?? '');
    }
  }, [room.scenes, activeSceneId, mainScene]);

  useEffect(() => {
    if (
      activeChatChannel !== 'public' &&
      !privateSessions.some((s) => s.id === activeChatChannel)
    ) {
      setActiveChatChannel('public');
    }
    // If a new private session just opened, switch channel if user is viewing chat
    if (privateSessions.length > prevPrivateCountRef.current && privateSessions.length > 0) {
      const newest = privateSessions[privateSessions.length - 1];
      setActiveChatChannel(newest.id);
    }
    prevPrivateCountRef.current = privateSessions.length;
  }, [privateSessions, activeChatChannel]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length, sidebarTab, activeChatChannel]);

  useEffect(() => {
    privateEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activePrivateSession?.messages.length, sidebarTab, activeChatChannel]);

  const activeScene = room.scenes.find((s) => s.id === activeSceneId) ?? room.scenes[0];
  const isPrivateChatDisabledThisRound = (
    room.privateChatDisabledRounds ?? []
  ).includes(room.round);
  const canPrivateChatNow =
    room.phase === 'discussion' && !isPrivateChatDisabledThisRound;
  const getPlayerAvatar = (playerId: string) => {
    if (playerId === selfId) return profile.avatar;
    return room.players.find((pl) => pl.id === playerId)?.avatar;
  };
  const privateEligiblePlayers = useMemo(
    () =>
      room.players.filter(
        (p) => p.id !== selfId && !p.isSpectator && p.connected
      ),
    [room.players, selfId]
  );
  useEffect(() => {
    if (!canPrivateChatNow || isSpectator) {
      setPrivateInviteOpen(false);
    }
  }, [canPrivateChatNow, isSpectator]);
  const activeParticipants = useMemo(
    () => room.players.filter((p) => !p.isSpectator),
    [room.players]
  );
  const connectedPlayers = useMemo(() => {
    const online = activeParticipants.filter((p) => p.connected);
    return online.length > 0 ? online : activeParticipants;
  }, [activeParticipants]);
  const readyCount = connectedPlayers.filter((p) => p.ready).length;
  const unreadyPlayers = connectedPlayers.filter((p) => !p.ready);
  const requiredRoleCount = Math.max(
    1,
    Math.min(room.scriptMaxPlayers, room.characters.length)
  );
  const assignedRoleCount = useMemo(
    () => new Set(activeParticipants.map((p) => p.characterId).filter(Boolean)).size,
    [activeParticipants]
  );
  const isLobbyRolesFull =
    assignedRoleCount >= requiredRoleCount &&
    connectedPlayers.length >= requiredRoleCount &&
    connectedPlayers.every((p) => Boolean(p.characterId));
  const supportsReadyProgression =
    room.phase === 'lobby' ||
    room.phase === 'reading' ||
    room.phase === 'searching' ||
    room.phase === 'discussion';

  const handleToggleReady = () => {
    if (room.phase === 'lobby' && !me?.ready && !isLobbyRolesFull) {
      return;
    }
    if (!me?.ready) {
      playChime('clue');
    }
    sendWs('room:toggle-ready');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporterId: selfId,
          reporterName: me?.name || '匿名玩家',
          targetPlayerId: reportTarget.id,
          targetPlayerName: reportTarget.name,
          roomId: room.id,
          roomCode: room.code,
          reason: reportReason,
          detail: reportDetail,
        }),
      });
      if (res.ok) {
        setReportTarget(null);
        setReportDetail('');
        setReportFeedback('举报已提交至管理员后台审核');
        setTimeout(() => setReportFeedback(null), 3000);
      }
    } finally {
      setReportSubmitting(false);
    }
  };

  const isSceneLocked = (sc: RoomSnapshot['scenes'][number]) =>
    Boolean(
      sc.availableRound &&
        sc.availableRound > 0 &&
        room.phase !== 'review' &&
        room.round < sc.availableRound
    );

  const navigateToScene = (sceneId: string) => {
    const target = room.scenes.find((s) => s.id === sceneId);
    if (!target) return;
    if (isSceneLocked(target)) {
      setLockedSceneNotice(
        `「${target.name}」属于第 ${target.availableRound} 轮搜证，当前第 ${room.round} 轮尚未解锁`
      );
      setTimeout(() => setLockedSceneNotice(null), 3200);
      return;
    }
    setLockedSceneNotice(null);
    setActiveSceneId(target.id);
    setSelectedHotspotId(null);
    setEncryptAnswerInput('');
  };

  const allKnownCluesMap = useMemo(() => {
    const map = new Map<string, DiscoveredClue>();
    room.myPrivateClues.forEach((d) => map.set(d.clue.id, d));
    room.publicClues.forEach((d) => map.set(d.clue.id, d));
    return map;
  }, [room.myPrivateClues, room.publicClues]);

  const selectedHotspot = activeScene?.hotspots.find(
    (h) => h.id === selectedHotspotId
  );
  const selectedDiscovered = selectedHotspot
    ? allKnownCluesMap.get(selectedHotspot.id)
    : undefined;

  const filteredPublicClues = useMemo(() => {
    const q = clueSearch.trim().toLowerCase();
    return room.publicClues.filter((item) => {
      if (
        q &&
        !item.clue.title.toLowerCase().includes(q) &&
        !item.clue.detail.toLowerCase().includes(q) &&
        !item.sceneName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [room.publicClues, clueSearch]);

  const copyInviteLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy input
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDrawerResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = mobileDrawerHeight;
    const minH = 160;
    const maxH = Math.max(260, Math.floor(window.innerHeight * 0.72));
    let latestHeight = startHeight;

    const onMove = (moveEvt: PointerEvent) => {
      const delta = startY - moveEvt.clientY;
      latestHeight = Math.max(
        minH,
        Math.min(maxH, Math.round(startHeight + delta))
      );
      setMobileDrawerHeight(latestHeight);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        localStorage.setItem('miju_mobile_drawer_h', String(latestHeight));
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSidebarResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = desktopSidebarWidth;
    const minW = 280;
    const maxW = Math.max(380, Math.min(760, Math.floor(window.innerWidth * 0.58)));
    let latestWidth = startWidth;
    setResizingSidebar(true);

    const onMove = (moveEvt: PointerEvent) => {
      const delta = startX - moveEvt.clientX;
      latestWidth = Math.max(
        minW,
        Math.min(maxW, Math.round(startWidth + delta))
      );
      setDesktopSidebarWidth(latestWidth);
    };

    const onUp = () => {
      setResizingSidebar(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        localStorage.setItem('miju_desktop_sidebar_w', String(latestWidth));
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    sendWs('chat:send', { text: trimmed });
    setChatText('');
  };

  const handleSendPrivateChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePrivateSession) return;
    const trimmed = privateChatText.trim();
    if (!trimmed) return;
    sendWs('private:send', {
      sessionId: activePrivateSession.id,
      text: trimmed,
    });
    setPrivateChatText('');
  };

  const readyButtonMeta = useMemo(() => {
    if (room.phase === 'lobby') {
      return {
        idle: '点击准备',
        active: '已准备',
        nextLabel: '阅读剧本',
        hint: `全员点击已准备后自动进入「阅读剧本」（${readyCount}/${connectedPlayers.length}）`,
      };
    }
    if (room.phase === 'reading') {
      return {
        idle: '准备进入搜证',
        active: '已准备',
        nextLabel: '现场搜证',
        hint: `全员准备完毕后自动解锁「现场搜证」（${readyCount}/${connectedPlayers.length}）`,
      };
    }
    if (room.phase === 'searching') {
      return {
        idle: '准备进入讨论',
        active: '已准备',
        nextLabel: '自由讨论',
        hint: `全员准备完毕后自动解锁「自由讨论」（${readyCount}/${connectedPlayers.length}）`,
      };
    }
    if (room.phase === 'discussion') {
      const nextLabel =
        room.round < room.totalRounds
          ? `第 ${room.round + 1} 轮搜证`
          : '指认投票';
      return {
        idle: `准备进入${nextLabel}`,
        active: '已准备',
        nextLabel,
        hint: `全员准备完毕后自动进入「${nextLabel}」（${readyCount}/${connectedPlayers.length}）`,
      };
    }
    return null;
  }, [room.phase, room.round, room.totalRounds, readyCount, connectedPlayers.length]);

  const renderHostAction = () => {
    if (!isHost) return null;
    if (room.phase === 'review') {
      return (
        <button
          onClick={() => sendWs('room:reset')}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] px-3.5 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          重置对局
        </button>
      );
    }
    return null;
  };

  return (
    <div
      className="flex min-h-dvh flex-col bg-[#0D0E12]"
      onPointerDownCapture={() => {
        if (voice.playbackBlocked) {
          voice.unlockAudioPlayback?.();
        }
      }}
    >
      {/* Room Header Strip */}
      <div className="border-b border-[#2A2F3D] bg-[#151820]">
        <div className="flex w-full flex-col gap-2.5 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
            <h1 className="truncate font-display text-lg font-semibold text-[#F2EDE4]">
              {room.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9EA2AE] tabular-nums">
              <span>
                第 {room.round}/{room.totalRounds} 轮
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#C8A25A]">{room.code}</span>
              <span aria-hidden="true">·</span>
              <button
                onClick={() => void copyInviteLink()}
                className="inline-flex items-center gap-1 text-[#C5C7CF] transition-colors hover:text-[#F2EDE4] whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#7CA88A]" />
                    已复制邀请链接
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    邀请好友
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSpectator && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A]/50 bg-[#C8A25A]/12 px-2.5 py-1 text-xs text-[#E7D3A5] whitespace-nowrap">
                <Eye className="h-3.5 w-3.5" />
                旁观视角
              </span>
            )}

            {supportsReadyProgression && isHost && unreadyPlayers.length > 0 && (
              <button
                type="button"
                onClick={() => sendWs('room:remind-ready')}
                className="inline-flex items-center gap-1 rounded-md border border-[#3D4457] bg-[#111319] px-2.5 py-1.5 text-xs text-[#C5C7CF] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5] whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                提醒未准备 ({unreadyPlayers.length})
              </button>
            )}

            {renderHostAction()}

            {isHost && !hasOtherConnectedPlayers && (
              <button
                onClick={() => setCloseConfirmOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#B93838]/50 px-2.5 py-1.5 text-xs text-[#F2B5B5] transition-colors hover:bg-[#B93838]/18 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                关闭房间
              </button>
            )}

            <button
              onClick={onLeaveRoom}
              title={
                isHost && hasOtherConnectedPlayers
                  ? '离开房间后将由顺位在线玩家自动接任房主'
                  : '离开当前房间'
              }
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs text-[#9EA2AE] transition-colors hover:text-[#F2B5B5] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              退出
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div
        style={
          {
            '--mobile-workspace-pb': `${
              (supportsReadyProgression && readyButtonMeta ? 120 : 68) +
              (mobileDrawerOpen ? mobileDrawerHeight : 0)
            }px`,
            '--sidebar-w': `clamp(280px, ${desktopSidebarWidth}px, 58vw)`,
          } as React.CSSProperties
        }
        className="grid w-full flex-1 grid-cols-1 pb-[var(--mobile-workspace-pb)] lg:grid-cols-[minmax(0,1fr)_var(--sidebar-w)] lg:pb-0"
      >
        {/* Primary Stage */}
        <main className="animate-fade-in min-w-0 p-3.5 sm:p-5">
          {/* LOBBY PHASE */}
          {room.phase === 'lobby' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-5 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-display text-xl font-semibold text-[#F2EDE4]">
                      角色选择与准备
                    </h2>
                    <span className="text-xs text-[#9EA2AE] tabular-nums">
                      {room.scriptTitle} · {activeParticipants.length}/{room.scriptMaxPlayers} 人
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#9EA2AE]">
                    点击下方空余角色卡片即可认领，再次点击可取消；如需旁观可点击右侧成员栏个人旁的眼睛图标。
                  </p>
                  <p className="mt-1 text-xs text-[#C8A25A]">
                    {readyButtonMeta?.hint}
                  </p>
                </div>

                {isHost && (
                  <div className="flex shrink-0 flex-col gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => sendWs('room:auto-assign')}
                      disabled={activeParticipants.length === 0}
                      title="随机分配角色"
                      className="rounded border border-[#C8A25A]/70 bg-[#C8A25A]/15 px-3.5 py-1.5 text-xs font-medium text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      随机分配
                    </button>
                    <button
                      type="button"
                      onClick={onOpenReplaceScript}
                      className="rounded border border-[#C8A25A]/70 bg-[#C8A25A]/15 px-3.5 py-1.5 text-xs font-medium text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25 whitespace-nowrap"
                    >
                      替换剧本
                    </button>
                  </div>
                )}
              </div>

              {/* Character Selection Grid */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {room.characters.map((ch) => {
                  const occupant = room.players.find(
                    (p) => p.characterId === ch.id
                  );
                  const isMine = occupant?.id === selfId;
                  const canToggle = !isSpectator && (!occupant || isMine);
                  return (
                    <button
                      type="button"
                      key={ch.id}
                      disabled={!canToggle}
                      onClick={() => {
                        if (!canToggle) return;
                        if (isMine) {
                          sendWs('room:assign-role', { characterId: null });
                        } else if (!occupant) {
                          sendWs('room:assign-role', { characterId: ch.id });
                        }
                      }}
                      title={
                        isSpectator
                          ? '旁观模式不可选角'
                          : isMine
                            ? '点击卡片取消选择该角色'
                            : occupant
                              ? `已被 ${occupant.name} 选择`
                              : `点击卡片选择「${ch.name}」`
                      }
                      className={`flex flex-col rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A] ${
                        isMine
                          ? 'border-[#C8A25A] bg-[#C8A25A]/[0.07]'
                          : canToggle
                            ? 'border-[#2A2F3D] bg-[#151820] hover:border-[#C8A25A]/70'
                            : 'cursor-default border-[#2A2F3D] bg-[#151820]'
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <CharacterAvatar
                            name={ch.name}
                            color={ch.avatarColor}
                            avatarUrl={ch.avatarUrl}
                            sizeClass="h-11 w-11"
                            textClass="text-base"
                          />
                          <div>
                            <h3 className="text-base font-medium text-[#F2EDE4]">
                              {ch.name}
                            </h3>
                            <p className="text-xs text-[#9EA2AE]">
                              {ch.title} · {ch.gender} · {ch.age}岁
                            </p>
                          </div>
                        </div>

                        {occupant && (
                          <div
                            className="flex shrink-0 items-center"
                            title={`${occupant.name}${isMine ? '（我）' : ''}`}
                          >
                            <ProfileAvatar
                              avatarId={getPlayerAvatar(occupant.id)}
                              sizeClass="h-8 w-8"
                              textClass="text-base"
                              alt={occupant.name}
                            />
                          </div>
                        )}
                      </div>

                      <p className="mt-3 flex-1 text-xs leading-relaxed text-[#C5C7CF]">
                        {ch.publicBio}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* READING / SEARCHING / DISCUSSION TABS */}
          {(room.phase === 'reading' ||
            room.phase === 'searching' ||
            room.phase === 'discussion') && (() => {
            const effectivePlayTab =
              room.phase === 'reading' ? 'dossier' : playTab;
            return (
            <div className="space-y-5">
              {/* Workspace Sub-tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F3D] pb-3">
                <div className="flex items-center gap-1 rounded-lg bg-[#151820] p-1">
                  {room.phase !== 'reading' && (
                    <button
                      onClick={() => setPlayTab('scene')}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        effectivePlayTab === 'scene'
                          ? 'bg-[#2A2F3D] text-[#F2EDE4]'
                          : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                      }`}
                    >
                      实景搜证
                    </button>
                  )}
                  <button
                    onClick={() => setPlayTab('dossier')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      effectivePlayTab === 'dossier'
                        ? 'bg-[#2A2F3D] text-[#F2EDE4]'
                        : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                    }`}
                  >
                    我的剧本
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9EA2AE] tabular-nums">
                  {me && !isSpectator && (room.phase === 'searching' || room.phase === 'discussion') && (
                    <>
                      <span className="font-medium text-[#C8A25A]">
                        剩余行动点 {me.apRemaining}/{room.apPerRound}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>
                    {room.phase === 'reading'
                      ? '阅卷阶段 · 请专注阅读人物剧本与秘密档案'
                      : `我已私密收集 ${room.myPrivateClues.length} 条 · 公共 ${room.publicClues.length} 条（右侧「线索墙」查看）`}
                  </span>
                </div>
              </div>

              {/* SCENE CLUE CANVAS (Searching / Discussion only) */}
              {effectivePlayTab === 'scene' && activeScene && (
                <div className="space-y-4">
                  {lockedSceneNotice && (
                    <div className="rounded-lg border border-[#C8A25A]/40 bg-[#C8A25A]/10 px-4 py-2 text-xs text-[#E7D3A5]">
                      {lockedSceneNotice}
                    </div>
                  )}

                  {/* Interactive Scene Stage */}
                  <div
                    onClick={() => {
                      if (selectedHotspotId) {
                        setSelectedHotspotId(null);
                        setEncryptAnswerInput('');
                      }
                    }}
                    className="relative rounded-xl border border-[#2A2F3D] bg-[#0A0B0E]"
                  >
                    <div className="relative aspect-[16/9] w-full select-none">
                      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                        <SafeImage
                          src={activeScene.imageUrl}
                          alt={activeScene.name}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E12]/65 via-transparent to-[#0D0E12]/20" />
                      </div>

                      {/* Return to main scene button on sub-scenes */}
                      {!activeScene.isMainScene && mainScene && (
                        <button
                          type="button"
                          title="返回主场景"
                          aria-label="返回主场景"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateToScene(mainScene.id);
                          }}
                          className="absolute left-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#C8A25A]/65 bg-[#0D0E12]/88 text-[#E7D3A5] backdrop-blur-sm transition-colors hover:border-[#C8A25A] hover:bg-[#171B24]"
                        >
                          <Home className="h-4 w-4" />
                        </button>
                      )}

                      {/* Main Scene Clickable Scene Portals */}
                      {activeScene.isMainScene && (
                        <>
                          {(activeScene.portals ?? []).map((portal) => {
                            const target = room.scenes.find(
                              (s) => s.id === portal.targetSceneId
                            );
                            if (!target) return null;
                            const locked = isSceneLocked(target);
                            const portalName = portal.label || target.name;
                            return (
                              <button
                                key={portal.id}
                                type="button"
                                title={portalName}
                                aria-label={portalName}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigateToScene(target.id);
                                }}
                                style={{ left: `${portal.x}%`, top: `${portal.y}%` }}
                                className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 hover:z-30 hover:scale-105"
                              >
                                <span
                                  className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-xl backdrop-blur-sm transition-colors ${
                                    locked
                                      ? 'border-[#3D4457] bg-[#0D0E12]/88 text-[#8D92A0]'
                                      : 'border-[#C8A25A] bg-[#0D0E12]/90 text-[#F2EDE4] hover:bg-[#C8A25A] hover:text-[#0D0E12]'
                                  }`}
                                >
                                  {locked ? (
                                    <Lock className="h-4 w-4 shrink-0" />
                                  ) : (
                                    <MapPin className="h-4 w-4 shrink-0" />
                                  )}
                                </span>
                                <span className="pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-[#2A2F3D] bg-[#0D0E12]/95 px-2 py-0.5 text-[11px] text-[#F2EDE4] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                                  {portalName}
                                </span>
                              </button>
                            );
                          })}
                        </>
                      )}

                      {/* Clue Hotspots (Sub-scenes only) */}
                      {!activeScene.isMainScene &&
                        activeScene.hotspots.map((hs) => {
                          const discovered =
                            hs.discoveredByMe || hs.discoveredPublic;
                          const takenByOther =
                            Boolean(hs.discoveredByOther) && !discovered;
                          const selected = hs.id === selectedHotspotId;
                          const horizontalAlignClass =
                            hs.x < 24
                              ? 'left-0'
                              : hs.x > 76
                                ? 'right-0'
                                : 'left-1/2 -translate-x-1/2';
                          const verticalAlignClass =
                            hs.y > 70 ? 'bottom-full mb-2' : 'top-full mt-2';

                          return (
                            <button
                              key={hs.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (selected) {
                                  setSelectedHotspotId(null);
                                  setEncryptAnswerInput('');
                                } else {
                                  setSelectedHotspotId(hs.id);
                                  setEncryptAnswerInput('');
                                  playChime('clue');
                                }
                              }}
                              style={{
                                left: `${hs.x}%`,
                                top: `${hs.y}%`,
                              }}
                              className={`group absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 hover:scale-110 focus-visible:outline-none ${
                                selected ? 'z-30 scale-110' : 'z-10 hover:z-20'
                              }`}
                            >
                              <span
                                className={`relative flex h-9 w-9 items-center justify-center rounded-full border shadow-lg backdrop-blur-sm ${
                                  discovered
                                    ? 'border-[#C8A25A] bg-[#C8A25A]/90 text-[#0D0E12]'
                                    : takenByOther
                                      ? 'border-[#6B7080]/70 bg-[#151820]/85 text-[#8D92A0]'
                                      : hs.isEncrypted
                                        ? 'border-[#E7D3A5] bg-[#1A1610]/90 text-[#E7D3A5]'
                                        : hs.isSecret
                                          ? 'border-[#B96262] bg-[#1C1214]/90 text-[#F2B5B5]'
                                          : 'border-[#F2EDE4]/80 bg-[#0D0E12]/75 text-[#F2EDE4] hover:border-[#C8A25A] hover:text-[#C8A25A]'
                                }`}
                              >
                                {discovered ? (
                                  <Check className="h-4 w-4" />
                                ) : takenByOther ? (
                                  <Lock className="h-4 w-4" />
                                ) : hs.isEncrypted ? (
                                  <KeyRound className="h-4 w-4" />
                                ) : hs.isSecret ? (
                                  <Lock className="h-4 w-4" />
                                ) : (
                                  <Search className="h-4 w-4" />
                                )}
                                {hs.forcePublic && !discovered && !takenByOther && (
                                  <Globe className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#9AD0AB]" />
                                )}
                                {hs.isSpecialItem && !discovered && !takenByOther && (
                                  <Package className="absolute -bottom-1 -left-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#E7D3A5]" />
                                )}
                              </span>

                              {!selected && (
                                <span
                                  className={`pointer-events-none absolute ${horizontalAlignClass} ${verticalAlignClass} whitespace-nowrap rounded border border-[#2A2F3D] bg-[#0D0E12]/95 px-2 py-0.5 text-[11px] text-[#F2EDE4] opacity-0 shadow-lg transition-opacity group-hover:opacity-100`}
                                >
                                  {hs.titleHint}
                                </span>
                              )}
                            </button>
                          );
                        })}

                      {/* Floating Clue Action Popover at Clicked Hotspot */}
                      {!activeScene.isMainScene && selectedHotspot && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={
                            {
                              '--hs-x': `${Math.min(Math.max(selectedHotspot.x, 8), 92)}%`,
                              '--hs-y': `${Math.min(Math.max(selectedHotspot.y, 10), 90)}%`,
                            } as React.CSSProperties
                          }
                          className={`animate-fade-in absolute left-2 right-2 top-1/2 z-40 -translate-y-1/2 rounded-xl border border-[#C8A25A]/65 bg-[#151820]/96 p-3.5 shadow-2xl backdrop-blur-md sm:left-[var(--hs-x)] sm:right-auto sm:top-[var(--hs-y)] sm:w-72 ${
                            selectedHotspot.x > 55
                              ? 'sm:-translate-x-[calc(100%+18px)]'
                              : 'sm:translate-x-[18px]'
                          } ${
                            selectedHotspot.y > 58
                              ? 'sm:-translate-y-[85%]'
                              : 'sm:-translate-y-4'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#C8A25A] tabular-nums">
                                {!selectedDiscovered && (
                                  <span>消耗 {selectedHotspot.cost} AP</span>
                                )}
                                {selectedHotspot.forcePublic && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#7CA88A]/15 px-1.5 py-0.5 text-[10px] text-[#9AD0AB]">
                                    <Globe className="h-3 w-3" />
                                    必公开
                                  </span>
                                )}
                                {selectedHotspot.isSecret && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#B93838]/20 px-1.5 py-0.5 text-[10px] text-[#F2B5B5]">
                                    <Lock className="h-3 w-3" />
                                    秘密线索
                                  </span>
                                )}
                                {selectedHotspot.isEncrypted && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#C8A25A]/20 px-1.5 py-0.5 text-[10px] text-[#E7D3A5]">
                                    <KeyRound className="h-3 w-3" />
                                    加密线索
                                  </span>
                                )}
                                {selectedHotspot.isSpecialItem && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#C8A25A]/20 px-1.5 py-0.5 text-[10px] text-[#E7D3A5]">
                                    <Package className="h-3 w-3" />
                                    {selectedHotspot.itemName
                                      ? selectedHotspot.itemName
                                      : '含道具'}
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-1 font-display text-sm font-semibold text-[#F2EDE4]">
                                {selectedDiscovered
                                  ? selectedDiscovered.clue.title
                                  : selectedHotspot.summary || selectedHotspot.titleHint}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedHotspotId(null);
                                setEncryptAnswerInput('');
                              }}
                              aria-label="关闭线索操作"
                              className="shrink-0 rounded p-1 text-[#9EA2AE] hover:bg-[#1D212C] hover:text-[#F2EDE4]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {selectedDiscovered ? (
                            <div className="mt-2.5 space-y-2.5">
                              {selectedDiscovered.clue.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewClueImage({
                                      src: selectedDiscovered.clue.imageUrl!,
                                      title: selectedDiscovered.clue.title,
                                    })
                                  }
                                  className="group relative block w-full overflow-hidden rounded-lg border border-[#2A2F3D] bg-[#0A0B0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A]"
                                  title="点击放大查看线索图片"
                                >
                                  <SafeImage
                                    src={selectedDiscovered.clue.imageUrl}
                                    alt={selectedDiscovered.clue.title}
                                    className="max-h-36 w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                                  />
                                </button>
                              )}
                              <p className="max-h-36 overflow-y-auto text-xs leading-relaxed text-[#D8DADF]">
                                {selectedDiscovered.clue.detail}
                              </p>
                              <div className="text-[11px] text-[#9EA2AE]">
                                发现人：{selectedDiscovered.discoveredByName} ·{' '}
                                {selectedDiscovered.isPublic ? '已公开' : '仅自己可见'}
                              </div>

                              {selectedDiscovered.deepUnlocked &&
                                selectedDiscovered.clue.deepText && (
                                  <div className="rounded-lg border border-[#C8A25A]/30 bg-[#0D0E12] p-2.5 text-xs leading-relaxed text-[#E7D3A5]">
                                    <div className="mb-0.5 text-[11px] font-medium text-[#C8A25A]">
                                      深入调查结果
                                    </div>
                                    {selectedDiscovered.clue.deepText}
                                  </div>
                                )}

                              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                {selectedDiscovered.clue.isDeep &&
                                  !selectedDiscovered.deepUnlocked && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        sendWs('room:unlock-deep', {
                                          clueId: selectedDiscovered.clue.id,
                                        })
                                      }
                                      disabled={
                                        (me?.apRemaining ?? 0) <
                                        (selectedDiscovered.clue.deepCost ?? 1)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A] px-3 py-1.5 text-xs text-[#C8A25A] hover:bg-[#C8A25A]/10 disabled:opacity-40"
                                    >
                                      <Sparkles className="h-3.5 w-3.5" />
                                      深入调查 (-
                                      {selectedDiscovered.clue.deepCost ?? 1} AP)
                                    </button>
                                  )}
                                {!selectedDiscovered.isPublic && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      sendWs('room:share-clue', {
                                        clueId: selectedDiscovered.clue.id,
                                      })
                                    }
                                    className="inline-flex items-center rounded-md bg-[#C8A25A] px-3 py-1.5 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571]"
                                  >
                                    公开
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2.5 space-y-2.5">
                              {selectedHotspot.isSecret &&
                                selectedHotspot.conditionHint && (
                                  <div className="rounded-md border border-[#B93838]/35 bg-[#B93838]/10 px-2.5 py-1.5 text-[11px] text-[#F2B5B5]">
                                    获取条件：{selectedHotspot.conditionHint}
                                  </div>
                                )}
                              {selectedHotspot.isEncrypted && (
                                <div className="space-y-1.5 rounded-md border border-[#C8A25A]/40 bg-[#0D0E12] p-2.5">
                                  <div className="text-[11px] text-[#E7D3A5]">
                                    {selectedHotspot.encryptHint
                                      ? `提示：${selectedHotspot.encryptHint}`
                                      : '请输入密码或答案后解锁。'}
                                  </div>
                                  <input
                                    type="text"
                                    value={encryptAnswerInput}
                                    onChange={(e) =>
                                      setEncryptAnswerInput(e.target.value)
                                    }
                                    placeholder="输入密码或答案…"
                                    className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                                  />
                                </div>
                              )}
                              {isSpectator ? (
                                <div className="rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 text-[11px] text-[#9EA2AE]">
                                  旁观视角不可搜证，仅可查看公开线索。
                                </div>
                              ) : selectedHotspot.discoveredByOther ? (
                                <div className="rounded-md border border-[#C8A25A]/45 bg-[#C8A25A]/10 px-2.5 py-2 text-[11px] text-[#E7D3A5]">
                                  该线索已被其他玩家获得，无法再次搜证。
                                </div>
                              ) : selectedHotspot.restrictedFromMe ? (
                                <div className="rounded-md border border-[#B93838]/45 bg-[#B93838]/12 px-2.5 py-2 text-[11px] text-[#F2B5B5]">
                                  此线索与你的当前角色相关，按规则无法获取。
                                </div>
                              ) : room.phase === 'reading' ? (
                                <p className="text-[11px] text-[#9EA2AE]">
                                  当前为阅读剧本阶段，待开启搜证后即可调查。
                                </p>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                  {!selectedHotspot.forcePublic && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        sendWs('room:inspect-clue', {
                                          clueId: selectedHotspot.id,
                                          makePublic: false,
                                          ...(selectedHotspot.isEncrypted
                                            ? { answer: encryptAnswerInput }
                                            : {}),
                                        })
                                      }
                                      disabled={
                                        (me?.apRemaining ?? 0) < selectedHotspot.cost ||
                                        (Boolean(selectedHotspot.isEncrypted) &&
                                          !encryptAnswerInput.trim())
                                      }
                                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[#3D4457] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] disabled:opacity-40 whitespace-nowrap"
                                    >
                                      <Lock className="h-3.5 w-3.5" />
                                      私密搜证
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      sendWs('room:inspect-clue', {
                                        clueId: selectedHotspot.id,
                                        makePublic: true,
                                        ...(selectedHotspot.isEncrypted
                                          ? { answer: encryptAnswerInput }
                                          : {}),
                                      })
                                    }
                                    disabled={
                                      (me?.apRemaining ?? 0) < selectedHotspot.cost ||
                                      (Boolean(selectedHotspot.isEncrypted) &&
                                        !encryptAnswerInput.trim())
                                    }
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#C8A25A] px-3 py-1.5 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] disabled:opacity-40 whitespace-nowrap"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    {selectedHotspot.forcePublic
                                      ? '搜证并强制公开'
                                      : '搜证并公开'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* PRIVATE DOSSIER */}
              {effectivePlayTab === 'dossier' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                    <div className="text-xs text-[#C8A25A]">
                      案发简报 · {room.victimName}
                    </div>
                    <p className="mt-2 text-sm leading-[1.8] text-[#C5C7CF]">
                      {room.victimSummary}
                    </p>
                  </div>

                  {room.myCharacter ? (
                    <div className="rounded-xl border border-[#C8A25A]/40 bg-[#151820] p-6 sm:p-8">
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A2F3D] pb-5">
                        <div className="flex items-center gap-4">
                          <CharacterAvatar
                            name={room.myCharacter.name}
                            color={room.myCharacter.avatarColor}
                            avatarUrl={room.myCharacter.avatarUrl}
                            sizeClass="h-12 w-12"
                            textClass="text-lg"
                          />
                          <div>
                            <h2 className="font-display text-2xl font-bold text-[#F2EDE4]">
                              {room.myCharacter.name}
                            </h2>
                            <p className="text-xs text-[#9EA2AE]">
                              {room.myCharacter.title} · {room.myCharacter.gender}{' '}
                              · {room.myCharacter.age}岁
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-medium ${
                            room.myCharacter.isMurderer
                              ? 'text-[#F2B5B5]'
                              : 'text-[#9AD0AB]'
                          }`}
                        >
                          {room.myCharacter.isMurderer
                            ? '秘密身份：真凶（注意隐藏）'
                            : '秘密身份：无辜者（找出真凶）'}
                        </span>
                      </div>

                      <div className="mt-6 space-y-6">
                        <div>
                          <h3 className="text-sm font-medium text-[#C8A25A]">
                            人物背景与秘密经历
                          </h3>
                          <RichTextView
                            content={room.myCharacter.secretStory}
                            paginate
                            maxCharsPerPage={420}
                            className="mt-2.5"
                          />
                        </div>

                        {room.myCharacter.tasks.length > 0 && (
                          <div>
                            <h3 className="text-sm font-medium text-[#C8A25A]">
                              个人核心任务
                            </h3>
                            <ul className="mt-2.5 space-y-2 text-sm text-[#C5C7CF]">
                              {room.myCharacter.tasks.map((task, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2.5"
                                >
                                  <span className="mt-0.5 font-mono text-xs text-[#C8A25A]">
                                    0{idx + 1}.
                                  </span>
                                  <span>{task}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {room.myCharacter.timeline.length > 0 && (
                          <div>
                            <h3 className="text-sm font-medium text-[#C8A25A]">
                              个人行动时间线
                            </h3>
                            <div className="mt-3 divide-y divide-[#2A2F3D] border-y border-[#2A2F3D]">
                              {room.myCharacter.timeline.map((t, idx) => (
                                <div
                                  key={idx}
                                  className="flex gap-4 py-2.5 text-sm"
                                >
                                  <span className="w-14 shrink-0 font-mono text-xs text-[#C8A25A] tabular-nums">
                                    {t.time}
                                  </span>
                                  <span className="text-[#C5C7CF]">
                                    {t.event}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] py-12 text-center text-sm text-[#9EA2AE]">
                      {isSpectator
                        ? '你当前处于旁观模式，未分配隐藏角色剧本，可专注观察公开线索与讨论。'
                        : '当前暂未分配角色。'}
                    </div>
                  )}

                  {/* Special Items Inventory */}
                  {!isSpectator && (room.enableSpecialItems || room.myItems.length > 0) && (
                    <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-[#F2EDE4]">
                          <Package className="h-4 w-4 text-[#C8A25A]" />
                          我的道具（{room.myItems.length}）
                        </h3>
                        <span className="text-[11px] text-[#8D92A0]">
                          仅自己可见 · 使用后目标挂上的隐藏状态将在真相复盘揭晓
                        </span>
                      </div>
                      {room.myItems.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-[#2A2F3D] py-6 text-center text-xs text-[#9EA2AE]">
                          暂未获得特殊道具。搜证时发现带有道具标记的线索点后将自动保留至此。
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {room.myItems.map((item) => {
                            const canUseNow =
                              !item.used && item.usablePhases.includes(room.phase);
                            const validTargets = activeParticipants.filter(
                              (p) => item.canTargetSelf || p.id !== selfId
                            );
                            const selectedTargetId =
                              itemTargetMap[item.id] || validTargets[0]?.id || '';
                            const phaseNames = item.usablePhases
                              .map((ph) => PHASE_LABELS[ph])
                              .join(' / ');
                            return (
                              <div
                                key={item.id}
                                className="flex flex-col justify-between gap-3 rounded-lg border border-[#C8A25A]/35 bg-[#0D0E12] p-4"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-medium text-[#F2EDE4]">
                                      {item.name}
                                    </span>
                                    <span
                                      className={`rounded px-2 py-0.5 text-[11px] ${
                                        item.used
                                          ? 'bg-[#2A2F3D] text-[#8D92A0]'
                                          : 'bg-[#C8A25A]/15 text-[#E7D3A5]'
                                      }`}
                                    >
                                      {item.used
                                        ? `已对 ${item.usedOnPlayerName || '目标'} 使用`
                                        : '未使用'}
                                    </span>
                                  </div>
                                  {item.description && (
                                    <p className="text-xs text-[#9EA2AE]">
                                      {item.description}
                                    </p>
                                  )}
                                  <div className="text-[11px] text-[#9EA2AE]">
                                    可用阶段：{phaseNames}
                                    {item.canTargetSelf ? ' · 可对自己使用' : ''}
                                  </div>
                                </div>
                                {!item.used && (
                                  <div className="flex flex-wrap items-center gap-2 border-t border-[#2A2F3D] pt-2.5">
                                    <select
                                      value={selectedTargetId}
                                      onChange={(e) =>
                                        setItemTargetMap((prev) => ({
                                          ...prev,
                                          [item.id]: e.target.value,
                                        }))
                                      }
                                      disabled={!canUseNow}
                                      className="min-w-0 flex-1 rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none disabled:opacity-50"
                                    >
                                      {validTargets.map((p) => {
                                        const ch = room.characters.find(
                                          (c) => c.id === p.characterId
                                        );
                                        return (
                                          <option key={p.id} value={p.id}>
                                            {p.name}
                                            {ch ? `（${ch.name}）` : ''}
                                          </option>
                                        );
                                      })}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={!canUseNow || !selectedTargetId}
                                      onClick={() =>
                                        sendWs('room:use-item', {
                                          itemId: item.id,
                                          targetPlayerId: selectedTargetId,
                                        })
                                      }
                                      className="rounded bg-[#C8A25A] px-3 py-1.5 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] disabled:opacity-40 whitespace-nowrap"
                                    >
                                      {canUseNow ? '立即使用' : '当前阶段不可用'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            );
          })()}

          {/* VOTING PHASE */}
          {room.phase === 'voting' && (
            <div className="mx-auto max-w-4xl space-y-6 py-2">
              <div className="rounded-xl border border-[#B93838]/40 bg-[#151820] p-6">
                <h2 className="font-display text-2xl font-bold text-[#F2EDE4]">
                  指认投票
                </h2>
                <p className="mt-2 text-sm text-[#9EA2AE]">
                  选票严格保密，全员投票完成后自动揭晓真相。当前进度：
                  <span className="ml-1 font-mono text-[#C8A25A] tabular-nums">
                    {room.votedCount}/{activeParticipants.length}
                  </span>{' '}
                  人已投票。
                </p>
              </div>

              {isSpectator ? (
                <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] px-6 py-12 text-center text-sm text-[#9EA2AE]">
                  当前处于旁观模式，不参与凶手投票与答题，待在局玩家投票完成后将同步揭晓真相。
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {room.characters.map((ch) => {
                      const chosen =
                        (selectedVoteCharId ?? me?.votedForCharacterId) === ch.id;
                      return (
                        <button
                          key={ch.id}
                          onClick={() => setSelectedVoteCharId(ch.id)}
                          className={`flex flex-col rounded-xl border p-5 text-left transition-colors ${
                            chosen
                              ? 'border-[#B93838] bg-[#B93838]/12'
                              : 'border-[#2A2F3D] bg-[#151820] hover:border-[#3D4457]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <CharacterAvatar
                              name={ch.name}
                              color={ch.avatarColor}
                              avatarUrl={ch.avatarUrl}
                              sizeClass="h-10 w-10"
                              textClass="text-sm"
                            />
                            <div>
                              <div className="text-base font-medium text-[#F2EDE4]">
                                {ch.name}
                              </div>
                              <div className="text-xs text-[#9EA2AE]">{ch.title}</div>
                            </div>
                          </div>
                          <p className="mt-3 text-xs leading-relaxed text-[#9EA2AE]">
                            {ch.publicBio}
                          </p>
                          {(me?.votedForCharacterId === ch.id || chosen) && (
                            <div className="mt-4 text-xs font-medium text-[#C8A25A]">
                              {me?.votedForCharacterId === ch.id
                                ? '已锁定投给TA'
                                : '当前选中'}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Review Questions (answered alongside voting) */}
                  {room.reviewQuestions.length > 0 && (
                    <div className="space-y-4 rounded-xl border border-[#C8A25A]/40 bg-[#151820] p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-lg font-semibold text-[#F2EDE4]">
                            真相问答
                          </h3>
                          <p className="mt-0.5 text-xs text-[#9EA2AE]">
                            答对题目可获得积分，并可能解锁特定多结局。答案严格保密，复盘时统一揭晓。
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            sendWs('room:save-answers', { answers: questionAnswers })
                          }
                          className="rounded border border-[#3D4457] px-3 py-1.5 text-xs text-[#E7D3A5] hover:border-[#C8A25A]"
                        >
                          暂存答案
                        </button>
                      </div>
                      <div className="space-y-3">
                        {room.reviewQuestions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="space-y-1.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[#F2EDE4]">
                                {idx + 1}. {q.prompt}
                              </span>
                              <span className="shrink-0 text-[#E7D3A5] tabular-nums">
                                +{q.points} 分
                              </span>
                            </div>
                            {q.hint && (
                              <div className="text-[11px] text-[#8D92A0]">
                                提示：{q.hint}
                              </div>
                            )}
                            <input
                              type="text"
                              value={questionAnswers[q.id] ?? ''}
                              onChange={(e) =>
                                setQuestionAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: e.target.value,
                                }))
                              }
                              placeholder="输入你的答案…"
                              className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-3 border-t border-[#2A2F3D] pt-5">
                    <button
                      disabled={!selectedVoteCharId}
                      onClick={() => {
                        if (!selectedVoteCharId) return;
                        sendWs('room:cast-vote', {
                          characterId: selectedVoteCharId,
                          answers: questionAnswers,
                        });
                        playChime('vote');
                      }}
                      className="rounded-md bg-[#B93838] px-6 py-2.5 text-sm font-medium text-[#F2EDE4] transition-colors hover:bg-[#CC4646] disabled:opacity-40"
                    >
                      {me?.hasVoted ? '修改并确认选票' : '确认投出选票'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* REVIEW / DEBRIEF PHASE */}
          {room.phase === 'review' && room.review && (
            <div className="space-y-8">
              {/* Killer Reveal Banner */}
              <div className="rounded-xl border border-[#C8A25A]/50 bg-gradient-to-br from-[#1B1713] via-[#151820] to-[#12141B] p-6 sm:p-8">
                <p className="text-xs tracking-[0.2em] text-[#C8A25A]">
                  真相揭晓 · 复盘档案
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold text-[#F2EDE4]">
                  真凶：
                  {room.review.murderers.map((c) => c.name).join('、') || '未设定'}
                </h2>
                <p className="mt-3 text-sm leading-[1.8] text-[#C5C7CF]">
                  {room.review.correctVoters.length > 0
                    ? `成功指认真凶的玩家：${room.review.correctVoters.map((v) => v.playerName).join('、')}`
                    : '本局无人成功指认真凶，真凶逃脱法网！'}
                </p>
              </div>

              {/* Personal Profile Settlement Summary */}
              {settlementRecap && (
                <div className="rounded-xl border border-[#C8A25A]/45 bg-[#151820] p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ProfileAvatar
                        avatarId={profile.avatar}
                        sizeClass="h-10 w-10"
                        textClass="text-xl"
                        alt={profile.nickname}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#F2EDE4]">
                            <Trophy className="h-4 w-4 text-[#C8A25A]" />
                            本局档案结算
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                              settlementRecap.won
                                ? 'border-[#7CA88A]/55 bg-[#7CA88A]/15 text-[#9AD0AB]'
                                : 'border-[#3D4457] bg-[#0D0E12] text-[#9EA2AE]'
                            }`}
                          >
                            {settlementRecap.resultText}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#9EA2AE]">
                          {settlementRecap.isNewRecord
                            ? '已自动累加至个人战绩并记入历史足迹（后续列表将提示防剧透）。'
                            : '本局战绩已同步至个人档案。'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProfile('stats')}
                      className="rounded-md border border-[#C8A25A]/55 bg-[#C8A25A]/15 px-3 py-1.5 text-xs font-medium text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25 whitespace-nowrap"
                    >
                      查看战绩雷达
                    </button>
                  </div>

                  {/* Personal Task Self-Check */}
                  {room.myCharacter && room.myCharacter.tasks.length > 0 && (
                    <div className="mt-4 border-t border-[#2A2F3D] pt-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#C8A25A]">
                          个人任务达成自检（勾选后实时计入任务达成率）
                        </span>
                        <span className="font-mono text-[#9EA2AE] tabular-nums">
                          {checkedTaskIndices.length}/{room.myCharacter.tasks.length}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {room.myCharacter.tasks.map((taskText, idx) => {
                          const checked = checkedTaskIndices.includes(idx);
                          return (
                            <label
                              key={idx}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                                checked
                                  ? 'border-[#7CA88A]/50 bg-[#7CA88A]/10 text-[#E6E0D6]'
                                  : 'border-[#2A2F3D] bg-[#0D0E12] text-[#C5C7CF] hover:border-[#3D4457]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? checkedTaskIndices.filter((i) => i !== idx)
                                    : [...checkedTaskIndices, idx];
                                  setCheckedTaskIndices(next);
                                  onUpdateSettlementTasks(
                                    settlementRecap.settlementKey,
                                    next.length,
                                    room.myCharacter!.tasks.length
                                  );
                                }}
                                className="mt-0.5 accent-[#C8A25A]"
                              />
                              <span className={checked ? 'line-through opacity-80' : ''}>
                                {taskText}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Triggered Multi-Ending Cards (hidden entirely when no endings are triggered) */}
              {room.review.triggeredEndings.length > 0 && (
                <div className="space-y-4">
                  <div className="text-xs tracking-[0.16em] text-[#C8A25A]">
                    已解锁结局（共 {room.review.triggeredEndings.length} 个）
                  </div>
                  {room.review.triggeredEndings.map((ending) => (
                    <div
                      key={ending.id}
                      className="rounded-xl border border-[#C8A25A]/65 bg-gradient-to-r from-[#221A10] via-[#181822] to-[#151820] p-6 sm:p-8 shadow-lg"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#C8A25A]">
                        <span>达成结局</span>
                        {ending.subtitle && (
                          <span className="rounded border border-[#C8A25A]/45 bg-[#C8A25A]/15 px-2 py-0.5 text-[11px] text-[#E7D3A5]">
                            {ending.subtitle}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-2xl font-bold text-[#F2EDE4]">
                        {ending.title}
                      </h3>
                      {ending.matchedLabels.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {ending.matchedLabels.map((lbl, idx) => (
                            <span
                              key={idx}
                              className="rounded bg-[#2A2F3D] px-2 py-0.5 text-[11px] text-[#E7D3A5]"
                            >
                              触发条件：{lbl}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="mt-4 text-sm leading-[1.85] text-[#E6E0D6]">
                        {ending.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Hidden Status Tags Reveal (Strictly shown only in review phase) */}
              {room.review.playerHiddenTags.some((p) => p.tags.length > 0) && (
                <div className="rounded-xl border border-[#C8A25A]/45 bg-[#151820] p-6">
                  <h3 className="mb-4 inline-flex items-center gap-2 font-display text-lg font-semibold text-[#F2EDE4]">
                    <Tag className="h-4 w-4 text-[#C8A25A]" />
                    隐藏状态标签揭晓
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {room.review.playerHiddenTags
                      .filter((p) => p.tags.length > 0)
                      .map((p) => (
                        <div
                          key={p.playerId}
                          className="space-y-2 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4"
                        >
                          <div className="text-sm font-medium text-[#F2EDE4]">
                            {p.playerName}
                            {p.characterName ? `（${p.characterName}）` : ''}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {p.tags.map((tag) => (
                              <div
                                key={tag.id}
                                className="rounded border border-[#B93838]/55 bg-[#B93838]/15 px-2.5 py-1 text-xs text-[#F2B5B5]"
                              >
                                <span className="font-semibold">{tag.label}</span>
                                <span className="ml-2 text-[11px] text-[#E7D3A5]/90">
                                  来源：{tag.itemName}（{tag.usedByPlayerName} · 第
                                  {tag.usedRound}轮 {PHASE_LABELS[tag.usedPhase]}）
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Question Results Reveal */}
              {room.review.questionResults.length > 0 && (
                <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                  <h3 className="mb-4 font-display text-lg font-semibold text-[#F2EDE4]">
                    真相问答揭晓
                  </h3>
                  <div className="space-y-3">
                    {room.review.questionResults.map((qr, idx) => (
                      <div
                        key={qr.id}
                        className="space-y-1.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#F2EDE4]">
                            {idx + 1}. {qr.prompt}
                          </span>
                          <span className="shrink-0 text-[#E7D3A5]">
                            +{qr.points} 分
                          </span>
                        </div>
                        <div className="text-[#9AD0AB]">
                          标准答案：{qr.answer}
                        </div>
                        <div className="text-[#9EA2AE]">
                          回答正确：
                          {qr.correctPlayers.length > 0
                            ? qr.correctPlayers
                                .map((cp) => cp.playerName)
                                .join('、')
                            : '无人答对'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vote Tally */}
              <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                <h3 className="mb-4 font-display text-lg font-semibold text-[#F2EDE4]">
                  投票结果统计
                </h3>
                <div className="space-y-3">
                  {room.review.voteResults.map((vr) => {
                    const totalVotes = Math.max(
                      1,
                      room.review!.voteResults.reduce((s, i) => s + i.votes, 0)
                    );
                    const pct = Math.round((vr.votes / totalVotes) * 100);
                    return (
                      <div key={vr.characterId} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#F2EDE4]">
                              {vr.characterName}
                            </span>
                            {vr.isMurderer && (
                              <span className="text-xs text-[#F2B5B5]">
                                · 真凶
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-[#9EA2AE] tabular-nums">
                            {vr.votes} 票（{pct}%）
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-[#0D0E12]">
                          <div
                            className={`h-full transition-[width] duration-300 ${
                              vr.isMurderer ? 'bg-[#B93838]' : 'bg-[#C8A25A]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {vr.voters.length > 0 && (
                          <div className="text-xs text-[#9EA2AE]">
                            投票者：{vr.voters.map((v) => v.playerName).join('、')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Truth Summary & Timeline */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                  <h3 className="font-display text-lg font-semibold text-[#F2EDE4]">
                    案件还原
                  </h3>
                  <RichTextView
                    content={room.review.truthSummary}
                    paginate
                    maxCharsPerPage={420}
                  />
                  {room.review.motiveDetail && (
                    <div className="border-t border-[#2A2F3D] pt-4">
                      <div className="text-xs font-medium text-[#C8A25A]">
                        作案动机
                      </div>
                      <RichTextView
                        content={room.review.motiveDetail}
                        paginate
                        maxCharsPerPage={360}
                        className="mt-1.5"
                      />
                    </div>
                  )}
                  {room.review.methodDetail && (
                    <div className="border-t border-[#2A2F3D] pt-4">
                      <div className="text-xs font-medium text-[#C8A25A]">
                        作案手法
                      </div>
                      <RichTextView
                        content={room.review.methodDetail}
                        paginate
                        maxCharsPerPage={360}
                        className="mt-1.5"
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                  <h3 className="mb-4 font-display text-lg font-semibold text-[#F2EDE4]">
                    完整真相时间线
                  </h3>
                  <div className="divide-y divide-[#2A2F3D] border-y border-[#2A2F3D]">
                    {room.review.truthTimeline.map((t, idx) => (
                      <div key={idx} className="flex gap-4 py-3 text-sm">
                        <span className="w-14 shrink-0 font-mono text-xs text-[#C8A25A] tabular-nums">
                          {t.time}
                        </span>
                        <span className="text-[#C5C7CF]">{t.event}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

            </div>
          )}
        </main>

        {/* Right Sidebar: Players/Voice, Unified Chat (Public + Private) & Evidence Board */}
        <aside className="contents lg:sticky lg:top-0 lg:flex lg:h-[calc(100dvh-58px)] lg:max-h-dvh lg:flex-col lg:border-l lg:border-[#2A2F3D] lg:bg-[#12141B]">
          {/* Desktop Left-Edge Drag Handle to Resize Right Sidebar Width */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="左右拖动调整右侧栏宽度"
            title="左右拖动可调整右侧栏宽度"
            onPointerDown={handleSidebarResizePointerDown}
            className={`group absolute inset-y-0 -left-1.5 z-30 hidden w-3 cursor-ew-resize touch-none select-none items-center justify-center lg:flex`}
          >
            <span
              className={`h-full w-[2px] transition-colors ${
                resizingSidebar
                  ? 'bg-[#C8A25A]'
                  : 'bg-transparent group-hover:bg-[#C8A25A]/70'
              }`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1/2 h-12 w-1 -translate-y-1/2 rounded-full transition-colors ${
                resizingSidebar
                  ? 'bg-[#C8A25A]'
                  : 'bg-[#3D4457]/0 group-hover:bg-[#C8A25A]/90'
              }`}
            />
          </div>
          {/* Ready Progression Action Bar */}
          {supportsReadyProgression && readyButtonMeta && (
            <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 flex h-[3.25rem] items-center justify-between gap-2 border-t border-[#2A2F3D] bg-[#151820]/95 px-3 py-2 backdrop-blur-md lg:static lg:z-auto lg:h-auto lg:border-t-0 lg:border-b lg:bg-[#151820]/85 lg:py-2.5">
              <div className="min-w-0 text-xs">
                <div className="truncate font-medium text-[#E7D3A5]">
                  下一环节：{readyButtonMeta.nextLabel}
                </div>
                <div className="text-[11px] text-[#9EA2AE] tabular-nums">
                  {room.phase === 'lobby' && !isLobbyRolesFull
                    ? `角色 ${assignedRoleCount}/${requiredRoleCount} · 未满不可开局`
                    : `${readyCount}/${connectedPlayers.length} 已准备`}
                </div>
              </div>
              {isSpectator ? (
                <span className="shrink-0 rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1 text-xs text-[#9EA2AE] whitespace-nowrap">
                  旁观中
                </span>
              ) : (
                <button
                  type="button"
                  disabled={room.phase === 'lobby' && !me?.ready && !isLobbyRolesFull}
                  onClick={handleToggleReady}
                  title={
                    room.phase === 'lobby' && !me?.ready && !isLobbyRolesFull
                      ? `请等待所有角色选满（${assignedRoleCount}/${requiredRoleCount}）后再开启剧本`
                      : undefined
                  }
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:border-[#3D4457] disabled:bg-[#2A2F3D] disabled:text-[#8D92A0] ${
                    me?.ready
                      ? 'border-[#7CA88A]/55 bg-[#7CA88A]/20 text-[#9AD0AB] hover:bg-[#7CA88A]/30'
                      : 'border-[#C8A25A] bg-[#C8A25A] text-[#0D0E12] hover:bg-[#D8B571]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {me?.ready
                      ? '已准备 · 点击取消'
                      : room.phase === 'lobby' && !isLobbyRolesFull
                        ? `角色未满 (${assignedRoleCount}/${requiredRoleCount})`
                        : readyButtonMeta.idle}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Desktop Sidebar Tab Bar (hidden on phone & tablet) */}
          <div className="hidden grid-cols-3 border-b border-[#2A2F3D] text-xs lg:grid">
            {(
              [
                { id: 'players', label: `成员 (${room.players.length})` },
                {
                  id: 'chat',
                  label:
                    incomingPrivateRequests.length > 0
                      ? `聊天室 (${incomingPrivateRequests.length})`
                      : privateSessions.length > 0
                        ? `聊天室 · 私${privateSessions.length}`
                        : '聊天室',
                },
                { id: 'board', label: `线索墙 (${room.publicClues.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSidebarTab(tab.id)}
                className={`py-3 font-medium transition-colors whitespace-nowrap ${
                  sidebarTab === tab.id
                    ? 'border-b-2 border-[#C8A25A] text-[#F2EDE4]'
                    : tab.id === 'chat' && incomingPrivateRequests.length > 0
                      ? 'text-[#E7D3A5]'
                      : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Fixed Bottom Panel on Phone/Tablet (resizable), Full Panel on Desktop */}
          <div
            style={
              {
                '--drawer-h': `${mobileDrawerHeight}px`,
              } as React.CSSProperties
            }
            className={
              mobileDrawerOpen
                ? `fixed inset-x-0 z-40 flex h-[var(--drawer-h)] max-h-[75dvh] flex-col overflow-hidden rounded-t-xl border-t border-[#363D50] bg-[#12141B] shadow-2xl lg:static lg:z-auto lg:h-auto lg:max-h-none lg:flex-1 lg:rounded-none lg:border-t-0 lg:shadow-none ${
                    supportsReadyProgression && readyButtonMeta
                      ? 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))]'
                      : 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))]'
                  }`
                : 'hidden lg:flex lg:flex-1 lg:flex-col lg:overflow-hidden'
            }
          >
            {/* Mobile / Tablet Draggable Resize Handle & Header */}
            <div
              onPointerDown={handleDrawerResizePointerDown}
              title="上下拖动可调整面板高度"
              aria-label="上下拖动调整面板高度"
              className="relative flex shrink-0 cursor-ns-resize touch-none select-none items-center justify-between border-b border-[#2A2F3D] bg-[#151820] px-3.5 py-2.5 lg:hidden"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-[#4A5164]"
              />
              <span className="pt-1 text-xs font-medium text-[#E7D3A5]">
                {sidebarTab === 'players'
                  ? `成员 (${room.players.length})`
                  : sidebarTab === 'chat'
                    ? activePrivateSession
                      ? `私聊 · ${activePrivateSession.peerName}`
                      : '聊天室'
                    : `线索墙 (${room.publicClues.length})`}
              </span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setMobileDrawerOpen(false)}
                className="mt-1 inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#9EA2AE] transition-colors hover:bg-[#1E222E] hover:text-[#F2EDE4]"
                aria-label="收起面板"
              >
                <span>收起</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

          {sidebarTab === 'players' && (
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
              {room.players.map((p) => {
                const role = room.characters.find((c) => c.id === p.characterId);
                const level =
                  p.id === selfId
                    ? voice.localLevel
                    : voice.remoteLevels[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="space-y-2 rounded-lg border border-[#2A2F3D] bg-[#151820] px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedProfilePlayerId(p.id)}
                          title={`查看 ${p.name} 的玩家名片`}
                          aria-label={`查看 ${p.name} 的玩家名片`}
                          className="relative shrink-0 rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A]"
                        >
                          {role?.avatarUrl && room.phase !== 'lobby' ? (
                            <CharacterAvatar
                              name={role.name}
                              color={p.color}
                              avatarUrl={role.avatarUrl}
                              sizeClass="h-8 w-8"
                              textClass="text-xs"
                            />
                          ) : (
                            <ProfileAvatar
                              avatarId={p.id === selfId ? profile.avatar : p.avatar}
                              sizeClass="h-8 w-8"
                              textClass="text-base"
                              alt={p.name}
                            />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5 text-sm text-[#F2EDE4]">
                            <button
                              type="button"
                              onClick={() => setSelectedProfilePlayerId(p.id)}
                              className="truncate text-left transition-colors hover:text-[#E7D3A5]"
                            >
                              {p.name}
                            </button>
                            {p.id === selfId && (
                              <span className="shrink-0 text-xs text-[#9EA2AE]">
                                (我)
                              </span>
                            )}
                            {p.isHost && (
                              <span className="shrink-0 rounded border border-[#C8A25A]/45 bg-[#C8A25A]/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#E7D3A5]">
                                房主
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-[#9EA2AE]">
                            {p.isSpectator ? (
                              <span className="text-[#E7D3A5]">旁观中</span>
                            ) : role ? (
                              role.name
                            ) : (
                              '未选角'
                            )}
                            {!p.isSpectator && p.alive === false && (
                              <span className="text-[#F2B5B5]"> · 已死亡</span>
                            )}
                            {!p.isSpectator &&
                              supportsReadyProgression &&
                              (p.ready ? (
                                <span className="text-[#9AD0AB]"> · 已准备</span>
                              ) : (
                                ' · 未准备'
                              ))}
                            {!p.isSpectator &&
                              room.phase === 'voting' &&
                              (p.hasVoted ? ' · 已投票' : ' · 思考中')}
                            {!p.isSpectator &&
                              (room.phase === 'searching' ||
                                room.phase === 'discussion') &&
                              ` · ${p.apRemaining} AP`}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {p.id === selfId ? (
                          allowVoiceChat && (
                            <>
                              {voice.micActive && !voice.muted && (
                                <AudioMeter level={level} />
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (voice.micActive) {
                                    voice.toggleMute();
                                  } else {
                                    const others = room.players
                                      .filter((pl) => pl.id !== selfId && pl.connected)
                                      .map((pl) => pl.id);
                                    void voice.startMic(others);
                                  }
                                }}
                                title={
                                  !voice.micActive
                                    ? '点击开启麦克风'
                                    : voice.muted
                                      ? '解除闭麦'
                                      : '闭麦静音'
                                }
                                aria-label={
                                  !voice.micActive
                                    ? '点击开启麦克风'
                                    : voice.muted
                                      ? '解除闭麦'
                                      : '闭麦静音'
                                }
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                                  !voice.micActive || voice.muted
                                    ? 'border-[#B93838]/60 bg-[#B93838]/20 text-[#F2B5B5]'
                                    : 'border-[#3D4457] bg-[#0D0E12] text-[#C5C7CF] hover:border-[#C8A25A] hover:text-[#E7D3A5]'
                                }`}
                              >
                                {!voice.micActive || voice.muted ? (
                                  <MicOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Mic className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </>
                          )
                        ) : p.muted ? (
                          <MicOff className="h-3.5 w-3.5 text-[#6B7080]" />
                        ) : (
                          <AudioMeter level={level} />
                        )}
                        {p.id === selfId && room.phase === 'lobby' && (
                          <button
                            type="button"
                            onClick={() => sendWs('room:toggle-spectator')}
                            title={isSpectator ? '取消旁观（参与对局）' : '选择旁观'}
                            aria-label={isSpectator ? '取消旁观（参与对局）' : '选择旁观'}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                              isSpectator
                                ? 'border-[#C8A25A] bg-[#C8A25A]/18 text-[#E7D3A5]'
                                : 'border-[#3D4457] bg-[#0D0E12] text-[#9EA2AE] hover:border-[#C8A25A] hover:text-[#E7D3A5]'
                            }`}
                          >
                            {isSpectator ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        {isHost && p.id !== selfId && (
                          <button
                            type="button"
                            onClick={() =>
                              sendWs('room:kick', {
                                targetPlayerId: p.id,
                              })
                            }
                            title={`踢出 ${p.name}`}
                            aria-label={`踢出 ${p.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#3D4457] bg-[#0D0E12] text-[#9EA2AE] transition-colors hover:border-[#B93838]/70 hover:bg-[#B93838]/20 hover:text-[#F2B5B5]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isHost && p.id !== selfId && (
                          <button
                            type="button"
                            onClick={() =>
                              sendWs('room:transfer-host', {
                                targetPlayerId: p.id,
                              })
                            }
                            title={`转让房主给 ${p.name}`}
                            aria-label={`转让房主给 ${p.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#3D4457] bg-[#0D0E12] text-[#9EA2AE] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5]"
                          >
                            <Crown className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {p.id !== selfId && (
                          <button
                            type="button"
                            onClick={() => setReportTarget({ id: p.id, name: p.name })}
                            title={`举报 ${p.name}`}
                            aria-label={`举报 ${p.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#3D4457] bg-[#0D0E12] text-[#8D92A0] transition-colors hover:border-[#B93838]/60 hover:bg-[#B93838]/15 hover:text-[#F2B5B5]"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {reportFeedback && (
                <div className="rounded-lg border border-[#7CA88A]/40 bg-[#7CA88A]/10 p-3 text-xs text-[#9AD0AB]">
                  {reportFeedback}
                </div>
              )}

              <div className="mt-4 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-3 text-xs leading-relaxed text-[#9EA2AE]">
                提示：自由讨论阶段可在聊天室中向好友发送私聊邀请；实时语音连麦可在成员栏个人旁的麦克风按钮控制。
              </div>
            </div>
          )}

          {/* UNIFIED CHAT TAB (Voice Controls + Public Chat & Text-Only Private Chat) */}
          {sidebarTab === 'chat' && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Incoming Private Chat Invite Banner */}
              {incomingPrivateRequests.length > 0 && (
                <div className="shrink-0 space-y-2 border-b border-[#C8A25A]/40 bg-[#C8A25A]/10 p-3">
                  {incomingPrivateRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-lg border border-[#C8A25A]/50 bg-[#151820] p-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 font-medium text-[#E7D3A5]">
                        <ProfileAvatar
                          avatarId={getPlayerAvatar(req.fromPlayerId)}
                          sizeClass="h-6 w-6"
                          textClass="text-xs"
                          alt={req.fromPlayerName}
                        />
                        <span className="min-w-0 truncate">
                          {req.fromPlayerName} 邀请你进行私聊
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={() =>
                            sendWs('private:respond', {
                              requestId: req.id,
                              accept: true,
                            })
                          }
                          className="flex-1 rounded bg-[#C8A25A] px-2.5 py-1.5 font-medium text-[#0D0E12] hover:bg-[#D8B571]"
                        >
                          同意
                        </button>
                        <button
                          onClick={() =>
                            sendWs('private:respond', {
                              requestId: req.id,
                              accept: false,
                            })
                          }
                          className="flex-1 rounded border border-[#3D4457] px-2.5 py-1.5 text-[#C5C7CF] hover:border-[#B93838] hover:text-[#F2B5B5]"
                        >
                          拒绝
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activePrivateSession ? (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-[#2A2F3D] bg-[#151820]/70 px-3 py-2.5 text-[11px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveChatChannel('public')}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#3D4457] bg-[#0D0E12] px-2 py-1 text-[#C5C7CF] hover:border-[#C8A25A] hover:text-[#E7D3A5]"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        返回群聊
                      </button>
                      <ProfileAvatar
                        avatarId={getPlayerAvatar(activePrivateSession.peerId)}
                        sizeClass="h-6 w-6"
                        textClass="text-xs"
                        alt={activePrivateSession.peerName}
                      />
                      <span className="truncate text-[#C5C7CF]">
                        与{' '}
                        <strong className="text-[#E7D3A5]">
                          {activePrivateSession.peerName}
                        </strong>{' '}
                        文字私聊
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        sendWs('private:close', {
                          sessionId: activePrivateSession.id,
                        })
                      }
                      className="shrink-0 text-[#F2B5B5] hover:underline"
                    >
                      结束私聊
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                    {activePrivateSession.messages.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-[#8D92A0]">
                        已建立纯文字私聊通道，内容仅你与对方可见。
                      </div>
                    ) : (
                      activePrivateSession.messages.map((m) => {
                        const isMine = m.senderId === selfId;
                        const canOpenProfile = room.players.some(
                          (pl) => pl.id === m.senderId
                        );
                        return (
                          <div
                            key={m.id}
                            className={`flex items-start gap-2 ${
                              isMine ? 'flex-row-reverse' : 'flex-row'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!canOpenProfile}
                              onClick={() => {
                                if (canOpenProfile) {
                                  setSelectedProfilePlayerId(m.senderId);
                                }
                              }}
                              title={canOpenProfile ? `查看 ${m.senderName} 的玩家名片` : undefined}
                              className="mt-0.5 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A] disabled:cursor-default"
                            >
                              <ProfileAvatar
                                avatarId={getPlayerAvatar(m.senderId)}
                                sizeClass="h-7 w-7"
                                textClass="text-sm"
                                alt={m.senderName}
                              />
                            </button>
                            <div
                              className={`flex min-w-0 max-w-[78%] flex-col ${
                                isMine ? 'items-end' : 'items-start'
                              }`}
                            >
                              <div className="mb-1 text-[10px] text-[#9EA2AE]">
                                {m.senderName} · {m.timestamp}
                              </div>
                              <div
                                className={`break-words rounded-lg px-3 py-2 text-xs leading-relaxed ${
                                  isMine
                                    ? 'bg-[#C8A25A] text-[#0D0E12]'
                                    : 'border border-[#2A2F3D] bg-[#151820] text-[#F2EDE4]'
                                }`}
                              >
                                {m.text}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={privateEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendPrivateChat}
                    className="flex items-center gap-2 border-t border-[#2A2F3D] p-3"
                  >
                    <input
                      type="text"
                      value={privateChatText}
                      onChange={(e) => setPrivateChatText(e.target.value)}
                      disabled={!canPrivateChatNow}
                      placeholder={
                        canPrivateChatNow
                          ? `发送私聊文字给 ${activePrivateSession.peerName}…`
                          : '当前阶段不可发送私聊'
                      }
                      className="min-w-0 flex-1 rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!canPrivateChatNow}
                      aria-label="发送私聊消息"
                      className="rounded-md bg-[#C8A25A] p-2 text-[#0D0E12] hover:bg-[#D8B571] disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </>
              ) : (
                <>
                  {/* Voice Status / Error Strip inside Chat Room */}
                  {allowVoiceChat &&
                    (voice.connectedPeers.length > 0 ||
                      voice.playbackBlocked ||
                      voice.voiceError) && (
                      <div className="space-y-2 border-b border-[#2A2F3D] bg-[#151820]/70 px-3 py-2">
                        {voice.connectedPeers.length > 0 && (
                          <div className="text-[11px] text-[#9AD0AB] tabular-nums">
                            已连麦 {voice.connectedPeers.length} 人
                          </div>
                        )}

                        {voice.playbackBlocked && (
                          <button
                            type="button"
                            onClick={() => voice.unlockAudioPlayback?.()}
                            className="w-full rounded border border-[#C8A25A]/60 bg-[#C8A25A]/15 px-2.5 py-1 text-[11px] font-medium text-[#E7D3A5] hover:bg-[#C8A25A]/25"
                          >
                            浏览器拦截了自动播放 · 点击此处收听玩家语音
                          </button>
                        )}

                        {voice.voiceError && (
                          <div className="text-[11px] text-[#F2B5B5]">
                            {voice.voiceError}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Private Chat Entry & Active Sessions Bar inside Chat Room */}
                  {(privateSessions.length > 0 ||
                    outgoingPrivateRequests.length > 0 ||
                    (canPrivateChatNow && !isSpectator)) && (
                    <div className="shrink-0 border-b border-[#2A2F3D] bg-[#151820]/60 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          {privateSessions.map((sess) => (
                            <button
                              key={sess.id}
                              type="button"
                              onClick={() => {
                                setPrivateInviteOpen(false);
                                setActiveChatChannel(sess.id);
                              }}
                              className="inline-flex max-w-[160px] items-center gap-1.5 rounded-full border border-[#C8A25A]/55 bg-[#C8A25A]/15 py-0.5 pl-1 pr-2.5 text-[11px] text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25"
                            >
                              <ProfileAvatar
                                avatarId={getPlayerAvatar(sess.peerId)}
                                sizeClass="h-4 w-4"
                                textClass="text-[10px]"
                                alt={sess.peerName}
                                showRing={false}
                              />
                              <span className="truncate">私聊 · {sess.peerName}</span>
                            </button>
                          ))}
                          {outgoingPrivateRequests.map((req) => (
                            <span
                              key={req.id}
                              className="inline-flex max-w-[170px] items-center gap-1 rounded-full border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-0.5 text-[11px] text-[#9EA2AE]"
                            >
                              <span className="truncate">等待 {req.toPlayerName} 同意</span>
                            </span>
                          ))}
                          {privateSessions.length === 0 &&
                            outgoingPrivateRequests.length === 0 && (
                              <span className="text-[11px] text-[#9EA2AE]">
                                自由讨论 · 可邀请好友私聊
                              </span>
                            )}
                        </div>

                        {canPrivateChatNow && !isSpectator && (
                          <button
                            type="button"
                            onClick={() => setPrivateInviteOpen((prev) => !prev)}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              privateInviteOpen
                                ? 'border-[#C8A25A] bg-[#C8A25A]/20 text-[#E7D3A5]'
                                : 'border-[#3D4457] bg-[#0D0E12] text-[#C5C7CF] hover:border-[#C8A25A] hover:text-[#E7D3A5]'
                            }`}
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>{privateInviteOpen ? '收起' : '发起私聊'}</span>
                          </button>
                        )}
                      </div>

                      {privateInviteOpen && canPrivateChatNow && !isSpectator && (
                        <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto border-t border-[#2A2F3D]/80 pt-2">
                          {privateEligiblePlayers.length === 0 ? (
                            <div className="py-2 text-center text-[11px] text-[#8D92A0]">
                              暂无可邀请的在线玩家
                            </div>
                          ) : (
                            privateEligiblePlayers.map((p) => {
                              const role = room.characters.find(
                                (c) => c.id === p.characterId
                              );
                              const activeSessionWithPeer = privateSessions.find(
                                (s) => s.peerId === p.id
                              );
                              const pendingInviteToPeer = outgoingPrivateRequests.some(
                                (r) => r.toPlayerId === p.id
                              );
                              return (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1.5"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <ProfileAvatar
                                      avatarId={getPlayerAvatar(p.id)}
                                      sizeClass="h-6 w-6"
                                      textClass="text-xs"
                                      alt={p.name}
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate text-xs text-[#F2EDE4]">
                                        {p.name}
                                      </div>
                                      {role && (
                                        <div className="truncate text-[10px] text-[#9EA2AE]">
                                          {role.name}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {activeSessionWithPeer ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPrivateInviteOpen(false);
                                        setActiveChatChannel(activeSessionWithPeer.id);
                                      }}
                                      className="shrink-0 rounded border border-[#C8A25A]/55 bg-[#C8A25A]/15 px-2.5 py-1 text-[11px] text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25 whitespace-nowrap"
                                    >
                                      进入私聊
                                    </button>
                                  ) : pendingInviteToPeer ? (
                                    <span className="shrink-0 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1 text-[11px] text-[#C8A25A] opacity-75 whitespace-nowrap">
                                      已邀请
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sendWs('private:request', {
                                          targetPlayerId: p.id,
                                        });
                                      }}
                                      className="shrink-0 rounded border border-[#3D4457] bg-[#151820] px-2.5 py-1 text-[11px] text-[#C5C7CF] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5] whitespace-nowrap"
                                    >
                                      邀请私聊
                                    </button>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                    {room.messages.map((m) => {
                      if (m.type === 'system') {
                        return (
                          <div key={m.id}>
                            <div className="text-center text-[11px] leading-relaxed text-[#8D92A0]">
                              {m.text}
                            </div>
                          </div>
                        );
                      }
                      const isMine = m.senderId === selfId;
                      const canOpenProfile = room.players.some(
                        (pl) => pl.id === m.senderId
                      );
                      return (
                        <div
                          key={m.id}
                          className={`flex items-start gap-2 ${
                            isMine ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!canOpenProfile}
                            onClick={() => {
                              if (canOpenProfile) {
                                setSelectedProfilePlayerId(m.senderId);
                              }
                            }}
                            title={canOpenProfile ? `查看 ${m.senderName} 的玩家名片` : undefined}
                            className="mt-0.5 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A] disabled:cursor-default"
                          >
                            <ProfileAvatar
                              avatarId={getPlayerAvatar(m.senderId)}
                              sizeClass="h-7 w-7"
                              textClass="text-sm"
                              alt={m.senderName}
                            />
                          </button>
                          <div
                            className={`flex min-w-0 max-w-[78%] flex-col ${
                              isMine ? 'items-end' : 'items-start'
                            }`}
                          >
                            <div className="mb-1 text-[11px] text-[#9EA2AE]">
                              {m.senderRole ? `${m.senderRole} · ` : ''}
                              {m.senderName} · {m.timestamp}
                            </div>
                            <div
                              className={`break-words rounded-lg px-3 py-2 text-xs leading-relaxed ${
                                isMine
                                  ? 'bg-[#C8A25A] text-[#0D0E12]'
                                  : 'border border-[#2A2F3D] bg-[#151820] text-[#F2EDE4]'
                              }`}
                            >
                              {m.text}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={chatEndRef} />
                  </div>
                  <form
                    onSubmit={handleSendChat}
                    className="flex items-center gap-2 border-t border-[#2A2F3D] p-3"
                  >
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="发送讨论消息…"
                      className="min-w-0 flex-1 rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="发送消息"
                      className="shrink-0 rounded-md bg-[#C8A25A] p-2 text-[#0D0E12] hover:bg-[#D8B571]"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* EVIDENCE BOARD IN RIGHT SIDEBAR */}
          {sidebarTab === 'board' && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="border-b border-[#2A2F3D] bg-[#151820]/60 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#5A5F6E]" />
                  <input
                    type="text"
                    value={clueSearch}
                    onChange={(e) => setClueSearch(e.target.value)}
                    placeholder="检索线索关键词…"
                    className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] py-1.5 pl-8 pr-3 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3.5">
                {/* Private clues */}
                {room.myPrivateClues.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-medium text-[#C8A25A]">
                      我的私密线索（{room.myPrivateClues.length}）
                    </h3>
                    <div className="grid grid-cols-[repeat(auto-fill,164px)] gap-2.5">
                      {room.myPrivateClues.map((item) => (
                        <div
                          key={item.clue.id}
                          className="flex h-[220px] w-[164px] flex-col overflow-hidden rounded-lg border border-[#C8A25A]/35 bg-[#151820] p-2.5"
                        >
                          <div className="flex shrink-0 items-start justify-between gap-1.5">
                            <div className="min-w-0 truncate text-[11px] leading-5 text-[#C8A25A]">
                              {item.sceneName}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                sendWs('room:share-clue', {
                                  clueId: item.clue.id,
                                })
                              }
                              className="inline-flex shrink-0 items-center rounded bg-[#C8A25A] px-2 py-0.5 text-[10px] font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] whitespace-nowrap"
                            >
                              公开
                            </button>
                          </div>
                          <h4 className="mt-1.5 shrink-0 line-clamp-2 text-xs font-semibold leading-snug text-[#F2EDE4]">
                            {item.clue.title}
                          </h4>
                          <div className="mt-1.5 min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
                            {item.clue.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewClueImage({
                                    src: item.clue.imageUrl!,
                                    title: item.clue.title,
                                  })
                                }
                                className="block w-full overflow-hidden rounded border border-[#2A2F3D] bg-[#0A0B0E] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C8A25A]"
                                title="点击放大查看"
                              >
                                <SafeImage
                                  src={item.clue.imageUrl}
                                  alt={item.clue.title}
                                  className="h-20 w-full object-cover"
                                />
                              </button>
                            )}
                            <p className="text-[11px] leading-relaxed text-[#C5C7CF]">
                              {item.clue.detail}
                            </p>
                            {item.deepUnlocked && item.clue.deepText && (
                              <p className="mt-2 rounded bg-[#0D0E12] p-2 text-[11px] leading-relaxed text-[#E7D3A5]">
                                深入：{item.clue.deepText}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Public clues */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-medium text-[#F2EDE4]">
                    公共线索墙（{filteredPublicClues.length}）
                  </h3>
                  {filteredPublicClues.length === 0 ? (
                    <div className="rounded-lg border border-[#2A2F3D] bg-[#151820] py-10 text-center text-xs text-[#9EA2AE]">
                      暂无已公开的线索，前往「实景搜证」调查场景吧。
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,164px)] gap-2.5">
                      {filteredPublicClues.map((item) => (
                        <div
                          key={item.clue.id}
                          className="flex h-[220px] w-[164px] flex-col overflow-hidden rounded-lg border border-[#2A2F3D] bg-[#151820] p-2.5"
                        >
                          <div className="shrink-0 truncate text-[11px] leading-snug text-[#9EA2AE]">
                            {item.sceneName} · 发现者 {item.discoveredByName}
                          </div>
                          <h4 className="mt-1.5 shrink-0 line-clamp-2 text-xs font-semibold leading-snug text-[#F2EDE4]">
                            {item.clue.title}
                          </h4>
                          <div className="mt-1.5 min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
                            {item.clue.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewClueImage({
                                    src: item.clue.imageUrl!,
                                    title: item.clue.title,
                                  })
                                }
                                className="block w-full overflow-hidden rounded border border-[#2A2F3D] bg-[#0A0B0E] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C8A25A]"
                                title="点击放大查看"
                              >
                                <SafeImage
                                  src={item.clue.imageUrl}
                                  alt={item.clue.title}
                                  className="h-20 w-full object-cover"
                                />
                              </button>
                            )}
                            <p className="text-[11px] leading-relaxed text-[#C5C7CF]">
                              {item.clue.detail}
                            </p>
                            {item.deepUnlocked && item.clue.deepText && (
                              <p className="mt-2 rounded bg-[#0D0E12] p-2 text-[11px] leading-relaxed text-[#E7D3A5]">
                                深入：{item.clue.deepText}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          </div>
        </aside>
      </div>

      {/* Mobile / Tablet Bottom Switcher Bar (hidden on lg+ split view) */}
      <nav
        aria-label="房间移动端切换栏"
        className="fixed inset-x-0 bottom-0 z-40 grid min-h-[3.5rem] grid-cols-3 border-t border-[#2A2F3D] bg-[#111319]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => {
            if (mobileDrawerOpen && sidebarTab === 'players') {
              setMobileDrawerOpen(false);
            } else {
              setSidebarTab('players');
              setMobileDrawerOpen(true);
            }
          }}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
            mobileDrawerOpen && sidebarTab === 'players'
              ? 'font-medium text-[#C8A25A]'
              : 'text-[#9EA2AE]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span className="tabular-nums">成员 ({room.players.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (mobileDrawerOpen && sidebarTab === 'chat') {
              setMobileDrawerOpen(false);
            } else {
              setSidebarTab('chat');
              setMobileDrawerOpen(true);
            }
          }}
          className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
            mobileDrawerOpen && sidebarTab === 'chat'
              ? 'font-medium text-[#C8A25A]'
              : incomingPrivateRequests.length > 0
                ? 'text-[#E7D3A5]'
                : 'text-[#9EA2AE]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>
            聊天室
            {incomingPrivateRequests.length > 0 ? ` (${incomingPrivateRequests.length})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (mobileDrawerOpen && sidebarTab === 'board') {
              setMobileDrawerOpen(false);
            } else {
              setSidebarTab('board');
              setMobileDrawerOpen(true);
            }
          }}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
            mobileDrawerOpen && sidebarTab === 'board'
              ? 'font-medium text-[#C8A25A]'
              : 'text-[#9EA2AE]'
          }`}
        >
          <Search className="h-4 w-4" />
          <span className="tabular-nums">线索墙 ({room.publicClues.length})</span>
        </button>
      </nav>

      {reportTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitReport}
            className="animate-fade-in w-full max-w-md rounded-xl border border-[#2A2F3D] bg-[#151820] p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-semibold text-[#F2EDE4]">
              举报玩家：{reportTarget.name}
            </h3>
            <p className="mt-1 text-xs text-[#9EA2AE]">
              提交后将送达管理员「举报管理」队列进行核查处理。
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs text-[#9EA2AE]">违规类型</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                >
                  <option value="语言违规">语言违规 / 辱骂骚扰</option>
                  <option value="恶意剧透">恶意剧透破坏体验</option>
                  <option value="长期挂机">长期挂机不配合</option>
                  <option value="其他原因">其他违规行为</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#9EA2AE]">补充说明</label>
                <textarea
                  rows={3}
                  value={reportDetail}
                  onChange={(e) => setReportDetail(e.target.value)}
                  placeholder="简要描述违规情况…"
                  className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-md px-4 py-2 text-xs text-[#9EA2AE] hover:text-[#F2EDE4]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="rounded-md bg-[#B93838] px-4 py-2 text-xs font-medium text-[#F2EDE4] hover:bg-[#CC4646] disabled:opacity-50"
              >
                {reportSubmitting ? '提交中…' : '提交举报'}
              </button>
            </div>
          </form>
        </div>
      )}

      {closeConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-fade-in w-full max-w-md rounded-xl border border-[#2A2F3D] bg-[#151820] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-[#F2EDE4]">
              确认关闭当前房间
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#C5C7CF]">
              关闭后，房间「{room.name}」（{room.code}）将立即解散，所有成员会被移出大厅，且本局进度无法恢复。
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setCloseConfirmOpen(false)}
                className="rounded-md px-4 py-2 text-xs text-[#9EA2AE] hover:text-[#F2EDE4]"
              >
                取消
              </button>
              <button
                onClick={() => {
                  setCloseConfirmOpen(false);
                  sendWs('room:close');
                }}
                className="rounded-md bg-[#B93838] px-4 py-2 text-xs font-medium text-[#F2EDE4] hover:bg-[#CC4646]"
              >
                确认关闭房间
              </button>
            </div>
          </div>
        </div>
      )}
      {selectedProfilePlayerId && (() => {
        const targetPlayer = room.players.find((pl) => pl.id === selectedProfilePlayerId);
        if (!targetPlayer) return null;
        const targetRole = targetPlayer.characterId
          ? room.characters.find((c) => c.id === targetPlayer.characterId)?.name
          : undefined;
        return (
          <PublicProfileCard
            player={{
              ...targetPlayer,
              avatar: getPlayerAvatar(targetPlayer.id),
            }}
            roleName={targetRole}
            isSelf={targetPlayer.id === selfId}
            onClose={() => setSelectedProfilePlayerId(null)}
            onEditSelf={() => onOpenProfile('stats')}
          />
        );
      })()}
      {previewClueImage && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={previewClueImage.title}
          onClick={() => setPreviewClueImage(null)}
        >
          <div
            className="relative flex max-h-[90dvh] max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2A2F3D] bg-[#151820] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#2A2F3D] px-4 py-2.5">
              <span className="truncate text-sm font-medium text-[#F2EDE4]">
                {previewClueImage.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewClueImage(null)}
                aria-label="关闭图片预览"
                className="shrink-0 rounded p-1 text-[#9EA2AE] transition-colors hover:bg-[#1D212C] hover:text-[#F2EDE4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center overflow-auto bg-[#0A0B0E] p-3">
              <SafeImage
                src={previewClueImage.src}
                alt={previewClueImage.title}
                className="max-h-[78dvh] max-w-full rounded object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
