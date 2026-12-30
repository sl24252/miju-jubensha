import { useCallback, useEffect, useState } from 'react';
import {
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserMinus,
  AlertTriangle,
  Users,
} from 'lucide-react';
import type { AdminRoomDetail, GamePhase } from '../types/game';
import { PHASE_LABELS } from '../lib/assets';

interface AdminRoomsPanelProps {
  token: string;
  onUnauthorized: () => void;
  onRoomsChanged?: () => void;
}

const PHASES: GamePhase[] = [
  'lobby',
  'reading',
  'searching',
  'discussion',
  'voting',
  'review',
];

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

export function AdminRoomsPanel({
  token,
  onUnauthorized,
  onRoomsChanged,
}: AdminRoomsPanelProps) {
  const [rooms, setRooms] = useState<AdminRoomDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2800);
  };

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/rooms', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || '加载房间列表失败');
        return;
      }
      const data = await res.json();
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch {
      setError('网络请求失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void fetchRooms();
  }, [fetchRooms]);

  const handlePhaseChange = async (roomId: string, phase: GamePhase) => {
    setBusyId(roomId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/rooms/${roomId}/phase`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phase }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || '切换阶段失败');
        return;
      }
      showNotice(`已切换房间阶段至「${PHASE_LABELS[phase]}」`);
      await fetchRooms();
      onRoomsChanged?.();
    } catch {
      setError('切换阶段失败，请检查网络连接');
    } finally {
      setBusyId(null);
    }
  };

  const requestResetRoom = (room: AdminRoomDetail) => {
    setConfirmState({
      title: '确认重置房间对局',
      description: `即将把房间「${room.name}」（${room.code}）重置为候场选角状态，并清空本局已搜证线索和投票进度。是否继续？`,
      confirmLabel: '确认重置',
      onConfirm: async () => {
        setBusyId(room.id);
        try {
          const res = await fetch(`/api/admin/rooms/${room.id}/reset`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.status === 401) {
            onUnauthorized();
            return;
          }
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            setError(data.error || '重置房间失败');
            return;
          }
          showNotice(`已重置房间「${room.name}」`);
          await fetchRooms();
          onRoomsChanged?.();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const requestCloseRoom = (room: AdminRoomDetail) => {
    setConfirmState({
      title: '确认关闭并解散房间',
      description: `关闭后房间「${room.name}」（${room.code}）内的 ${room.playerCount} 名玩家将被移出，房间数据立即清理且无法恢复。`,
      confirmLabel: '确认关闭房间',
      danger: true,
      onConfirm: async () => {
        setBusyId(room.id);
        try {
          const res = await fetch(`/api/admin/rooms/${room.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.status === 401) {
            onUnauthorized();
            return;
          }
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            setError(data.error || '关闭房间失败');
            return;
          }
          showNotice(`已关闭房间「${room.name}」`);
          await fetchRooms();
          onRoomsChanged?.();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const requestKickPlayer = (room: AdminRoomDetail, playerId: string, playerName: string) => {
    setConfirmState({
      title: '确认移出玩家',
      description: `确定将玩家「${playerName}」从房间「${room.name}」中移出吗？`,
      confirmLabel: '确认移出',
      danger: true,
      onConfirm: async () => {
        setBusyId(room.id);
        try {
          const res = await fetch(
            `/api/admin/rooms/${room.id}/players/${encodeURIComponent(playerId)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (res.status === 401) {
            onUnauthorized();
            return;
          }
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            setError(data.error || '移出玩家失败');
            return;
          }
          showNotice(`已移出玩家「${playerName}」`);
          await fetchRooms();
          onRoomsChanged?.();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  return (
    <div className="animate-fade-in w-full px-5 py-5 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            房间管理
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE]">
            查看所有运行中的游戏房间，可切换阶段、重置对局、移出玩家或强制关闭房间。
          </p>
        </div>
        <div className="flex items-center gap-3">
          {notice && <span className="text-xs text-[#9AD0AB]">{notice}</span>}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
          <button
            onClick={() => void fetchRooms()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3.5 py-2 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新房间
          </button>
        </div>
      </div>

      {loading && rooms.length === 0 ? (
        <div className="mt-6 space-y-3">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-[#2A2F3D] bg-[#151820]"
            />
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#2A2F3D] bg-[#151820] py-16 text-center text-sm text-[#9EA2AE]">
          当前没有任何开放中的游戏房间。
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-5"
            >
              <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 lg:flex-row lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-lg font-semibold text-[#F2EDE4]">
                      {room.name}
                    </h2>
                    {room.hasPassword && (
                      <Lock
                        className="h-3.5 w-3.5 text-[#C8A25A]"
                        aria-label="设有密码"
                      />
                    )}
                    <span className="font-mono text-xs text-[#C8A25A]">
                      {room.code}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9EA2AE] tabular-nums">
                    <span className="text-[#C5C7CF]">{room.scriptTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      第 {room.round}/{room.totalRounds} 轮
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {room.playerCount}/{room.maxPlayers} 人
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      创建于{' '}
                      {new Date(room.createdAt).toLocaleString('zh-CN', {
                        hour12: false,
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="切换房间阶段"
                    disabled={busyId === room.id}
                    value={room.phase}
                    onChange={(e) =>
                      void handlePhaseChange(room.id, e.target.value as GamePhase)
                    }
                    className="rounded-md border border-[#3D4457] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none disabled:opacity-50"
                  >
                    {PHASES.map((ph) => (
                      <option key={ph} value={ph}>
                        阶段：{PHASE_LABELS[ph]}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={busyId === room.id}
                    onClick={() => requestResetRoom(room)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#3D4457] px-3 py-1.5 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] hover:text-[#C8A25A] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重置对局
                  </button>
                  <button
                    disabled={busyId === room.id}
                    onClick={() => requestCloseRoom(room)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#B93838]/60 bg-[#B93838]/12 px-3 py-1.5 text-xs text-[#F2B5B5] transition-colors hover:bg-[#B93838]/25 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    关闭房间
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs text-[#9EA2AE]">
                  <Users className="h-3.5 w-3.5" />
                  当前成员（{room.players.length}）
                </div>
                {room.players.length === 0 ? (
                  <p className="text-xs text-[#6B7080]">暂无玩家在房间内</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {room.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#F2EDE4]">
                            {p.name}
                            {p.isHost && (
                              <span className="ml-1.5 text-[#C8A25A]">房主</span>
                            )}
                            {!p.connected && (
                              <span className="ml-1.5 text-[#6B7080]">离线</span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-[#9EA2AE]">
                            {p.characterName ? `角色：${p.characterName}` : '未选角'}
                            {room.phase === 'lobby' &&
                              (p.ready ? ' · 已准备' : ' · 等待中')}
                            {room.phase === 'voting' &&
                              (p.hasVoted ? ' · 已投票' : ' · 未投票')}
                          </div>
                        </div>
                        <button
                          disabled={busyId === room.id}
                          onClick={() => requestKickPlayer(room, p.id, p.name)}
                          title="移出玩家"
                          className="shrink-0 rounded p-1.5 text-[#9EA2AE] transition-colors hover:bg-[#B93838]/15 hover:text-[#F2B5B5] disabled:opacity-40"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-fade-in w-full max-w-md rounded-xl border border-[#2A2F3D] bg-[#151820] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  confirmState.danger
                    ? 'bg-[#B93838]/15 text-[#F2B5B5]'
                    : 'bg-[#C8A25A]/15 text-[#C8A25A]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F2EDE4]">
                  {confirmState.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C5C7CF]">
                  {confirmState.description}
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setConfirmState(null)}
                className="rounded-md px-4 py-2 text-xs text-[#9EA2AE] hover:text-[#F2EDE4]"
              >
                取消
              </button>
              <button
                onClick={() => {
                  const action = confirmState.onConfirm;
                  setConfirmState(null);
                  void action();
                }}
                className={`rounded-md px-4 py-2 text-xs font-medium ${
                  confirmState.danger
                    ? 'bg-[#B93838] text-[#F2EDE4] hover:bg-[#CC4646]'
                    : 'bg-[#C8A25A] text-[#0D0E12] hover:bg-[#D8B571]'
                }`}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
