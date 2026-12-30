import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  History,
  Pencil,
  Radar,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/game';
import {
  compressAvatarImage,
  getRandomNickname,
  getTaskRate,
  getVoteAccuracy,
  getWinRate,
} from '../lib/profile';
import { ProfileAvatar } from './ProfileAvatar';

type ProfileTab = 'stats' | 'history';

interface UserProfileModalProps {
  profile: UserProfile;
  initialTab?: ProfileTab;
  onUpdateProfile: (next: UserProfile) => void;
  onClose: () => void;
}

function StatsRadarChart({
  totalGames,
  winRate,
  voteAccuracy,
  taskRate,
  mvpCount,
}: {
  totalGames: number;
  winRate: number;
  voteAccuracy: number;
  taskRate: number;
  mvpCount: number;
}) {
  const axes = useMemo(() => {
    const expScore = Math.min(100, Math.round((totalGames / 10) * 100));
    const mvpScore =
      totalGames > 0 ? Math.min(100, Math.round((mvpCount / totalGames) * 150)) : 0;
    return [
      { label: '场次', value: expScore },
      { label: '胜率', value: winRate },
      { label: '投凶', value: voteAccuracy },
      { label: '任务', value: taskRate },
      { label: 'MVP', value: mvpScore },
    ];
  }, [totalGames, winRate, voteAccuracy, taskRate, mvpCount]);

  const cx = 110;
  const cy = 104;
  const radius = 66;
  const count = axes.length;

  const pointAt = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const gridRings = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes
    .map((axis, i) => {
      const pt = pointAt(i, Math.max(0.08, axis.value / 100));
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-4">
      <div className="mb-1 text-xs font-medium tracking-wider text-[#C8A25A]">
        五维推理雷达
      </div>
      <svg viewBox="0 0 220 204" className="h-48 w-full max-w-[240px]" aria-label="玩家战绩五维雷达图">
        {gridRings.map((ring) => {
          const pts = axes
            .map((_, i) => {
              const pt = pointAt(i, ring);
              return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="#2A2F3D"
              strokeWidth={ring === 1 ? 1.2 : 0.8}
            />
          );
        })}
        {axes.map((_, i) => {
          const outer = pointAt(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="#2A2F3D"
              strokeWidth={0.8}
            />
          );
        })}
        <polygon
          points={dataPoints}
          fill="rgba(200, 162, 90, 0.24)"
          stroke="#C8A25A"
          strokeWidth={1.8}
        />
        {axes.map((axis, i) => {
          const dot = pointAt(i, Math.max(0.08, axis.value / 100));
          const lbl = pointAt(i, 1.26);
          return (
            <g key={axis.label}>
              <circle cx={dot.x} cy={dot.y} r={3} fill="#E7D3A5" />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#C5C7CF"
                fontSize={10}
              >
                {axis.label}
              </text>
              <text
                x={lbl.x}
                y={lbl.y + 12}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#C8A25A"
                fontSize={9}
              >
                {axis.value}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function UserProfileModal({
  profile,
  initialTab = 'stats',
  onUpdateProfile,
  onClose,
}: UserProfileModalProps) {
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [nickname, setNickname] = useState(profile.nickname);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [editingNickname, setEditingNickname] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const winRate = getWinRate(profile.stats);
  const voteAccuracy = getVoteAccuracy(profile.stats);
  const taskRate = getTaskRate(profile.stats);

  const showNotice = (msg: string) => {
    setErrorNotice(null);
    setSaveNotice(msg);
    window.setTimeout(() => setSaveNotice(null), 2400);
  };

  const showError = (msg: string) => {
    setSaveNotice(null);
    setErrorNotice(msg);
    window.setTimeout(() => setErrorNotice(null), 3000);
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const dataUrl = await compressAvatarImage(file);
      setAvatar(dataUrl);
      const next: UserProfile = {
        ...profile,
        nickname: nickname.trim().slice(0, 16) || profile.nickname,
        avatar: dataUrl,
        bio: '',
      };
      onUpdateProfile(next);
      showNotice('头像已更新并同步');
    } catch (err: any) {
      showError(err?.message || '头像上传失败，请重试');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = () => {
    const cleanedName = nickname.trim() || getRandomNickname();
    const next: UserProfile = {
      ...profile,
      nickname: cleanedName.slice(0, 16),
      avatar,
      bio: '',
    };
    setNickname(next.nickname);
    setEditingNickname(false);
    onUpdateProfile(next);
    showNotice('档案已保存并同步');
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.playerId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showError('复制失败，请手动选中复制');
    }
  };

  const formatPlayedAt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/78 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-fade-in flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#2A2F3D] bg-[#12141B] shadow-2xl sm:h-auto sm:max-h-[88dvh] sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Profile Header */}
        <div className="relative shrink-0 border-b border-[#2A2F3D] bg-gradient-to-r from-[#1B1813] via-[#151820] to-[#12141B] px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div className="relative shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleAvatarFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  title="点击上传自定义头像"
                  aria-label="点击上传自定义头像"
                  className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A] disabled:opacity-60"
                >
                  <ProfileAvatar
                    avatarId={avatar}
                    sizeClass="h-12 w-12 sm:h-14 sm:w-14"
                    textClass="text-2xl sm:text-3xl"
                    alt={nickname}
                  />
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-4 w-4 text-[#F2EDE4]" />
                  </span>
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#12141B] bg-[#C8A25A] text-[#0D0E12] shadow">
                    <Camera className="h-2.5 w-2.5" />
                  </span>
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  {editingNickname ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            setEditingNickname(false);
                          }
                        }}
                        maxLength={16}
                        autoFocus
                        placeholder="输入昵称"
                        className="min-w-0 max-w-[180px] flex-1 rounded-md border border-[#C8A25A] bg-[#0D0E12] px-2.5 py-1 text-sm font-medium text-[#F2EDE4] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingNickname(false)}
                        title="完成编辑昵称"
                        aria-label="完成编辑昵称"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#C8A25A]/55 bg-[#C8A25A]/15 text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <h2 className="truncate font-display text-lg font-bold text-[#F2EDE4] sm:text-xl">
                        {nickname || profile.nickname}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setEditingNickname(true)}
                        title="修改昵称"
                        aria-label="修改昵称"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#9EA2AE] transition-colors hover:bg-[#2A2F3D] hover:text-[#E7D3A5]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyId()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#9EA2AE] transition-colors hover:text-[#E7D3A5]"
                    title="点击复制玩家 ID"
                  >
                    <span>ID: {profile.playerId}</span>
                    {copiedId ? (
                      <Check className="h-3 w-3 text-[#7CA88A]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="rounded-lg bg-[#C8A25A] px-3 py-1.5 text-xs font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] whitespace-nowrap"
              >
                保存
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭个人档案中心"
                className="rounded-lg border border-[#2A2F3D] bg-[#0D0E12]/70 p-2 text-[#9EA2AE] transition-colors hover:border-[#C8A25A]/60 hover:text-[#F2EDE4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D0E12] p-1">
            {(
              [
                { id: 'stats', label: '战绩雷达', icon: Radar },
                { id: 'history', label: `历史足迹 (${profile.playedScripts.length})`, icon: History },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#C8A25A] text-[#0D0E12]'
                      : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Save / Error Notice Banner */}
        {saveNotice && (
          <div className="shrink-0 border-b border-[#7CA88A]/40 bg-[#17241C] px-4 py-2 text-center text-xs text-[#9AD0AB]">
            {saveNotice}
          </div>
        )}
        {errorNotice && (
          <div className="shrink-0 border-b border-[#B93838]/40 bg-[#251517] px-4 py-2 text-center text-xs text-[#F2B5B5]">
            {errorNotice}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6">
          {/* TAB 1: Stats Radar */}
          {tab === 'stats' && (
            <div className="space-y-5">
              {/* Core Stat Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-3.5 text-center">
                  <div className="text-[11px] text-[#8D92A0]">总场次</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#F2EDE4] tabular-nums">
                    {profile.stats.totalGames}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6B7080]">
                    MVP {profile.stats.mvpCount} 次
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-3.5 text-center">
                  <div className="text-[11px] text-[#8D92A0]">胜率</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#C8A25A] tabular-nums">
                    {winRate}%
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6B7080]">
                    胜 {profile.stats.wins} 场
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-3.5 text-center">
                  <div className="text-[11px] text-[#8D92A0]">投凶准确率</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#8FB4D9] tabular-nums">
                    {voteAccuracy}%
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6B7080]">
                    命中 {profile.stats.correctVotes} 次
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-3.5 text-center">
                  <div className="text-[11px] text-[#8D92A0]">任务达成率</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#7CA88A] tabular-nums">
                    {taskRate}%
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6B7080]">
                    {profile.stats.completedTasks}/{profile.stats.totalTasks} 项
                  </div>
                </div>
              </div>

              <StatsRadarChart
                totalGames={profile.stats.totalGames}
                winRate={winRate}
                voteAccuracy={voteAccuracy}
                taskRate={taskRate}
                mvpCount={profile.stats.mvpCount}
              />
            </div>
          )}

          {/* TAB 2: History & Anti-Spoiler */}
          {tab === 'history' && (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-lg border border-[#C8A25A]/30 bg-[#1B1813]/70 px-3.5 py-2.5 text-xs text-[#E7D3A5]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C8A25A]" />
                <span>
                  凡是下方已记录的剧本，均会在首页与选本列表中自动标注「已玩过（防剧透）」，避免重复开局影响体验。
                </span>
              </div>

              {profile.playedScripts.length === 0 ? (
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0D0E12] py-14 text-center">
                  <p className="text-sm text-[#C5C7CF]">暂无历史足迹</p>
                  <p className="mt-1 text-xs text-[#6B7080]">
                    完成一场剧本杀复盘后，你的角色与结局将自动记录在这里。
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {profile.playedScripts.map((rec, idx) => (
                    <div
                      key={`${rec.settlementKey ?? rec.scriptId}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#2A2F3D] bg-[#0D0E12] p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-sm font-semibold text-[#F2EDE4]">
                            {rec.scriptTitle}
                          </span>
                          <span className="rounded border border-[#3D4457] bg-[#151820] px-1.5 py-0.5 text-[10px] text-[#C5C7CF]">
                            {rec.roleName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#8D92A0]">
                          <span>{formatPlayedAt(rec.playedAt)}</span>
                          {typeof rec.totalTasks === 'number' && rec.totalTasks > 0 && (
                            <span className="tabular-nums">
                              任务 {rec.completedTasks ?? 0}/{rec.totalTasks}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          rec.won
                            ? 'border-[#7CA88A]/55 bg-[#7CA88A]/15 text-[#9AD0AB]'
                            : 'border-[#3D4457] bg-[#151820] text-[#9EA2AE]'
                        }`}
                      >
                        {rec.result}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
