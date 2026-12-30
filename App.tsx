import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AssignMode,
  RoomListing,
  RoomSnapshot,
  ScriptDef,
  ScriptSummary,
  UserProfile,
} from './types/game';
import {
  getWinRate,
  loadUserProfile,
  recordGameSettlement,
  saveUserProfile,
  updateSettlementTaskCount,
  type SettlementResult,
} from './lib/profile';
import { useVoiceChat } from './hooks/useVoiceChat';
import { HomeLobby } from './components/HomeLobby';
import { ScriptLibrary } from './components/ScriptLibrary';
import { AdminGate } from './components/AdminGate';
import { GameRoom } from './components/GameRoom';
import { CreateRoomModal } from './components/CreateRoomModal';
import { UserProfileModal } from './components/UserProfileModal';

type AppRoute = 'home' | 'library' | 'room' | 'admin';

interface AdminStatus {
  configured: boolean;
  authenticated: boolean;
  envManaged: boolean;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [scripts, setScripts] = useState<ScriptSummary[]>([]);
  const [rooms, setRooms] = useState<RoomListing[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomSnapshot | null>(null);
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const playerId = profile.playerId;
  const playerName = profile.nickname;
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'stats' | 'history'>('stats');
  const [libraryDetailId, setLibraryDetailId] = useState<string | null>(null);
  const profileRef = useRef<UserProfile>(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  const playedScriptIds = useMemo(
    () => new Set(profile.playedScripts.map((r) => r.scriptId)),
    [profile.playedScripts]
  );

  // Admin auth token strictly held in React memory (never persisted in browser storage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);

  // Modal state
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomModalMode, setRoomModalMode] = useState<'create' | 'join'>(
    'create'
  );
  const [roomModalScriptId, setRoomModalScriptId] = useState<
    string | undefined
  >(undefined);
  const [roomModalCode, setRoomModalCode] = useState('');
  const [toastError, setToastError] = useState<string | null>(null);
  const [platformConfig, setPlatformConfig] = useState<{
    platformName: string;
    allowPublicRoomCreation: boolean;
    allowVoiceChat: boolean;
    announcementText: string;
  }>({
    platformName: '谜局',
    allowPublicRoomCreation: true,
    allowVoiceChat: true,
    announcementText: '',
  });

  const [scriptPickerRoomMode, setScriptPickerRoomMode] = useState(false);
  const [createFromLibraryMode, setCreateFromLibraryMode] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const adminAuthSeqRef = useRef(0);
  const leavingRoomRef = useRef(false);
  const scriptPickerModeRef = useRef(false);
  const activeRoomRef = useRef<RoomSnapshot | null>(null);
  const activeJoinSessionRef = useRef<{
    roomId: string;
    password: string;
    name: string;
    asSpectator: boolean;
  } | null>(null);
  const pendingWsQueueRef = useRef<
    Array<{ type: string; payload?: Record<string, unknown> }>
  >([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  useEffect(() => {
    scriptPickerModeRef.current = scriptPickerRoomMode;
  }, [scriptPickerRoomMode]);
  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);
  const pendingJoinRef = useRef<{
    roomId?: string;
    code?: string;
    password?: string;
    name: string;
    asSpectator?: boolean;
  } | null>(null);

  const voice = useVoiceChat({
    wsRef,
    selfId: playerId,
    enabled: Boolean(activeRoom),
  });
  const rtcHandlerRef = useRef(voice.handleRtcSignal);
  const stopMicRef = useRef(voice.stopMic);
  useEffect(() => {
    rtcHandlerRef.current = voice.handleRtcSignal;
  }, [voice.handleRtcSignal]);
  useEffect(() => {
    stopMicRef.current = voice.stopMic;
  }, [voice.stopMic]);

  const showError = useCallback((msg: string) => {
    setToastError(msg);
    setTimeout(() => setToastError(null), 3500);
  }, []);

  const fetchScripts = useCallback(async (retryCount = 0) => {
    try {
      const res = await fetch('/api/scripts');
      if (res.ok) {
        const data = await res.json();
        setScripts(data.scripts ?? []);
      }
    } catch {
      if (retryCount < 2) {
        setTimeout(() => {
          void fetchScripts(retryCount + 1);
        }, 1200);
      }
    }
  }, []);

  const fetchPlatformPublic = useCallback(async () => {
    try {
      const res = await fetch('/api/platform/public');
      if (res.ok) {
        const data = await res.json();
        setPlatformConfig({
          platformName: String(data.platformName || '谜局'),
          allowPublicRoomCreation: data.allowPublicRoomCreation !== false,
          allowVoiceChat: data.allowVoiceChat !== false,
          announcementText: String(data.announcementText || ''),
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchRooms = useCallback(async (retryCount = 0) => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms ?? []);
      }
    } catch {
      if (retryCount < 1) {
        setTimeout(() => {
          void fetchRooms(retryCount + 1);
        }, 1500);
      }
    }
  }, []);

  const refreshAdminStatus = useCallback(
    async (overrideToken?: string | null) => {
      const seq = ++adminAuthSeqRef.current;
      const tok = overrideToken !== undefined ? overrideToken : adminToken;
      try {
        const res = await fetch('/api/admin/status', {
          headers: tok ? { Authorization: `Bearer ${tok}` } : undefined,
        });
        if (res.ok && seq === adminAuthSeqRef.current) {
          const data = (await res.json()) as AdminStatus;
          setAdminStatus(data);
          if (!data.authenticated && tok) {
            setAdminToken(null);
          }
        }
      } catch {
        if (seq === adminAuthSeqRef.current) {
          setAdminStatus(
            (prev) =>
              prev ?? { configured: false, authenticated: false, envManaged: false }
          );
        }
      }
    },
    [adminToken]
  );

  const openAdminGate = useCallback(() => {
    setRoute('admin');
    void refreshAdminStatus();
  }, [refreshAdminStatus]);

  const handleAdminAuthenticated = useCallback(
    (token: string) => {
      adminAuthSeqRef.current += 1;
      setAdminToken(token);
      setAdminStatus((prev) => ({
        configured: true,
        authenticated: true,
        envManaged: prev?.envManaged ?? false,
      }));
      void refreshAdminStatus(token);
    },
    [refreshAdminStatus]
  );

  const handleAdminLogout = useCallback(async () => {
    adminAuthSeqRef.current += 1;
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    await refreshAdminStatus(null);
    setRoute('home');
  }, [adminToken, refreshAdminStatus]);

  const fetchScriptDetail = useCallback(
    async (id: string): Promise<ScriptDef | null> => {
      try {
        const res = await fetch(`/api/scripts/${id}`);
        if (!res.ok) return null;
        const data = await res.json();
        return data.script ?? null;
      } catch {
        showError('加载剧本详情失败，请稍后重试');
        return null;
      }
    },
    [showError]
  );

  const fetchAdminScriptDetail = useCallback(
    async (id: string): Promise<ScriptDef | null> => {
      if (!adminToken) return null;
      try {
        const res = await fetch(`/api/scripts/${id}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          setAdminToken(null);
          void refreshAdminStatus(null);
          return null;
        }
        if (!res.ok) return null;
        const data = await res.json();
        return data.script ?? null;
      } catch {
        showError('获取完整剧本失败，请检查网络连接');
        return null;
      }
    },
    [adminToken, refreshAdminStatus, showError]
  );

  const saveScript = useCallback(
    async (script: ScriptDef): Promise<ScriptDef> => {
      if (!adminToken) {
        throw new Error('请先验证管理员身份');
      }
      const res = await fetch('/api/scripts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(script),
      });
      if (res.status === 401) {
        setAdminToken(null);
        void refreshAdminStatus(null);
        throw new Error('管理员会话已过期，请重新登录');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || '保存失败');
      }
      const data = await res.json();
      await fetchScripts();
      return data.script;
    },
    [adminToken, fetchScripts, refreshAdminStatus]
  );

  const deleteScript = useCallback(
    async (id: string) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/scripts/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          setAdminToken(null);
          void refreshAdminStatus(null);
          return;
        }
        if (!res.ok) return;
        await fetchScripts();
      } catch {
        showError('删除剧本失败，请稍后重试');
      }
    },
    [adminToken, fetchScripts, refreshAdminStatus, showError]
  );

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const ensureSocketConnected = useCallback((): Promise<WebSocket> => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return Promise.resolve(wsRef.current);
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        wsRef.current!.addEventListener(
          'open',
          () => resolve(wsRef.current!),
          { once: true }
        );
        wsRef.current!.addEventListener(
          'error',
          () => reject(new Error('连接实时服务器失败')),
          { once: true }
        );
      });
    }

    clearReconnectTimer();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'pong') {
          return;
        }
        if (msg.type === 'room:state') {
          if (leavingRoomRef.current) return;
          setActiveRoom(msg.payload);
          if (msg.payload?.code) {
            window.history.replaceState({}, '', `?room=${msg.payload.code}`);
          }
          if (!scriptPickerModeRef.current) {
            setRoute('room');
          }
          if (
            pendingWsQueueRef.current.length > 0 &&
            ws.readyState === WebSocket.OPEN
          ) {
            const queued = pendingWsQueueRef.current.splice(0);
            for (const item of queued) {
              ws.send(JSON.stringify(item));
            }
          }
        } else if (msg.type === 'room:error' || msg.type === 'private:notice') {
          showError(msg.message || '操作失败');
        } else if (msg.type === 'room:closed' || msg.type === 'room:kicked') {
          leavingRoomRef.current = true;
          clearReconnectTimer();
          activeJoinSessionRef.current = null;
          pendingWsQueueRef.current = [];
          setScriptPickerRoomMode(false);
          stopMicRef.current(true);
          setActiveRoom(null);
          setRoute('home');
          window.history.replaceState({}, '', window.location.pathname);
          showError(msg.message || '已退出房间');
          void fetchRooms();
        } else if (
          msg.type === 'rtc:peer-joined' ||
          msg.type === 'rtc:offer' ||
          msg.type === 'rtc:answer' ||
          msg.type === 'rtc:ice'
        ) {
          void rtcHandlerRef.current(msg.type, msg.payload);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (
        activeRoomRef.current &&
        !leavingRoomRef.current &&
        activeJoinSessionRef.current
      ) {
        clearReconnectTimer();
        const delay = Math.min(
          4000,
          600 * Math.pow(1.5, reconnectAttemptRef.current)
        );
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
          if (
            activeRoomRef.current &&
            !leavingRoomRef.current &&
            activeJoinSessionRef.current
          ) {
            void ensureSocketConnected().catch(() => {});
          }
        }, delay);
      }
    };

    return new Promise((resolve, reject) => {
      ws.addEventListener('open', () => {
        reconnectAttemptRef.current = 0;
        if (pendingJoinRef.current) {
          const pj = pendingJoinRef.current;
          const prof = profileRef.current;
          pendingJoinRef.current = null;
          ws.send(
            JSON.stringify({
              type: 'room:join',
              payload: {
                roomId: pj.roomId,
                code: pj.code,
                password: pj.password,
                playerId: prof.playerId,
                playerName: pj.name,
                avatar: prof.avatar,
                bio: prof.bio,
                totalGames: prof.stats.totalGames,
                winRate: getWinRate(prof.stats),
                ...(pj.asSpectator ? { asSpectator: true } : {}),
              },
            })
          );
        } else if (
          activeRoomRef.current &&
          !leavingRoomRef.current &&
          activeJoinSessionRef.current
        ) {
          const sess = activeJoinSessionRef.current;
          const prof = profileRef.current;
          ws.send(
            JSON.stringify({
              type: 'room:join',
              payload: {
                roomId: sess.roomId,
                password: sess.password,
                playerId: prof.playerId,
                playerName: sess.name,
                avatar: prof.avatar,
                bio: prof.bio,
                totalGames: prof.stats.totalGames,
                winRate: getWinRate(prof.stats),
                asSpectator: sess.asSpectator,
              },
            })
          );
        }
        resolve(ws);
      });
      ws.addEventListener('error', () => {
        reject(new Error('连接实时服务器失败'));
      });
    });
  }, [clearReconnectTimer, fetchRooms, playerId, showError]);

  const sendWs = useCallback(
    (type: string, payload?: Record<string, unknown>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, payload }));
        return;
      }
      if (
        activeRoomRef.current &&
        !leavingRoomRef.current &&
        activeJoinSessionRef.current
      ) {
        if (
          type !== 'room:toggle-ready' ||
          !pendingWsQueueRef.current.some((q) => q.type === 'room:toggle-ready')
        ) {
          pendingWsQueueRef.current.push({ type, payload });
        }
        void ensureSocketConnected().catch(() => {});
      }
    },
    [ensureSocketConnected]
  );

  // WebSocket heartbeat & visibility/online auto-resync while inside a room
  useEffect(() => {
    const pingInterval = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      } else if (
        activeRoomRef.current &&
        !leavingRoomRef.current &&
        activeJoinSessionRef.current
      ) {
        void ensureSocketConnected().catch(() => {});
      }
    }, 20_000);

    const handleResume = () => {
      if (
        document.visibilityState === 'visible' &&
        activeRoomRef.current &&
        !leavingRoomRef.current &&
        activeJoinSessionRef.current &&
        wsRef.current?.readyState !== WebSocket.OPEN
      ) {
        void ensureSocketConnected().catch(() => {});
      }
    };

    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      window.clearInterval(pingInterval);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [ensureSocketConnected]);

  useEffect(() => {
    void fetchScripts();
    void fetchRooms();
    void fetchPlatformPublic();

    // Support direct invite link ?room=XXXXXX or admin gate ?admin=1
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('room');
    const adminParam = params.get('admin');
    if (invite) {
      setRoomModalMode('join');
      setRoomModalCode(invite.toUpperCase());
      setRoomModalOpen(true);
    } else if (adminParam === '1') {
      setRoute('admin');
      void refreshAdminStatus(null);
    }

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchRooms();
    }, 10000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRooms, fetchScripts]);

  const handleUpdateProfile = useCallback((next: UserProfile) => {
    saveUserProfile(next);
    profileRef.current = next;
    setProfile(next);
    if (activeJoinSessionRef.current) {
      activeJoinSessionRef.current.name = next.nickname;
    }
    if (
      activeRoomRef.current &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      wsRef.current.send(
        JSON.stringify({
          type: 'room:update-profile',
          payload: {
            playerName: next.nickname,
            avatar: next.avatar,
            bio: next.bio,
            totalGames: next.stats.totalGames,
            winRate: getWinRate(next.stats),
          },
        })
      );
    }
  }, []);

  const handleSaveName = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 16);
      if (!cleaned) return;
      handleUpdateProfile({ ...profileRef.current, nickname: cleaned });
    },
    [handleUpdateProfile]
  );

  const handleOpenProfile = useCallback((tab: 'stats' | 'history' = 'stats') => {
    setProfileModalTab(tab);
    setProfileModalOpen(true);
  }, []);

  const handleSettleReview = useCallback(
    (room: RoomSnapshot): SettlementResult | null => {
      const result = recordGameSettlement(
        profileRef.current,
        room,
        profileRef.current.playerId
      );
      if (result && result.isNewRecord) {
        handleUpdateProfile(result.updatedProfile);
      }
      return result;
    },
    [handleUpdateProfile]
  );

  const handleUpdateSettlementTasks = useCallback(
    (
      settlementKey: string,
      completedCount: number,
      totalTasks: number
    ): void => {
      const updatedProfile = updateSettlementTaskCount(
        profileRef.current,
        settlementKey,
        completedCount,
        totalTasks
      );
      if (updatedProfile !== profileRef.current) {
        handleUpdateProfile(updatedProfile);
      }
    },
    [handleUpdateProfile]
  );

  const handleCreateRoom = async (params: {
    scriptId: string;
    name: string;
    assignMode: AssignMode;
    password: string;
    playerName: string;
  }) => {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scriptId: params.scriptId,
        name: params.name,
        assignMode: params.assignMode,
        password: params.password,
        hostId: playerId,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || '创建房间失败');
    }
    const data = await res.json();
    const roomListing: RoomListing = data.room;

    leavingRoomRef.current = false;
    activeJoinSessionRef.current = {
      roomId: roomListing.id,
      password: params.password,
      name: params.playerName,
      asSpectator: false,
    };
    const ws = await ensureSocketConnected();
    ws.send(
      JSON.stringify({
        type: 'room:join',
        payload: {
          roomId: roomListing.id,
          password: params.password,
          playerId,
          playerName: params.playerName,
          avatar: profileRef.current.avatar,
          bio: profileRef.current.bio,
          totalGames: profileRef.current.stats.totalGames,
          winRate: getWinRate(profileRef.current.stats),
        },
      })
    );
    window.history.replaceState({}, '', `?room=${roomListing.code}`);
    void fetchRooms();
  };

  const handleJoinByCode = async (params: {
    code: string;
    password: string;
    playerName: string;
    asSpectator?: boolean;
  }) => {
    const check = await fetch(`/api/rooms/code/${params.code}`);
    if (!check.ok) {
      const err = await check.json().catch(() => ({}));
      throw new Error(err.error || '未找到该房间');
    }
    const { room: listing } = await check.json();
    leavingRoomRef.current = false;
    activeJoinSessionRef.current = {
      roomId: listing.id,
      password: params.password,
      name: params.playerName,
      asSpectator: Boolean(params.asSpectator),
    };
    const ws = await ensureSocketConnected();
    ws.send(
      JSON.stringify({
        type: 'room:join',
        payload: {
          roomId: listing.id,
          password: params.password,
          playerId,
          playerName: params.playerName,
          avatar: profileRef.current.avatar,
          bio: profileRef.current.bio,
          totalGames: profileRef.current.stats.totalGames,
          winRate: getWinRate(profileRef.current.stats),
          asSpectator: Boolean(params.asSpectator),
        },
      })
    );
  };

  const handleQuickJoinRoom = (room: RoomListing) => {
    if (room.phase !== 'lobby') {
      showError('该房间游戏正在进行中，无法进入');
      return;
    }
    if (playerName && !room.hasPassword) {
      void handleJoinByCode({
        code: room.code,
        password: '',
        playerName,
      }).catch((err) => showError(err?.message || '加入房间失败'));
    } else {
      setRoomModalMode('join');
      setRoomModalCode(room.code);
      setRoomModalOpen(true);
    }
  };

  const handleRandomQuickJoin = () => {
    const eligible = rooms.filter(
      (r) => r.phase === 'lobby' && !r.hasPassword && r.playerCount < r.maxPlayers
    );
    if (eligible.length === 0) {
      showError('暂无可快速加入的公开房间');
      return;
    }
    const picked = eligible[Math.floor(Math.random() * eligible.length)];
    void handleJoinByCode({
      code: picked.code,
      password: '',
      playerName: playerName || '神秘侦探',
    }).catch((err) => showError(err?.message || '快速加入失败'));
  };

  const handleLeaveRoom = () => {
    leavingRoomRef.current = true;
    clearReconnectTimer();
    activeJoinSessionRef.current = null;
    pendingWsQueueRef.current = [];
    setScriptPickerRoomMode(false);
    sendWs('room:leave');
    voice.stopMic(true);
    setActiveRoom(null);
    setRoute('home');
    window.history.replaceState({}, '', window.location.pathname);
    void fetchRooms();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0D0E12] text-[#F2EDE4]">
      {toastError && (
        <div className="fixed top-4 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border border-[#B93838]/60 bg-[#1B1314]/95 px-4 py-2.5 text-center text-sm text-[#F2B5B5] shadow-xl backdrop-blur-md">
          {toastError}
        </div>
      )}

      <div className={route !== 'room' ? 'flex-1 pb-24 sm:pb-16' : 'flex-1'}>
      {route === 'home' && (
        <HomeLobby
          rooms={rooms}
          scripts={scripts}
          profile={profile}
          playedScriptIds={playedScriptIds}
          announcementText={platformConfig.announcementText}
          allowCreateRoom={platformConfig.allowPublicRoomCreation}
          onRefreshRooms={() => void fetchRooms()}
          onQuickJoin={handleRandomQuickJoin}
          onOpenCreateRoom={(sid) => {
            if (!platformConfig.allowPublicRoomCreation) {
              showError('管理员暂已关闭玩家创建房间功能');
              return;
            }
            if (!sid) {
              setScriptPickerRoomMode(false);
              setLibraryDetailId(null);
              setCreateFromLibraryMode(true);
              setRoute('library');
              return;
            }
            setRoomModalMode('create');
            setRoomModalScriptId(sid);
            setRoomModalOpen(true);
          }}
          onOpenJoinCode={() => {
            setRoomModalMode('join');
            setRoomModalCode('');
            setRoomModalOpen(true);
          }}
          onJoinRoom={handleQuickJoinRoom}
          onOpenLibrary={() => {
            setCreateFromLibraryMode(false);
            setRoute('library');
          }}
          onInspectScript={(sid) => {
            setCreateFromLibraryMode(false);
            setLibraryDetailId(sid);
            setRoute('library');
          }}
          onOpenProfile={() => handleOpenProfile('stats')}
        />
      )}

      {route === 'library' && (
        <ScriptLibrary
          scripts={scripts}
          playedScriptIds={playedScriptIds}
          initialDetailId={libraryDetailId}
          onClearInitialDetail={() => setLibraryDetailId(null)}
          onBackHome={() => {
            setScriptPickerRoomMode(false);
            setCreateFromLibraryMode(false);
            setRoute('home');
          }}
          onCreateRoom={(sid) => {
            if (!platformConfig.allowPublicRoomCreation) {
              showError('管理员暂已关闭玩家创建房间功能');
              return;
            }
            setRoomModalMode('create');
            setRoomModalScriptId(sid);
            setRoomModalOpen(true);
          }}
          onFetchScriptDetail={fetchScriptDetail}
          createRoomMode={createFromLibraryMode && !scriptPickerRoomMode}
          pickForRoomName={scriptPickerRoomMode && activeRoom ? activeRoom.name : undefined}
          currentRoomScriptId={
            scriptPickerRoomMode && activeRoom ? activeRoom.scriptId : undefined
          }
          onBackToRoom={
            scriptPickerRoomMode && activeRoom
              ? () => {
                  setScriptPickerRoomMode(false);
                  setRoute('room');
                }
              : undefined
          }
          onSelectScriptForRoom={
            scriptPickerRoomMode && activeRoom
              ? (sid) => {
                  sendWs('room:change-script', { scriptId: sid });
                  setScriptPickerRoomMode(false);
                  setRoute('room');
                }
              : undefined
          }
        />
      )}

      {route === 'admin' && (
        <AdminGate
          status={adminStatus}
          token={adminToken}
          scripts={scripts}
          onRefreshStatus={() => refreshAdminStatus()}
          onAuthenticated={handleAdminAuthenticated}
          onLogout={handleAdminLogout}
          onBackHome={() => setRoute('home')}
          onFetchAdminScript={fetchAdminScriptDetail}
          onSaveScript={saveScript}
          onDeleteScript={deleteScript}
          onSessionExpired={() => {
            setAdminToken(null);
            void refreshAdminStatus(null);
          }}
          onRoomsChanged={() => void fetchRooms()}
          onPlatformChanged={() => void fetchPlatformPublic()}
        />
      )}

      {route === 'room' && activeRoom && (
        <GameRoom
          room={activeRoom}
          scripts={scripts}
          selfId={playerId}
          profile={profile}
          allowVoiceChat={platformConfig.allowVoiceChat}
          voice={voice}
          sendWs={sendWs}
          onLeaveRoom={handleLeaveRoom}
          onOpenReplaceScript={() => {
            setScriptPickerRoomMode(true);
            setRoute('library');
          }}
          onOpenProfile={handleOpenProfile}
          onSettleReview={handleSettleReview}
          onUpdateSettlementTasks={handleUpdateSettlementTasks}
        />
      )}

      {roomModalOpen && (
        <CreateRoomModal
          scripts={scripts}
          playedScriptIds={playedScriptIds}
          initialScriptId={roomModalScriptId}
          initialMode={roomModalMode}
          initialCode={roomModalCode}
          playerName={playerName}
          onSavePlayerName={handleSaveName}
          onClose={() => setRoomModalOpen(false)}
          onCreateRoom={handleCreateRoom}
          onJoinByCode={handleJoinByCode}
        />
      )}

      {profileModalOpen && (
        <UserProfileModal
          profile={profile}
          initialTab={profileModalTab}
          onUpdateProfile={handleUpdateProfile}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      </div>

      {route !== 'room' && (
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2A2F3D]/80 bg-[#0D0E12]/95 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] backdrop-blur-md">
          <div className="flex w-full flex-col items-center justify-between gap-3 px-4 text-center text-xs text-[#6B7080] sm:flex-row sm:px-6 sm:text-left lg:px-8">
            <span className="font-display tracking-[0.14em] text-[#9EA2AE]">
              谜局 · 在线多人剧本杀
            </span>
            <div className="flex items-center gap-4">
              <span>支持 WebRTC 实时语音连麦、多人同步搜证与投票复盘</span>
              <button
                onClick={openAdminGate}
                className="text-[#5A5F6E] transition-colors hover:text-[#9EA2AE] whitespace-nowrap"
              >
                管理员入口
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
