import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gamepad2,
  Lock,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
} from 'lucide-react';
import type {
  PlatformStatsOverview,
  ScriptDef,
  ScriptSummary,
} from '../types/game';
import { SceneWorkshop } from './SceneWorkshop';
import { AdminRoomsPanel } from './AdminRoomsPanel';
import {
  AdminOrdersPanel,
  AdminReportsPanel,
  AdminSettingsPanel,
  AdminStatsPanel,
  AdminUsersPanel,
} from './AdminModules';

interface AdminStatus {
  configured: boolean;
  authenticated: boolean;
  envManaged: boolean;
}

export type AdminModuleId =
  | 'overview'
  | 'users'
  | 'scripts'
  | 'games'
  | 'orders'
  | 'reports'
  | 'stats'
  | 'settings';

interface AdminGateProps {
  status: AdminStatus | null;
  token: string | null;
  scripts: ScriptSummary[];
  onRefreshStatus: () => Promise<void>;
  onAuthenticated: (token: string) => void;
  onLogout: () => Promise<void>;
  onBackHome: () => void;
  onFetchAdminScript: (id: string) => Promise<ScriptDef | null>;
  onSaveScript: (script: ScriptDef) => Promise<ScriptDef>;
  onDeleteScript: (id: string) => Promise<void>;
  onSessionExpired: () => void;
  onRoomsChanged?: () => void;
  onPlatformChanged?: () => void;
}

export function AdminGate({
  status,
  token,
  scripts,
  onRefreshStatus,
  onAuthenticated,
  onLogout,
  onBackHome,
  onFetchAdminScript,
  onSaveScript,
  onDeleteScript,
  onSessionExpired,
  onRoomsChanged,
  onPlatformChanged,
}: AdminGateProps) {
  const [adminTab, setAdminTab] = useState<AdminModuleId>('overview');
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [overview, setOverview] = useState<PlatformStatsOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    if (!token || !status?.authenticated) return;
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setOverview(data.overview ?? null);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [token, status?.authenticated, onSessionExpired]);

  useEffect(() => {
    if (token && status?.authenticated) {
      void fetchOverview();
    }
  }, [token, status?.authenticated, fetchOverview]);

  if (token && status?.authenticated) {
    const architectureModules: Array<{
      id: Exclude<AdminModuleId, 'overview'>;
      title: string;
      subtitle: string;
      icon: typeof Users;
      metric: string;
    }> = [
      {
        id: 'users',
        title: '用户管理',
        subtitle: '玩家账号与权限',
        icon: Users,
        metric: overview ? `${overview.totalUsers} 名玩家` : '—',
      },
      {
        id: 'scripts',
        title: '剧本管理',
        subtitle: '剧本与角色内容',
        icon: BookOpen,
        metric: `${scripts.length} 部剧本`,
      },
      {
        id: 'games',
        title: '游戏管理',
        subtitle: '房间与游戏进度',
        icon: Gamepad2,
        metric: overview ? `${overview.activeRooms} 间活跃` : '—',
      },
      {
        id: 'orders',
        title: '订单管理',
        subtitle: '购买与交易记录',
        icon: ShoppingCart,
        metric: overview ? `${overview.totalOrders} 笔订单` : '—',
      },
      {
        id: 'reports',
        title: '举报管理',
        subtitle: '违规及投诉处理',
        icon: Flag,
        metric: overview
          ? overview.pendingReports > 0
            ? `${overview.pendingReports} 待处理`
            : `${overview.totalReports} 条记录`
          : '—',
      },
      {
        id: 'stats',
        title: '数据统计',
        subtitle: '平台运营数据',
        icon: BarChart3,
        metric: overview ? `${overview.gamesCreated} 次开局` : '—',
      },
      {
        id: 'settings',
        title: '系统设置',
        subtitle: '权限与平台配置',
        icon: Settings,
        metric: '全局配置',
      },
    ];

    const navItems: Array<{
      id: Exclude<AdminModuleId, 'overview'>;
      label: string;
      icon: typeof Users;
      badge?: number;
    }> = architectureModules.map((m) => ({
      id: m.id,
      label: m.title,
      icon: m.icon,
      badge:
        m.id === 'reports' && overview && overview.pendingReports > 0
          ? overview.pendingReports
          : undefined,
    }));

    const showSidebar = adminTab !== 'overview' && sidebarVisible;

    return (
      <div className="min-h-dvh bg-[#0D0E12]">
        {/* Top Admin Header Strip */}
        <div className="border-b border-[#2A2F3D] bg-[#12141B]">
          <div className="flex w-full items-center justify-between gap-4 px-4 py-3 text-xs sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setAdminTab('overview')}
                className="inline-flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
              >
                <ShieldCheck className="h-4 w-4 text-[#C8A25A]" />
                <span className="font-display text-sm font-semibold text-[#F2EDE4]">
                  剧本杀后台管理系统
                </span>
                <span className="text-[#6B7080]">·</span>
                <span className="text-[#9EA2AE]">Admin Dashboard</span>
              </button>

              {adminTab !== 'overview' && (
                <button
                  type="button"
                  onClick={() => setAdminTab('overview')}
                  className="inline-flex items-center gap-1 rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1 text-[11px] text-[#C5C7CF] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3 w-3" />
                  返回主界面
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => void onLogout()}
                className="text-[#F2B5B5] transition-colors hover:text-[#FFD4D4] whitespace-nowrap"
              >
                退出管理
              </button>
            </div>
          </div>
        </div>

        <div
          className={`relative grid w-full grid-cols-1 ${
            showSidebar ? 'lg:grid-cols-[240px_1fr]' : ''
          }`}
        >
          {/* Left Sidebar Rail (Hidden on main screen; collapsible inside sub-modules) */}
          {showSidebar && (
            <aside className="relative border-b border-[#2A2F3D] bg-[#111319] p-3 sm:p-4 lg:min-h-[calc(100dvh-49px)] lg:border-b-0 lg:border-r">
              <nav className="flex flex-row gap-1.5 overflow-x-auto lg:flex-col">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = adminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setAdminTab(item.id)}
                      className={`flex items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-left text-xs transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#C8A25A]/15 font-medium text-[#E7D3A5]'
                          : 'text-[#9EA2AE] hover:bg-[#181C26] hover:text-[#F2EDE4]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="font-mono text-[11px] font-semibold text-[#F2B5B5] tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* Sidebar Toggle Icon Handle (vertically centered on left sidebar edge) */}
          {adminTab !== 'overview' && (
            <button
              type="button"
              onClick={() => setSidebarVisible((v) => !v)}
              title={sidebarVisible ? '隐藏导航' : '显示导航'}
              aria-label={sidebarVisible ? '隐藏导航' : '显示导航'}
              className={`z-30 flex items-center justify-center border border-[#2A2F3D] bg-[#151820] text-[#9EA2AE] shadow-md transition-colors hover:border-[#C8A25A] hover:bg-[#1B202C] hover:text-[#E7D3A5] ${
                sidebarVisible
                  ? 'mx-auto -mt-px h-5 w-12 rounded-b-md border-t-0 lg:fixed lg:left-[240px] lg:top-1/2 lg:m-0 lg:h-12 lg:w-5 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-md lg:border-t'
                  : 'mx-auto h-5 w-12 rounded-b-md border-t-0 lg:fixed lg:left-0 lg:top-1/2 lg:m-0 lg:h-12 lg:w-5 lg:-translate-y-1/2 lg:rounded-b-none lg:rounded-r-md lg:border-t lg:border-l-0'
              }`}
            >
              {sidebarVisible ? (
                <ChevronLeft className="h-3.5 w-3.5 rotate-90 lg:rotate-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 rotate-90 lg:rotate-0" />
              )}
            </button>
          )}

          {/* Main Admin Viewport */}
          <div className="min-w-0">
            {adminTab === 'overview' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <div className="rounded-xl border border-[#2A2F3D] bg-[#0B0C10] p-4 sm:p-6">
                  <div className="flex flex-col items-center text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C8A25A]/45 bg-[#C8A25A]/10 text-[#C8A25A]">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <h1 className="mt-3 font-display text-2xl font-bold text-[#F2EDE4]">
                      剧本杀后台管理系统
                    </h1>
                    <p className="mt-1 text-xs tracking-wider text-[#9EA2AE]">
                      Admin Dashboard
                    </p>
                    <ArrowDown className="mt-3 h-4 w-4 text-[#6B7080]" />
                  </div>

                  {/* 2-Column Module Architecture Hub */}
                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {architectureModules.map((mod) => {
                      const Icon = mod.icon;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => setAdminTab(mod.id)}
                          className={`group flex items-center justify-between gap-4 rounded-xl border border-[#2A2F3D] bg-[#12141B] p-5 text-left transition-colors hover:border-[#C8A25A]/70 hover:bg-[#171A23] ${
                            architectureModules.length % 2 === 1 ? 'md:last:col-span-2' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5 text-base font-semibold text-[#F2EDE4] group-hover:text-[#E7D3A5]">
                              <Icon className="h-4 w-4 shrink-0 text-[#C8A25A]" />
                              <span>{mod.title}</span>
                            </div>
                            <p className="mt-1.5 text-xs text-[#9EA2AE]">
                              {mod.subtitle}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-[#C8A25A] tabular-nums">
                            {mod.metric}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {adminTab === 'users' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <AdminUsersPanel
                  token={token}
                  onUnauthorized={onSessionExpired}
                  onChanged={() => void fetchOverview()}
                />
              </div>
            )}

            {adminTab === 'scripts' && (
              <SceneWorkshop
                scripts={scripts}
                onFetchScript={onFetchAdminScript}
                onSaveScript={async (sc) => {
                  const saved = await onSaveScript(sc);
                  void fetchOverview();
                  return saved;
                }}
                onDeleteScript={async (id) => {
                  await onDeleteScript(id);
                  void fetchOverview();
                }}
              />
            )}

            {adminTab === 'games' && (
              <AdminRoomsPanel
                token={token}
                onUnauthorized={onSessionExpired}
                onRoomsChanged={() => {
                  onRoomsChanged?.();
                  void fetchOverview();
                }}
              />
            )}

            {adminTab === 'orders' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <AdminOrdersPanel
                  token={token}
                  scripts={scripts}
                  onUnauthorized={onSessionExpired}
                  onChanged={() => void fetchOverview()}
                />
              </div>
            )}

            {adminTab === 'reports' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <AdminReportsPanel
                  token={token}
                  onUnauthorized={onSessionExpired}
                  onChanged={() => void fetchOverview()}
                />
              </div>
            )}

            {adminTab === 'stats' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <AdminStatsPanel
                  overview={overview}
                  loading={loadingOverview}
                  onRefresh={() => void fetchOverview()}
                />
              </div>
            )}

            {adminTab === 'settings' && (
              <div className="animate-fade-in px-4 py-5 sm:px-6 lg:px-8">
                <AdminSettingsPanel
                  token={token}
                  onUnauthorized={onSessionExpired}
                  onChanged={() => {
                    void fetchOverview();
                    onPlatformChanged?.();
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isSetup = status ? !status.configured : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.trim().length < 6) {
      setError('管理员密码长度至少为 6 位');
      return;
    }
    if (isSetup && password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || '验证失败，请重试');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      if (data.token) {
        onAuthenticated(String(data.token));
      } else {
        await onRefreshStatus();
      }
    } catch {
      setError('网络请求失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-fade-in mx-auto flex min-h-[calc(100vh-10rem)] max-w-md flex-col justify-center px-6 py-16">
      <button
        onClick={onBackHome}
        className="mb-6 inline-flex w-fit items-center gap-1.5 text-sm text-[#9EA2AE] transition-colors hover:text-[#F2EDE4]"
      >
        <ArrowLeft className="h-4 w-4" />
        返回大厅
      </button>

      <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-7 shadow-2xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#C8A25A]/40 bg-[#C8A25A]/10 text-[#C8A25A]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#F2EDE4]">
              {isSetup ? '初始化管理员密码' : '管理员身份验证'}
            </h1>
            <p className="mt-0.5 text-xs text-[#9EA2AE]">
              {isSetup
                ? '首次启用后台管理系统，请先设置管理员密码'
                : '剧本杀后台管理系统仅限管理员访问'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs text-[#9EA2AE]">
              {isSetup ? '设置管理员密码（至少6位）' : '管理员密码'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              placeholder="请输入密码"
              className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
            />
          </div>

          {isSetup && (
            <div>
              <label className="mb-1.5 block text-xs text-[#9EA2AE]">
                确认管理员密码
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="请再次输入密码"
                className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#B93838]/50 bg-[#B93838]/12 px-3 py-2 text-xs text-[#F2B5B5]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !status}
            className="w-full rounded-md bg-[#C8A25A] px-4 py-2.5 text-sm font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] disabled:opacity-50"
          >
            {submitting
              ? '验证中…'
              : isSetup
                ? '保存并进入后台管理'
                : '验证并进入后台管理'}
          </button>
        </form>

        <p className="mt-5 border-t border-[#2A2F3D] pt-4 text-xs leading-relaxed text-[#8D92A0]">
          {isSetup
            ? '设置后密码将在服务端加密保存，之后仅管理员可通过该密码进入后台管理系统。'
            : '普通玩家无权访问后台管理或修改剧本内容。如需重置，请在服务端环境变量中配置 ADMIN_PASSWORD。'}
        </p>
      </div>
    </div>
  );
}
