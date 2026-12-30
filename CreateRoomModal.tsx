import { useState } from 'react';
import { X, Lock, ShieldAlert } from 'lucide-react';
import type { AssignMode, ScriptSummary } from '../types/game';
import { SafeImage } from './SafeImage';

interface CreateRoomModalProps {
  scripts: ScriptSummary[];
  playedScriptIds?: Set<string>;
  initialScriptId?: string;
  initialMode?: 'create' | 'join';
  initialCode?: string;
  playerName: string;
  onSavePlayerName: (name: string) => void;
  onClose: () => void;
  onCreateRoom: (params: {
    scriptId: string;
    name: string;
    assignMode: AssignMode;
    password: string;
    playerName: string;
  }) => Promise<void>;
  onJoinByCode: (params: {
    code: string;
    password: string;
    playerName: string;
    asSpectator?: boolean;
  }) => Promise<void>;
}

export function CreateRoomModal({
  scripts,
  playedScriptIds,
  initialScriptId,
  initialMode = 'create',
  initialCode = '',
  playerName: initialPlayerName,
  onSavePlayerName: _onSavePlayerName,
  onClose,
  onCreateRoom,
  onJoinByCode,
}: CreateRoomModalProps) {
  const mode = initialMode;
  const [scriptId, setScriptId] = useState(
    initialScriptId || scripts[0]?.id || ''
  );
  const [roomName, setRoomName] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [joinPassword, setJoinPassword] = useState('');
  const [asSpectator, setAsSpectator] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedScript = scripts.find((s) => s.id === scriptId);
  const orderedScripts = initialScriptId
    ? [
        ...scripts.filter((s) => s.id === initialScriptId),
        ...scripts.filter((s) => s.id !== initialScriptId),
      ]
    : scripts;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = initialPlayerName.trim() || '神秘侦探';
    setSubmitting(true);
    try {
      if (mode === 'create') {
        if (!scriptId) {
          setError('请先选择一个剧本');
          return;
        }
        await onCreateRoom({
          scriptId,
          name: roomName.trim() || `${selectedScript?.title ?? '推理'} · 房间`,
          assignMode: 'manual',
          password,
          playerName: trimmedName,
        });
      } else {
        const cleaned = inviteCode.replace(/\D/g, '').slice(0, 4);
        if (cleaned.length !== 4) {
          setError('请输入有效的4位数字房间邀请码');
          return;
        }
        await onJoinByCode({
          code: cleaned,
          password: joinPassword,
          playerName: trimmedName,
          asSpectator,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || '操作失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="animate-fade-in max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#2A2F3D] bg-[#151820] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2A2F3D] px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="font-display text-base font-semibold text-[#F2EDE4]">
            {mode === 'create' ? '创建房间' : '邀请码加入'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="rounded-md p-1.5 text-[#9EA2AE] hover:bg-[#1D212C] hover:text-[#F2EDE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:space-y-5 sm:p-6">
          {mode === 'create' ? (
            <>
              <div>
                <label className="mb-1.5 block text-sm text-[#9EA2AE]">
                  选择剧本
                </label>
                <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1">
                  {orderedScripts.map((sc) => {
                    const active = sc.id === scriptId;
                    return (
                      <button
                        type="button"
                        key={sc.id}
                        onClick={() => setScriptId(sc.id)}
                        className={`flex items-center gap-3 rounded-lg border p-2 text-left transition-colors ${
                          active
                            ? 'border-[#C8A25A] bg-[#C8A25A]/10'
                            : 'border-[#2A2F3D] bg-[#0D0E12] hover:border-[#3D4457]'
                        }`}
                      >
                        <SafeImage
                          src={sc.coverUrl}
                          alt={sc.title}
                          className="h-12 w-20 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-[#F2EDE4]">
                              {sc.title}
                            </span>
                            {playedScriptIds?.has(sc.id) && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#C8A25A]/55 bg-[#C8A25A]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#E7D3A5] whitespace-nowrap">
                                <ShieldAlert className="h-2.5 w-2.5 text-[#C8A25A]" />
                                已玩过
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-[#9EA2AE] tabular-nums">
                            {sc.maxPlayers}人本 · {sc.difficulty} · {sc.duration}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm text-[#9EA2AE]">
                    房间名称（选填）
                  </label>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={
                      selectedScript
                        ? `${selectedScript.title}`
                        : '输入房间名称'
                    }
                    maxLength={28}
                    className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-[#9EA2AE]">
                    房间密码（选填）
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#5A5F6E]" />
                    <input
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="留空为公开房间"
                      maxLength={12}
                      className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] py-2.5 pl-9 pr-3.5 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm text-[#9EA2AE]">
                    房间邀请码
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={inviteCode}
                    onChange={(e) =>
                      setInviteCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="4位数字"
                    maxLength={4}
                    className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 font-mono text-sm tracking-widest text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-[#9EA2AE]">
                    房间密码（如设有）
                  </label>
                  <input
                    type="text"
                    value={joinPassword}
                    onChange={(e) => setJoinPassword(e.target.value)}
                    placeholder="公开房间可留空"
                    maxLength={12}
                    className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 text-xs text-[#C5C7CF] transition-colors hover:border-[#3D4457]">
                <input
                  type="checkbox"
                  checked={asSpectator}
                  onChange={(e) => setAsSpectator(e.target.checked)}
                  className="accent-[#C8A25A]"
                />
                <span>观战</span>
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#B93838]/50 bg-[#B93838]/12 px-3.5 py-2 text-sm text-[#F2B5B5]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#2A2F3D] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-4 py-2 text-sm text-[#9EA2AE] transition-colors hover:text-[#F2EDE4]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#C8A25A] px-5 py-2 text-sm font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] disabled:opacity-50"
            >
              {submitting
                ? '处理中…'
                : mode === 'create'
                  ? '创建房间'
                  : '加入房间'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
