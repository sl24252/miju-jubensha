import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BarChart3,
  Check,
  Download,
  Flag,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Users,
  VolumeX,
} from 'lucide-react';
import type {
  AdminOrder,
  AdminOrderStatus,
  PlatformSettings,
  PlatformStatsOverview,
  PlatformUser,
  PlatformUserRole,
  PlatformUserStatus,
  PlayerReport,
  ReportStatus,
  ScriptSummary,
} from '../types/game';
import { PHASE_LABELS } from '../lib/assets';

interface ModuleCommonProps {
  token: string;
  onUnauthorized: () => void;
  onChanged?: () => void;
}

const ROLE_LABELS: Record<PlatformUserRole, string> = {
  player: '普通玩家',
  dm: '认证主持人',
  vip: 'VIP玩家',
};

const USER_STATUS_LABELS: Record<PlatformUserStatus, string> = {
  active: '正常',
  muted: '已禁言',
  banned: '已封禁',
};

const ORDER_STATUS_LABELS: Record<AdminOrderStatus, string> = {
  paid: '已支付',
  pending: '待支付',
  refunded: '已退款',
};

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: '待处理',
  resolved: '已处理',
  dismissed: '已驳回',
};

/* ============================================================================
   1. 用户管理（玩家账号与权限）
============================================================================ */
export function AdminUsersPanel({
  token,
  onUnauthorized,
  onChanged,
}: ModuleCommonProps) {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PlatformUserStatus>('all');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PlatformUserRole>('player');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error('加载用户列表失败');
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err: any) {
      setError(err?.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newName.trim(), role: newRole }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '创建失败');
        return;
      }
      setNewName('');
      showNotice(`已登记玩家「${data.user.name}」`);
      await fetchUsers();
      onChanged?.();
    } catch {
      setError('网络请求失败');
    }
  };

  const handleUpdateUser = async (
    id: string,
    patch: { role?: PlatformUserRole; status?: PlatformUserStatus; note?: string }
  ) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '更新失败');
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === id ? data.user : u)));
      showNotice(`已更新账号「${data.user.name}」权限/状态`);
      onChanged?.();
    } catch {
      setError('更新失败，请重试');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            用户管理
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE]">
            玩家加入房间后自动建档；支持分配角色权限、禁言文字发言或封禁违规账号。
          </p>
        </div>
        <div className="flex items-center gap-3">
          {notice && <span className="text-xs text-[#9AD0AB]">{notice}</span>}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
          <button
            onClick={() => void fetchUsers()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新名单
          </button>
        </div>
      </div>

      {/* Add user + Filter bar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5A5F6E]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索昵称或玩家 ID…"
              className="w-full rounded-md border border-[#2A2F3D] bg-[#151820] py-2 pl-8 pr-3 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[#151820] p-1">
            {(['all', 'active', 'muted', 'banned'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1 text-xs transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#2A2F3D] font-medium text-[#F2EDE4]'
                    : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                }`}
              >
                {st === 'all' ? '全部' : USER_STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAddUser} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="新增玩家昵称…"
            className="w-36 rounded-md border border-[#2A2F3D] bg-[#151820] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as PlatformUserRole)}
            className="rounded-md border border-[#2A2F3D] bg-[#151820] px-2.5 py-2 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
          >
            <option value="player">普通玩家</option>
            <option value="dm">认证主持人</option>
            <option value="vip">VIP玩家</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md bg-[#C8A25A] px-3 py-2 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            登记账号
          </button>
        </form>
      </div>

      {/* Users Table */}
      {loading && users.length === 0 ? (
        <div className="h-40 animate-pulse rounded-xl border border-[#2A2F3D] bg-[#151820]" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] py-14 text-center text-xs text-[#9EA2AE]">
          暂无符合条件的玩家账号记录。玩家进入任意对局后将自动出现在此列表。
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#2A2F3D] bg-[#151820]">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#2A2F3D] bg-[#12141B] text-[#9EA2AE]">
              <tr>
                <th className="px-4 py-3 font-medium">玩家昵称 / ID</th>
                <th className="px-4 py-3 font-medium">账号权限</th>
                <th className="px-4 py-3 font-medium">当前状态</th>
                <th className="px-4 py-3 text-right font-medium">参局次数</th>
                <th className="px-4 py-3 font-medium">最近活跃</th>
                <th className="px-4 py-3 text-right font-medium">管理操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A2F3D]">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[#191D28]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#F2EDE4]">{u.name}</div>
                    <div className="font-mono text-[11px] text-[#6B7080]">
                      {u.id.slice(0, 14)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      disabled={busyId === u.id}
                      value={u.role}
                      onChange={(e) =>
                        void handleUpdateUser(u.id, {
                          role: e.target.value as PlatformUserRole,
                        })
                      }
                      className="rounded border border-[#3D4457] bg-[#0D0E12] px-2 py-1 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    >
                      <option value="player">普通玩家</option>
                      <option value="dm">认证主持人</option>
                      <option value="vip">VIP玩家</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-medium ${
                        u.status === 'active'
                          ? 'text-[#9AD0AB]'
                          : u.status === 'muted'
                            ? 'text-[#E7D3A5]'
                            : 'text-[#F2B5B5]'
                      }`}
                    >
                      {USER_STATUS_LABELS[u.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#C5C7CF]">
                    {u.roomsJoined}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#9EA2AE]">
                    {new Date(u.lastSeenAt).toLocaleString('zh-CN', {
                      hour12: false,
                    })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {u.status !== 'active' && (
                        <button
                          disabled={busyId === u.id}
                          onClick={() =>
                            void handleUpdateUser(u.id, { status: 'active' })
                          }
                          className="rounded border border-[#7CA88A]/50 px-2.5 py-1 text-[11px] text-[#9AD0AB] hover:bg-[#7CA88A]/15"
                        >
                          恢复正常
                        </button>
                      )}
                      {u.status !== 'muted' && (
                        <button
                          disabled={busyId === u.id}
                          onClick={() =>
                            void handleUpdateUser(u.id, { status: 'muted' })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#C8A25A]/50 px-2.5 py-1 text-[11px] text-[#E7D3A5] hover:bg-[#C8A25A]/15"
                        >
                          <VolumeX className="h-3 w-3" />
                          禁言
                        </button>
                      )}
                      {u.status !== 'banned' && (
                        <button
                          disabled={busyId === u.id}
                          onClick={() =>
                            void handleUpdateUser(u.id, { status: 'banned' })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#B93838]/60 px-2.5 py-1 text-[11px] text-[#F2B5B5] hover:bg-[#B93838]/20"
                        >
                          <Ban className="h-3 w-3" />
                          封禁
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   2. 订单管理（购买与交易记录）
============================================================================ */
interface AdminOrdersPanelProps extends ModuleCommonProps {
  scripts: ScriptSummary[];
}

export function AdminOrdersPanel({
  token,
  scripts,
  onUnauthorized,
  onChanged,
}: AdminOrdersPanelProps) {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | AdminOrderStatus>('all');
  const [query, setQuery] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [scriptId, setScriptId] = useState(scripts[0]?.id ?? '');
  const [amount, setAmount] = useState('38');
  const [paymentMethod, setPaymentMethod] = useState('微信支付');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setError('加载订单列表失败');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setError('请填写玩家昵称');
      return;
    }
    setError(null);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          playerName: playerName.trim(),
          scriptId,
          amount: Number(amount) || 0,
          paymentMethod,
          status: 'paid',
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '新建订单失败');
        return;
      }
      setPlayerName('');
      showNotice(`已录入订单 ${data.order.orderNo}`);
      await fetchOrders();
      onChanged?.();
    } catch {
      setError('请求失败');
    }
  };

  const handleOrderStatus = async (id: string, status: AdminOrderStatus) => {
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok && data.order) {
        setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
        showNotice(`订单状态已更新为「${ORDER_STATUS_LABELS[status]}」`);
        onChanged?.();
      }
    } catch {
      setError('更新订单状态失败');
    }
  };

  const exportCsv = () => {
    const header = '订单号,玩家昵称,剧本名称,金额,支付方式,状态,创建时间\n';
    const rows = orders
      .map(
        (o) =>
          `${o.orderNo},${o.playerName},${o.scriptTitle},${o.amount},${o.paymentMethod},${ORDER_STATUS_LABELS[o.status]},${o.createdAt}`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miju-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (
        q &&
        !o.orderNo.toLowerCase().includes(q) &&
        !o.playerName.toLowerCase().includes(q) &&
        !o.scriptTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, statusFilter, query]);

  const paidTotal = orders
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + Number(o.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            订单管理
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE] tabular-nums">
            共 {orders.length} 笔交易记录 · 已结算金额 ¥{paidTotal.toFixed(2)}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {notice && <span className="text-xs text-[#9AD0AB]">{notice}</span>}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
          <button
            onClick={exportCsv}
            disabled={orders.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            导出 CSV
          </button>
          <button
            onClick={() => void fetchOrders()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Add Order + Filters */}
      <form
        onSubmit={handleCreateOrder}
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#2A2F3D] bg-[#151820] p-4"
      >
        <input
          type="text"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="购买玩家昵称"
          className="w-36 rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
        />
        <select
          value={scriptId}
          onChange={(e) => setScriptId(e.target.value)}
          className="rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
        >
          {scripts.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.title}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={0}
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="金额"
          className="w-24 rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-1.5 font-mono text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
        />
        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#F2EDE4]"
        >
          <option value="微信支付">微信支付</option>
          <option value="支付宝">支付宝</option>
          <option value="平台点券">平台点券</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded bg-[#C8A25A] px-3.5 py-1.5 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          登记购买记录
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#151820] p-1">
          {(['all', 'paid', 'pending', 'refunded'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1 text-xs transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#2A2F3D] font-medium text-[#F2EDE4]'
                  : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
              }`}
            >
              {st === 'all' ? '全部' : ORDER_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5A5F6E]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索订单号 / 玩家 / 剧本…"
            className="w-full rounded-md border border-[#2A2F3D] bg-[#151820] py-2 pl-8 pr-3 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] py-14 text-center text-xs text-[#9EA2AE]">
          暂无购买与交易记录，可使用上方表单录入实收订单。
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#2A2F3D] bg-[#151820]">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#2A2F3D] bg-[#12141B] text-[#9EA2AE]">
              <tr>
                <th className="px-4 py-3 font-medium">订单编号</th>
                <th className="px-4 py-3 font-medium">玩家</th>
                <th className="px-4 py-3 font-medium">购买剧本</th>
                <th className="px-4 py-3 font-medium">支付方式</th>
                <th className="px-4 py-3 text-right font-medium">金额</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A2F3D]">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-[#191D28]">
                  <td className="px-4 py-3 font-mono text-[#E7D3A5]">
                    {o.orderNo}
                  </td>
                  <td className="px-4 py-3 text-[#F2EDE4]">{o.playerName}</td>
                  <td className="px-4 py-3 text-[#C5C7CF]">{o.scriptTitle}</td>
                  <td className="px-4 py-3 text-[#9EA2AE]">{o.paymentMethod}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#F2EDE4]">
                    ¥{Number(o.amount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        o.status === 'paid'
                          ? 'text-[#9AD0AB]'
                          : o.status === 'pending'
                            ? 'text-[#E7D3A5]'
                            : 'text-[#F2B5B5]'
                      }
                    >
                      {ORDER_STATUS_LABELS[o.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {o.status !== 'paid' && (
                        <button
                          onClick={() => void handleOrderStatus(o.id, 'paid')}
                          className="rounded border border-[#7CA88A]/50 px-2.5 py-1 text-[11px] text-[#9AD0AB] hover:bg-[#7CA88A]/15"
                        >
                          确认收款
                        </button>
                      )}
                      {o.status === 'paid' && (
                        <button
                          onClick={() => void handleOrderStatus(o.id, 'refunded')}
                          className="rounded border border-[#B93838]/55 px-2.5 py-1 text-[11px] text-[#F2B5B5] hover:bg-[#B93838]/15"
                        >
                          办理退款
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   4. 举报管理（违规及投诉处理）
============================================================================ */
export function AdminReportsPanel({
  token,
  onUnauthorized,
  onChanged,
}: ModuleCommonProps) {
  const [reports, setReports] = useState<PlayerReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/reports', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      setReports(Array.isArray(data.reports) ? data.reports : []);
    } catch {
      setError('加载举报队列失败');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  const handleResolve = async (
    id: string,
    status: ReportStatus,
    applyUserStatus?: 'muted' | 'banned'
  ) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          adminNote: noteMap[id] ?? '',
          ...(applyUserStatus ? { applyUserStatus } : {}),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok && data.report) {
        setReports((prev) => prev.map((r) => (r.id === id ? data.report : r)));
        showNotice(
          applyUserStatus === 'banned'
            ? '已处理举报并封禁目标账号'
            : applyUserStatus === 'muted'
              ? '已处理举报并禁言目标玩家'
              : `已更新状态为「${REPORT_STATUS_LABELS[status]}」`
        );
        onChanged?.();
      }
    } catch {
      setError('处理举报失败');
    }
  };

  const filtered = reports.filter(
    (r) => statusFilter === 'all' || r.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            举报管理
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE]">
            玩家在房间内提交的违规投诉会实时汇入此队列，可查看详情并直接执行禁言或封禁处罚。
          </p>
        </div>
        <div className="flex items-center gap-3">
          {notice && <span className="text-xs text-[#9AD0AB]">{notice}</span>}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
          <button
            onClick={() => void fetchReports()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新队列
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-[#151820] p-1 w-fit">
        {(['all', 'pending', 'resolved', 'dismissed'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-md px-3 py-1 text-xs transition-colors whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#2A2F3D] font-medium text-[#F2EDE4]'
                : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
            }`}
          >
            {st === 'all' ? '全部投诉' : REPORT_STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] py-14 text-center text-xs text-[#9EA2AE]">
          当前没有符合筛选条件的举报记录。
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rep) => (
            <div
              key={rep.id}
              className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-5"
            >
              <div className="flex flex-col justify-between gap-3 border-b border-[#2A2F3D] pb-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#F2B5B5]">
                      被举报人：{rep.targetPlayerName}
                    </span>
                    <span className="text-[#9EA2AE]">·</span>
                    <span className="text-[#C8A25A]">原因：{rep.reason}</span>
                    {rep.roomCode && (
                      <>
                        <span className="text-[#9EA2AE]">·</span>
                        <span className="font-mono text-[#9EA2AE]">
                          房间 {rep.roomCode}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8D92A0] tabular-nums">
                    举报人：{rep.reporterName} · 提交于{' '}
                    {new Date(rep.createdAt).toLocaleString('zh-CN', {
                      hour12: false,
                    })}
                  </div>
                </div>
                <span
                  className={`text-xs font-medium ${
                    rep.status === 'pending'
                      ? 'text-[#E7D3A5]'
                      : rep.status === 'resolved'
                        ? 'text-[#9AD0AB]'
                        : 'text-[#8D92A0]'
                  }`}
                >
                  {REPORT_STATUS_LABELS[rep.status]}
                </span>
              </div>

              {rep.detail && (
                <p className="mt-3 text-xs leading-relaxed text-[#C5C7CF]">
                  详细描述：{rep.detail}
                </p>
              )}

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="text"
                  value={noteMap[rep.id] ?? rep.adminNote ?? ''}
                  onChange={(e) =>
                    setNoteMap((prev) => ({ ...prev, [rep.id]: e.target.value }))
                  }
                  placeholder="填写处理备注…"
                  className="flex-1 rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => void handleResolve(rep.id, 'resolved')}
                    className="rounded border border-[#7CA88A]/50 px-2.5 py-1.5 text-[11px] text-[#9AD0AB] hover:bg-[#7CA88A]/15 whitespace-nowrap"
                  >
                    仅标记已处理
                  </button>
                  <button
                    onClick={() =>
                      void handleResolve(rep.id, 'resolved', 'muted')
                    }
                    className="rounded border border-[#C8A25A]/50 px-2.5 py-1.5 text-[11px] text-[#E7D3A5] hover:bg-[#C8A25A]/15 whitespace-nowrap"
                  >
                    处理并禁言
                  </button>
                  <button
                    onClick={() =>
                      void handleResolve(rep.id, 'resolved', 'banned')
                    }
                    className="rounded border border-[#B93838]/60 bg-[#B93838]/12 px-2.5 py-1.5 text-[11px] text-[#F2B5B5] hover:bg-[#B93838]/25 whitespace-nowrap"
                  >
                    处理并封禁
                  </button>
                  <button
                    onClick={() => void handleResolve(rep.id, 'dismissed')}
                    className="rounded border border-[#3D4457] px-2.5 py-1.5 text-[11px] text-[#9EA2AE] hover:text-[#F2EDE4] whitespace-nowrap"
                  >
                    驳回
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   5. 数据统计（平台运营数据）
============================================================================ */
export function AdminStatsPanel({
  overview,
  loading,
  onRefresh,
}: {
  overview: PlatformStatsOverview | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  if (loading && !overview) {
    return (
      <div className="h-64 animate-pulse rounded-xl border border-[#2A2F3D] bg-[#151820]" />
    );
  }
  if (!overview) return null;

  const maxRoomPhase = Math.max(
    1,
    ...overview.phaseDistribution.map((p) => p.count)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            数据统计
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE]">
            基于实时房间、剧本库与历史对局记录计算的真实平台运营指标。
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] hover:border-[#C8A25A] whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新统计
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: '在库剧本总数', value: overview.totalScripts, sub: `含 ${overview.customScripts} 部工坊自定义` },
          { label: '实时活跃房间', value: overview.activeRooms, sub: `当前在线 ${overview.onlinePlayers} 名玩家` },
          { label: '累计建房开局', value: overview.gamesCreated, sub: `完整复盘 ${overview.gamesCompleted} 局` },
          { label: '累计搜出线索', value: overview.cluesDiscovered, sub: `全库共 ${overview.totalClues} 个线索点` },
          { label: '已建档玩家数', value: overview.totalUsers, sub: `受限账号 ${overview.mutedOrBannedUsers} 人` },
          { label: '已结算交易额', value: `¥${overview.paidRevenue.toFixed(0)}`, sub: `共 ${overview.totalOrders} 笔订单` },
          { label: '待处理举报数', value: overview.pendingReports, sub: `历史总投诉 ${overview.totalReports} 条` },
          { label: '人均搜证效率', value: overview.gamesCreated > 0 ? (overview.cluesDiscovered / overview.gamesCreated).toFixed(1) : '0.0', sub: '单局平均搜证条数' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-4"
          >
            <div className="text-xs text-[#9EA2AE]">{kpi.label}</div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-[#F2EDE4]">
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] text-[#8D92A0] tabular-nums">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Room Phase Distribution */}
      <div className="rounded-xl border border-[#2A2F3D] bg-[#151820] p-5">
        <h2 className="mb-4 font-display text-base font-semibold text-[#F2EDE4]">
          当前运行房间阶段分布
        </h2>
        <div className="space-y-3">
          {overview.phaseDistribution.map((item) => {
            const widthPct = Math.round((item.count / maxRoomPhase) * 100);
            return (
              <div key={item.phase} className="grid grid-cols-[90px_1fr_50px] items-center gap-3 text-xs">
                <span className="text-[#C5C7CF]">{PHASE_LABELS[item.phase]}</span>
                <div className="h-2.5 overflow-hidden rounded bg-[#0D0E12]">
                  <div
                    className="h-full rounded bg-[#C8A25A] transition-[width] duration-300"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <span className="text-right font-mono tabular-nums text-[#E7D3A5]">
                  {item.count} 间
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Script Popularity Table */}
      <div className="overflow-x-auto rounded-xl border border-[#2A2F3D] bg-[#151820]">
        <div className="border-b border-[#2A2F3D] px-5 py-3.5 text-sm font-semibold text-[#F2EDE4]">
          各剧本开局与线索规模统计
        </div>
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[#2A2F3D] bg-[#12141B] text-[#9EA2AE]">
            <tr>
              <th className="px-4 py-3 font-medium">剧本标题</th>
              <th className="px-4 py-3 font-medium">题材 / 难度</th>
              <th className="px-4 py-3 text-right font-medium">场景数</th>
              <th className="px-4 py-3 text-right font-medium">线索数</th>
              <th className="px-4 py-3 text-right font-medium">当前房间</th>
              <th className="px-4 py-3 text-right font-medium">历史开局</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2A2F3D]">
            {overview.scriptStats.map((st) => (
              <tr key={st.scriptId} className="hover:bg-[#191D28]">
                <td className="px-4 py-3 font-medium text-[#F2EDE4]">
                  {st.title}
                </td>
                <td className="px-4 py-3 text-[#9EA2AE]">
                  {st.genre} · {st.difficulty}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#C5C7CF]">
                  {st.sceneCount}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#C5C7CF]">
                  {st.clueCount}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9AD0AB]">
                  {st.activeRooms}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#E7D3A5]">
                  {st.playsCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   6. 系统设置（权限与平台配置）
============================================================================ */
export function AdminSettingsPanel({
  token,
  onUnauthorized,
  onChanged,
}: ModuleCommonProps) {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [envManaged, setEnvManaged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/admin/settings', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const data = await res.json();
        setSettings(data.settings);
        setEnvManaged(Boolean(data.envManaged));
      } catch {
        setError('加载平台配置失败');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [token, onUnauthorized]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '保存设置失败');
        return;
      }
      setSettings(data.settings);
      showNotice('平台系统配置已保存并生效');
      onChanged?.();
    } catch {
      setError('保存请求失败');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401 && !currentPassword) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '修改密码失败');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      showNotice('管理员登录密码已更新');
    } catch {
      setError('请求失败');
    }
  };

  if (loading || !settings) {
    return (
      <div className="h-56 animate-pulse rounded-xl border border-[#2A2F3D] bg-[#151820]" />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
            系统设置
          </h1>
          <p className="mt-1 text-xs text-[#9EA2AE]">
            管理平台全局开关、房间数量上限、大厅公告与管理员安全凭据。
          </p>
        </div>
        <div className="flex items-center gap-3">
          {notice && <span className="text-xs text-[#9AD0AB]">{notice}</span>}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
        </div>
      </div>

      <form
        onSubmit={handleSaveSettings}
        className="space-y-5 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6"
      >
        <h2 className="font-display text-base font-semibold text-[#F2EDE4]">
          平台运行配置
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-[#9EA2AE]">
              平台名称
            </label>
            <input
              type="text"
              value={settings.platformName}
              onChange={(e) =>
                setSettings({ ...settings, platformName: e.target.value })
              }
              className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-[#9EA2AE]">
              全站最大并发房间数
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={settings.maxRoomsLimit}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxRoomsLimit: Math.max(1, Number(e.target.value) || 50),
                })
              }
              className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-4 py-3 text-xs">
            <div>
              <div className="font-medium text-[#F2EDE4]">允许玩家自由创建房间</div>
              <div className="mt-0.5 text-[11px] text-[#8D92A0]">
                关闭后仅能加入现有房间，常用于维护前控流
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.allowPublicRoomCreation}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  allowPublicRoomCreation: e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#C8A25A]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-4 py-3 text-xs">
            <div>
              <div className="font-medium text-[#F2EDE4]">启用 WebRTC 实时语音连麦</div>
              <div className="mt-0.5 text-[11px] text-[#8D92A0]">
                控制对局房间内的实时麦克风连麦入口
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.allowVoiceChat}
              onChange={(e) =>
                setSettings({ ...settings, allowVoiceChat: e.target.checked })
              }
              className="h-4 w-4 accent-[#C8A25A]"
            />
          </label>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-[#9EA2AE]">
            大厅系统公告（留空则不显示横幅）
          </label>
          <textarea
            rows={2}
            value={settings.announcementText}
            onChange={(e) =>
              setSettings({ ...settings, announcementText: e.target.value })
            }
            placeholder="例如：本周新剧本《霜夜列车》已上线，祝各位侦探破案愉快。"
            className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C8A25A] px-4 py-2 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存系统配置'}
          </button>
        </div>
      </form>

      {/* Admin Password Management */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6"
      >
        <h2 className="font-display text-base font-semibold text-[#F2EDE4]">
          管理员安全凭据
        </h2>
        {envManaged ? (
          <p className="text-xs text-[#9EA2AE]">
            当前管理员密码由服务端环境变量 <span className="font-mono text-[#E7D3A5]">ADMIN_PASSWORD</span> 托管，无法在面板直接更改。
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <div>
              <label className="mb-1.5 block text-xs text-[#9EA2AE]">
                当前管理员密码
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="输入当前密码"
                className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-[#9EA2AE]">
                新管理员密码（至少 6 位）
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="输入新密码"
                className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-md border border-[#C8A25A] px-4 py-2 text-xs font-medium text-[#E7D3A5] hover:bg-[#C8A25A]/15 whitespace-nowrap"
            >
              更新密码
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

export {
  Users as UsersIcon,
  ShoppingCart as OrdersIcon,
  Flag as ReportsIcon,
  BarChart3 as StatsIcon,
  Settings as SettingsIcon,
};
