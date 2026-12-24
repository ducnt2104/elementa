import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Cpu,
  Crown,
  Download,
  FileText,
  Flame,
  Gift,
  Globe2,
  KeyRound,
  Lock,
  Mail,
  Package,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Ticket,
  ToggleLeft,
  ToggleRight,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import {
  RustApiError,
  rustApiClient,
  type AdminAuditLog,
  type AdminOverviewResponse,
  type BoosterDropRates,
  type GiftcodeRecord,
  type PublicUser,
  type ServerRuntimeConfig,
  type ShopCatalogItem,
  type UserRole,
} from '../../services/rustApiClient';
import { wsClient } from '../../services/wsClient';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface AdminConsoleTabProps {
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onRequireAuth?: () => void;
}

type AdminSubTab =
  | 'overview'
  | 'users'
  | 'mail'
  | 'giftcodes'
  | 'config'
  | 'audit';

interface AdminToast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

const DEFAULT_RATES: BoosterDropRates = {
  common_bps: 5500,
  rare_bps: 3000,
  epic_bps: 1100,
  legendary_bps: 350,
  mythic_bps: 50,
};

const ROLE_LABELS: Record<UserRole, { label: string; cls: string }> = {
  super_admin: {
    label: 'SUPER ADMIN',
    cls: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  },
  admin: {
    label: 'ADMIN',
    cls: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
  },
  moderator: {
    label: 'MOD',
    cls: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
  },
  user: {
    label: 'USER',
    cls: 'border-slate-700 bg-slate-800 text-slate-300',
  },
};

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

function fmtUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}g ${m}p`;
  if (m > 0) return `${m}p ${s}s`;
  return `${s}s`;
}

function fmtDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function downloadCsvFile(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseIdList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const AdminConsoleTab: React.FC<AdminConsoleTabProps> = ({
  user: controlledUser,
  onUserChange,
  onRequireAuth,
}) => {
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [toast, setToast] = useState<AdminToast | null>(null);

  // 1. Overview state
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [x2LabelInput, setX2LabelInput] = useState('Sự Kiện x2 Lab');
  const [togglingX2, setTogglingX2] = useState(false);

  // 2. Users state
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [bannedFilter, setBannedFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);

  // Create user form
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newElc, setNewElc] = useState(500);
  const [newAtm, setNewAtm] = useState(100);
  const [newDust, setNewDust] = useState(120);

  // Selected user inspector
  const [selectedUser, setSelectedUser] = useState<PublicUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [resetPw, setResetPw] = useState('');
  const [banReason, setBanReason] = useState('');
  const [curMode, setCurMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [curElc, setCurElc] = useState(0);
  const [curAtm, setCurAtm] = useState(0);
  const [curDust, setCurDust] = useState(0);
  const [curNote, setCurNote] = useState('');
  const [grantAction, setGrantAction] = useState<'grant' | 'revoke'>('grant');
  const [grantType, setGrantType] = useState<
    'card' | 'hero' | 'skin' | 'theme' | 'avatar_frame' | 'item' | 'element'
  >('item');
  const [grantTargetId, setGrantTargetId] = useState('');
  const [grantQty, setGrantQty] = useState(1);
  const [mutatingUser, setMutatingUser] = useState(false);

  // 3. Mail state
  const [mailGlobal, setMailGlobal] = useState(true);
  const [mailUserIds, setMailUserIds] = useState('');
  const [mailTitle, setMailTitle] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [mailElc, setMailElc] = useState(200);
  const [mailAtm, setMailAtm] = useState(0);
  const [mailDust, setMailDust] = useState(50);
  const [mailCards, setMailCards] = useState('');
  const [mailItems, setMailItems] = useState('');
  const [mailExpiresHours, setMailExpiresHours] = useState(168);
  const [sendingMail, setSendingMail] = useState(false);

  // 4. Giftcode state
  const [giftcodes, setGiftcodes] = useState<GiftcodeRecord[]>([]);
  const [giftcodesTotal, setGiftcodesTotal] = useState(0);
  const [loadingCodes, setLoadingCodes] = useState(false);
  const [codeMode, setCodeMode] = useState<'single' | 'batch'>('single');
  const [manualCode, setManualCode] = useState('');
  const [batchCount, setBatchCount] = useState(20);
  const [batchPrefix, setBatchPrefix] = useState('CHEM');
  const [codeTitle, setCodeTitle] = useState('Quà ELEMENTA 2026');
  const [codeMaxUses, setCodeMaxUses] = useState(100);
  const [codeExpiresHours, setCodeExpiresHours] = useState(168);
  const [codeElc, setCodeElc] = useState(300);
  const [codeAtm, setCodeAtm] = useState(50);
  const [codeDust, setCodeDust] = useState(50);
  const [codeCards, setCodeCards] = useState('');
  const [codeItems, setCodeItems] = useState('');
  const [creatingCode, setCreatingCode] = useState(false);
  const [lastBatchCsv, setLastBatchCsv] = useState<{ count: number; csv: string } | null>(null);

  // 5. Shop & Rates Config state
  const [config, setConfig] = useState<ServerRuntimeConfig | null>(null);
  const [shopItems, setShopItems] = useState<ShopCatalogItem[]>([]);
  const [priceOverrides, setPriceOverrides] = useState<Record<string, string>>({});
  const [ratesDraft, setRatesDraft] = useState<BoosterDropRates>(DEFAULT_RATES);
  const [useRateOverride, setUseRateOverride] = useState(false);
  const [configX2, setConfigX2] = useState(false);
  const [configX2Label, setConfigX2Label] = useState('Normal Lab Rates');
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // 6. Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditFilter, setAuditFilter] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  const pushToast = useCallback((kind: AdminToast['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  useEffect(() => {
    if (controlledUser !== undefined) setCurrentUser(controlledUser);
  }, [controlledUser]);

  useEffect(() => {
    return rustApiClient.subscribeUser((u) => setCurrentUser(u));
  }, []);

  const isAuthorizedAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'super_admin';
  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Live WS CCU update
  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    return wsClient.on('ONLINE_COUNT', (ev) => {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              online_ccu: ev.online_ccu,
              active_matches: ev.active_matches ?? prev.active_matches,
              active_rooms: ev.active_rooms ?? prev.active_rooms,
            }
          : prev,
      );
    });
  }, [isAuthorizedAdmin]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await rustApiClient.adminOverview();
      setOverview(res);
      setX2LabelInput(res.x2_event_label || 'Sự Kiện x2 Lab');
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được Tổng Quan.',
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [pushToast]);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await rustApiClient.adminListUsers({
        search: userSearch.trim() || undefined,
        role: roleFilter || undefined,
        banned:
          bannedFilter === 'all' ? undefined : bannedFilter === 'banned',
        page: usersPage,
        limit: 15,
      });
      setUsers(res.users);
      setUsersTotal(res.total);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được danh sách tài khoản.',
      );
    } finally {
      setLoadingUsers(false);
    }
  }, [userSearch, roleFilter, bannedFilter, usersPage, pushToast]);

  const loadGiftcodes = useCallback(async () => {
    setLoadingCodes(true);
    try {
      const res = await rustApiClient.adminListGiftcodes(1, 100);
      setGiftcodes(res.giftcodes);
      setGiftcodesTotal(res.total);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được Giftcode.',
      );
    } finally {
      setLoadingCodes(false);
    }
  }, [pushToast]);

  const loadConfigAndShop = useCallback(async () => {
    try {
      const [cfgRes, shopRes] = await Promise.all([
        rustApiClient.adminGetConfig(),
        rustApiClient.getShop(),
      ]);
      const cfg = cfgRes.config;
      setConfig(cfg);
      setShopItems(shopRes.items);
      setConfigX2(cfg.x2_reward_event);
      setConfigX2Label(cfg.x2_event_label);
      setMaintenanceNotice(cfg.maintenance_notice ?? '');
      const ov: Record<string, string> = {};
      for (const [k, v] of Object.entries(cfg.shop_price_overrides ?? {})) {
        ov[k] = String(v);
      }
      setPriceOverrides(ov);
      if (cfg.booster_rate_override) {
        setUseRateOverride(true);
        setRatesDraft(cfg.booster_rate_override);
      } else {
        setUseRateOverride(false);
        setRatesDraft(DEFAULT_RATES);
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được cấu hình.',
      );
    }
  }, [pushToast]);

  const loadAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await rustApiClient.adminGetAuditLogs(auditPage, 30);
      setAuditLogs(res.logs);
      setAuditTotal(res.total);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được nhật ký.',
      );
    } finally {
      setLoadingAudit(false);
    }
  }, [auditPage, pushToast]);

  // Load shop catalog once for quick pickers
  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    void rustApiClient
      .getShop()
      .then((res) => setShopItems(res.items))
      .catch(() => {});
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    if (subTab === 'overview') void loadOverview();
    if (subTab === 'users') void loadUsers();
    if (subTab === 'giftcodes') void loadGiftcodes();
    if (subTab === 'config') void loadConfigAndShop();
    if (subTab === 'audit') void loadAuditLogs();
  }, [
    isAuthorizedAdmin,
    subTab,
    loadOverview,
    loadUsers,
    loadGiftcodes,
    loadConfigAndShop,
    loadAuditLogs,
  ]);

  const openInspector = (u: PublicUser) => {
    setSelectedUser(u);
    setEditName(u.display_name);
    setEditRole(u.role);
    setResetPw('');
    setBanReason(u.ban_reason ?? '');
    setCurMode('add');
    setCurElc(0);
    setCurAtm(0);
    setCurDust(0);
    setCurNote('');
    setGrantAction('grant');
    setGrantType('item');
    setGrantTargetId(shopItems[0]?.id ?? 'frame_dragon_spine');
    setGrantQty(1);
  };

  const syncUpdatedUserInList = (updated: PublicUser) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setSelectedUser(updated);
    if (currentUser && updated.id === currentUser.id) {
      setCurrentUser(updated);
      onUserChange?.(updated);
    }
  };

  const handleToggleX2Quick = async () => {
    if (!overview || togglingX2) return;
    setTogglingX2(true);
    soundManagerV4.playSfx('ui_click');
    try {
      const nextFlag = !overview.x2_reward_event;
      const res = await rustApiClient.adminUpdateConfig({
        x2_reward_event: nextFlag,
        x2_event_label: x2LabelInput.trim() || (nextFlag ? 'Sự Kiện x2 Thưởng' : 'Normal Lab Rates'),
      });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              x2_reward_event: res.config.x2_reward_event,
              x2_event_label: res.config.x2_event_label,
            }
          : prev,
      );
      pushToast(
        'success',
        res.config.x2_reward_event
          ? 'Đã BẬT Sự Kiện x2 Thưởng toàn server!'
          : 'Đã TẮT Sự Kiện x2 Thưởng.',
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Cập nhật x2 thất bại.',
      );
    } finally {
      setTogglingX2(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminCreateUser({
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        display_name: newDisplayName.trim(),
        role: newRole,
        elc: Number(newElc) || 0,
        atm: Number(newAtm) || 0,
        atom_dust: Number(newDust) || 0,
      });
      pushToast('success', `Đã tạo tài khoản ${res.user.email}`);
      setNewEmail('');
      setNewPassword('');
      setNewDisplayName('');
      setShowCreateUser(false);
      void loadUsers();
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Tạo tài khoản thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleSaveUserProfile = async () => {
    if (!selectedUser) return;
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminUpdateUser(selectedUser.id, {
        display_name: editName.trim() || undefined,
        role: editRole,
        reset_password: resetPw.trim().length >= 6 ? resetPw.trim() : undefined,
      });
      syncUpdatedUserInList(res.user);
      setResetPw('');
      pushToast('success', `Đã cập nhật hồ sơ ${res.user.display_name}`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Cập nhật thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleToggleBan = async () => {
    if (!selectedUser) return;
    setMutatingUser(true);
    try {
      const nextBan = !selectedUser.banned;
      const res = await rustApiClient.adminUpdateUser(selectedUser.id, {
        banned: nextBan,
        ban_reason: nextBan ? banReason.trim() || 'Vi phạm quy tắc cộng đồng' : undefined,
      });
      syncUpdatedUserInList(res.user);
      pushToast(
        'success',
        nextBan ? `Đã khóa ${res.user.display_name}` : `Đã mở khóa ${res.user.display_name}`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Thao tác khóa thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleMuteMinutes = async (minutes: number) => {
    if (!selectedUser) return;
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminUpdateUser(selectedUser.id, {
        mute_minutes: minutes,
      });
      syncUpdatedUserInList(res.user);
      pushToast(
        'success',
        minutes <= 0
          ? `Đã gỡ cấm chat ${res.user.display_name}`
          : `Đã cấm chat ${res.user.display_name} (${minutes} phút)`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Thao tác cấm chat thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleAdjustCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminAdjustCurrency(selectedUser.id, {
        mode: curMode,
        elc: curMode === 'set' || curElc !== 0 ? Number(curElc) : undefined,
        atm: curMode === 'set' || curAtm !== 0 ? Number(curAtm) : undefined,
        atom_dust:
          curMode === 'set' || curDust !== 0 ? Number(curDust) : undefined,
        note: curNote.trim() || undefined,
      });
      syncUpdatedUserInList(res.user);
      pushToast('success', `Đã cập nhật tiền tệ cho ${res.user.display_name}`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Điều chỉnh tiền tệ thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleGrantRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !grantTargetId.trim()) return;
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminGrantItem(selectedUser.id, {
        action: grantAction,
        target_type: grantType,
        target_id: grantTargetId.trim(),
        quantity: Math.max(1, Number(grantQty) || 1),
      });
      syncUpdatedUserInList(res.user);
      pushToast(
        'success',
        grantAction === 'grant'
          ? `Đã cấp ${grantTargetId} cho ${res.user.display_name}`
          : `Đã thu hồi ${grantTargetId} từ ${res.user.display_name}`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Cấp/thu hồi thất bại.',
      );
    } finally {
      setMutatingUser(false);
    }
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailTitle.trim() || !mailBody.trim()) {
      pushToast('error', 'Nhập đủ tiêu đề và nội dung thư.');
      return;
    }
    const recipients = parseIdList(mailUserIds);
    if (!mailGlobal && recipients.length === 0) {
      pushToast('error', 'Nhập ít nhất 1 User ID hoặc bật Toàn Server.');
      return;
    }
    setSendingMail(true);
    try {
      await rustApiClient.adminSendMail({
        is_global: mailGlobal,
        user_ids: mailGlobal ? undefined : recipients,
        title: mailTitle.trim(),
        body: mailBody.trim(),
        expires_in_hours: mailExpiresHours > 0 ? mailExpiresHours : undefined,
        rewards: {
          elc: Math.max(0, Number(mailElc) || 0),
          atm: Math.max(0, Number(mailAtm) || 0),
          atom_dust: Math.max(0, Number(mailDust) || 0),
          cards: parseIdList(mailCards),
          items: parseIdList(mailItems),
        },
      });
      soundManagerV4.playSfx('rank_up');
      pushToast(
        'success',
        mailGlobal
          ? 'Đã phát quà Toàn Server + đẩy thông báo WS!'
          : `Đã gửi thư tới ${recipients.length} người chơi!`,
      );
      setMailTitle('');
      setMailBody('');
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Gửi thư thất bại.',
      );
    } finally {
      setSendingMail(false);
    }
  };

  const handleCreateGiftcode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCode(true);
    try {
      const payload =
        codeMode === 'single'
          ? {
              code: manualCode.trim().toUpperCase(),
              title: codeTitle.trim() || 'ELEMENTA Giftcode',
              max_uses: Math.max(1, Number(codeMaxUses) || 1),
              expires_in_hours: codeExpiresHours > 0 ? codeExpiresHours : undefined,
              rewards: {
                elc: Math.max(0, Number(codeElc) || 0),
                atm: Math.max(0, Number(codeAtm) || 0),
                atom_dust: Math.max(0, Number(codeDust) || 0),
                cards: parseIdList(codeCards),
                items: parseIdList(codeItems),
              },
            }
          : {
              batch_count: Math.min(500, Math.max(10, Number(batchCount) || 10)),
              prefix: batchPrefix.trim().toUpperCase() || 'ELM',
              title: codeTitle.trim() || 'ELEMENTA Batch Code',
              max_uses: Math.max(1, Number(codeMaxUses) || 1),
              expires_in_hours: codeExpiresHours > 0 ? codeExpiresHours : undefined,
              rewards: {
                elc: Math.max(0, Number(codeElc) || 0),
                atm: Math.max(0, Number(codeAtm) || 0),
                atom_dust: Math.max(0, Number(codeDust) || 0),
                cards: parseIdList(codeCards),
                items: parseIdList(codeItems),
              },
            };

      const res = await rustApiClient.adminCreateGiftcode(payload);
      setLastBatchCsv({ count: res.count, csv: res.csv });
      setManualCode('');
      soundManagerV4.playSfx('coin_drop');
      pushToast('success', `Đã tạo thành công ${res.count} Giftcode!`);
      void loadGiftcodes();
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Tạo Giftcode thất bại.',
      );
    } finally {
      setCreatingCode(false);
    }
  };

  const handleToggleGiftcode = async (rec: GiftcodeRecord) => {
    try {
      const res = await rustApiClient.adminUpdateGiftcode(rec.code, {
        active: !rec.active,
      });
      setGiftcodes((prev) =>
        prev.map((c) => (c.code === rec.code ? res.giftcode : c)),
      );
      pushToast(
        'info',
        `${rec.code}: ${res.giftcode.active ? 'Đã Bật' : 'Đã Tắt'}`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Đổi trạng thái thất bại.',
      );
    }
  };

  const handleExportAllGiftcodesCsv = () => {
    const lines = ['code,title,active,used,max_uses,elc,atm,atom_dust,expires_at'];
    for (const g of giftcodes) {
      lines.push(
        `${g.code},"${g.title.replace(/"/g, '""')}",${g.active},${g.used_count},${g.max_uses},${g.rewards.elc},${g.rewards.atm},${g.rewards.atom_dust},${g.expires_at ?? ''}`,
      );
    }
    downloadCsvFile(`elementa-giftcodes-${Date.now()}.csv`, `${lines.join('\n')}\n`);
    pushToast('success', `Đã xuất ${giftcodes.length} mã ra CSV!`);
  };

  const totalRateBps =
    ratesDraft.common_bps +
    ratesDraft.rare_bps +
    ratesDraft.epic_bps +
    ratesDraft.legendary_bps +
    ratesDraft.mythic_bps;

  const handleSaveConfig = async () => {
    if (useRateOverride && totalRateBps !== 10_000) {
      pushToast('error', `Tổng tỷ lệ phải bằng 100.00% (hiện tại ${(totalRateBps / 100).toFixed(2)}%)`);
      return;
    }
    setSavingConfig(true);
    try {
      const overridesClean: Record<string, number> = {};
      for (const [itemId, val] of Object.entries(priceOverrides)) {
        const trimmed = val.trim();
        if (!trimmed) continue;
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed) && parsed >= 0) {
          overridesClean[itemId] = Math.round(parsed);
        }
      }

      const res = await rustApiClient.adminUpdateConfig({
        x2_reward_event: configX2,
        x2_event_label: configX2Label.trim() || 'Normal Lab Rates',
        shop_price_overrides: overridesClean,
        booster_rate_override: useRateOverride ? ratesDraft : null,
        maintenance_notice: maintenanceNotice.trim() ? maintenanceNotice.trim() : null,
      });
      setConfig(res.config);
      soundManagerV4.playSfx('rank_up');
      pushToast('success', 'Đã lưu & Hot-Reload cấu hình máy chủ!');
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Lưu cấu hình thất bại.',
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredAuditLogs = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.actor_email.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.target_id ?? '').toLowerCase().includes(q) ||
        JSON.stringify(log.details).toLowerCase().includes(q),
    );
  }, [auditLogs, auditFilter]);

  // ACCESS DENIED GATE FOR NON-ADMIN
  if (!isAuthorizedAdmin) {
    return (
      <section className="w-full max-w-xl mx-auto px-4 py-12">
        <div className="rounded-3xl border border-rose-500/35 bg-gradient-to-b from-rose-950/35 via-slate-900 to-slate-950 p-6 sm:p-8 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/45 bg-rose-500/15 text-rose-300">
            <Lock className="h-8 w-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-0.5 font-mono text-[11px] font-black text-rose-300">
              HTTP 403 · QUẢN TRỊ VIÊN
            </span>
            <h1 className="text-xl font-extrabold text-white leading-snug">
              Từ Chối Truy Cập /admin
            </h1>
            <p className="text-xs text-slate-400">
              Khu vực chỉ dành cho tài khoản ADMIN hoặc SUPER ADMIN.
            </p>
          </div>
          {currentUser ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-mono text-slate-300">
              <span>{currentUser.email}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                {currentUser.role}
              </span>
            </div>
          ) : (
            onRequireAuth && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 text-sm font-extrabold text-slate-950 hover:brightness-110 transition"
              >
                <KeyRound className="h-4 w-4" />
                <span>Đăng Nhập Admin</span>
              </button>
            )
          )}
        </div>
      </section>
    );
  }

  const navItems: Array<{ key: AdminSubTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Tổng Quan', icon: <Activity className="h-4 w-4 shrink-0" /> },
    { key: 'users', label: 'Tài Khoản', icon: <Users className="h-4 w-4 shrink-0" /> },
    { key: 'mail', label: 'Phát Quà Thư', icon: <Mail className="h-4 w-4 shrink-0" /> },
    { key: 'giftcodes', label: 'Giftcode', icon: <Ticket className="h-4 w-4 shrink-0" /> },
    { key: 'config', label: 'Shop & Tỷ Lệ', icon: <Sliders className="h-4 w-4 shrink-0" /> },
    { key: 'audit', label: 'Nhật Ký', icon: <FileText className="h-4 w-4 shrink-0" /> },
  ];

  const usersTotalPages = Math.max(1, Math.ceil(usersTotal / 15));
  const auditTotalPages = Math.max(1, Math.ceil(auditTotal / 30));

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4 overflow-x-hidden">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md animate-fadeIn ${
            toast.kind === 'error'
              ? 'border-rose-400/50 bg-rose-950/95 text-rose-100'
              : toast.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/50 bg-slate-900/95 text-cyan-100'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 break-words">{toast.text}</span>
        </div>
      )}

      {/* Console Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-slate-900/90 p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                Bảng Quản Trị /admin
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                  ROLE_LABELS[currentUser.role].cls
                }`}
              >
                <Crown className="h-3 w-3" />
                {ROLE_LABELS[currentUser.role].label}
              </span>
            </div>
            <p className="truncate text-xs font-mono text-slate-400">
              {currentUser.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundManagerV4.playSfx('ui_click');
            if (subTab === 'overview') void loadOverview();
            if (subTab === 'users') void loadUsers();
            if (subTab === 'giftcodes') void loadGiftcodes();
            if (subTab === 'config') void loadConfigAndShop();
            if (subTab === 'audit') void loadAuditLogs();
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-xs font-bold text-slate-200 hover:border-cyan-400/50 hover:text-white transition"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Làm Mới</span>
        </button>
      </div>

      {/* 6 Sub-Tabs Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {navItems.map((item) => {
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setSubTab(item.key);
              }}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs sm:text-sm font-extrabold transition ${
                active
                  ? 'border-amber-400/70 bg-amber-400 text-slate-950'
                  : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================
          SUB-TAB 1: OVERVIEW
      ================================================================ */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {loadingOverview && !overview ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-mono text-cyan-300">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Đang nạp chỉ số thời gian thực...</span>
            </div>
          ) : overview ? (
            <>
              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/85 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>CCU Trực Tuyến</span>
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-emerald-300">
                    {fmtNum(overview.online_ccu)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    Uptime {fmtUptime(overview.uptime_secs)}
                  </div>
                </div>

                <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/85 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Trận Đấu Live</span>
                    <Activity className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-cyan-300">
                    {fmtNum(overview.active_matches)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    {overview.active_rooms} phòng đang mở
                  </div>
                </div>

                <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/85 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Tổng Tài Khoản</span>
                    <Users className="h-4 w-4 text-indigo-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-white">
                    {fmtNum(overview.economy.total_users)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-rose-300">
                    {overview.economy.banned_users} bị khóa · {overview.storage_backend}
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-500/30 bg-slate-900/85 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Giao Dịch Kinh Tế</span>
                    <Coins className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-amber-300">
                    {fmtNum(overview.economy.total_transactions)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    {overview.economy.total_giftcodes} mã · {overview.economy.total_global_mails} thư global
                  </div>
                </div>
              </div>

              {/* Circulation + Quick x2 Event Toggle */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 space-y-3">
                  <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <span>Lưu Thông Tiền Tệ</span>
                  </h2>
                  <div className="grid grid-cols-3 gap-2.5 font-mono tabular-nums">
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                      <div className="text-[10px] font-bold text-amber-300">ELC</div>
                      <div className="mt-1 text-base font-black text-white truncate">
                        {fmtNum(overview.economy.total_elc_circulation)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3">
                      <div className="text-[10px] font-bold text-cyan-300">ATM</div>
                      <div className="mt-1 text-base font-black text-white truncate">
                        {fmtNum(overview.economy.total_atm_circulation)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-3">
                      <div className="text-[10px] font-bold text-violet-300">Bụi</div>
                      <div className="mt-1 text-base font-black text-white truncate">
                        {fmtNum(overview.economy.total_dust_circulation)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick x2 Event Toggle */}
                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    overview.x2_reward_event
                      ? 'border-amber-400/55 bg-amber-500/10'
                      : 'border-slate-800 bg-slate-900/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame
                        className={`h-5 w-5 ${
                          overview.x2_reward_event ? 'text-amber-400' : 'text-slate-500'
                        }`}
                      />
                      <h2 className="text-sm font-extrabold text-white">
                        Sự Kiện x2 Thưởng
                      </h2>
                    </div>
                    <button
                      type="button"
                      disabled={togglingX2}
                      onClick={() => void handleToggleX2Quick()}
                      className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-extrabold transition ${
                        overview.x2_reward_event
                          ? 'bg-amber-400 text-slate-950'
                          : 'border border-slate-700 bg-slate-950 text-slate-200 hover:border-amber-400/50'
                      }`}
                    >
                      {overview.x2_reward_event ? (
                        <ToggleRight className="h-5 w-5" />
                      ) : (
                        <ToggleLeft className="h-5 w-5" />
                      )}
                      <span>{overview.x2_reward_event ? 'ĐANG BẬT x2' : 'ĐANG TẮT'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={x2LabelInput}
                    onChange={(e) => setX2LabelInput(e.target.value)}
                    placeholder="Tên sự kiện (VD: Cuối Tuần x2)"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Gemini API Key Pool Health */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-cyan-400" />
                    <h2 className="text-sm font-extrabold text-white">
                      Gemini API Key Pool
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        overview.gemini_pool.configured
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {overview.gemini_pool.healthy_keys}/{overview.gemini_pool.total_keys} Khỏe
                    </span>
                    {overview.gemini_pool.backing_off_keys > 0 && (
                      <span className="rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/35 px-2.5 py-0.5 font-bold">
                        {overview.gemini_pool.backing_off_keys} Backoff
                      </span>
                    )}
                  </div>
                </div>

                {overview.gemini_pool.slots.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Chưa cấu hình GEMINI_API_KEYS trên máy chủ.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {overview.gemini_pool.slots.map((slot) => (
                      <div
                        key={slot.index}
                        className={`rounded-xl border p-3 text-xs font-mono ${
                          slot.healthy
                            ? 'border-emerald-500/30 bg-emerald-500/5'
                            : 'border-amber-500/35 bg-amber-500/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">
                            #{slot.index + 1} · {slot.masked_key}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                              slot.healthy
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/25 text-amber-200'
                            }`}
                          >
                            {slot.healthy
                              ? 'OK'
                              : `BACKOFF ${slot.backoff_remaining_secs}s`}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                          <span>Req: {slot.total_requests}</span>
                          <span>Err: {slot.total_errors}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* ================================================================
          SUB-TAB 2: USER MANAGEMENT
      ================================================================ */}
      {subTab === 'users' && (
        <div className="space-y-4">
          {/* Search / Filter / Create Toolbar */}
          <div className="flex flex-col md:flex-row gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/85 p-3.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUsersPage(1);
                }}
                placeholder="Tìm theo email, tên, ID..."
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as UserRole | '');
                setUsersPage(1);
              }}
              aria-label="Lọc vai trò"
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
            >
              <option value="">Tất Cả Quyền</option>
              <option value="super_admin">Super Admin</option>
              <option value="admin">Admin</option>
              <option value="moderator">Mod</option>
              <option value="user">User</option>
            </select>

            <select
              value={bannedFilter}
              onChange={(e) => {
                setBannedFilter(e.target.value as 'all' | 'active' | 'banned');
                setUsersPage(1);
              }}
              aria-label="Lọc trạng thái"
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
            >
              <option value="all">Mọi Trạng Thái</option>
              <option value="active">Hoạt Động</option>
              <option value="banned">Bị Khóa</option>
            </select>

            <button
              type="button"
              onClick={() => setShowCreateUser((v) => !v)}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-extrabold text-slate-950 hover:brightness-110 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo User Mới</span>
            </button>
          </div>

          {/* Create New User Form */}
          {showCreateUser && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-2xl border border-cyan-500/35 bg-slate-900/95 p-4 space-y-3 animate-fadeIn"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-cyan-200">
                  + Tạo Tài Khoản Mới
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateUser(false)}
                  aria-label="Đóng form"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email *"
                  className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="Tên hiển thị *"
                  className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu (>=6 ký tự) *"
                  className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  aria-label="Quyền tài khoản mới"
                  className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
                >
                  <option value="user">User</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                  {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                </select>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 items-end">
                <label className="space-y-1 text-[11px] font-mono text-amber-300">
                  <span>ELC</span>
                  <input
                    type="number"
                    min={0}
                    value={newElc}
                    onChange={(e) => setNewElc(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-mono text-cyan-300">
                  <span>ATM</span>
                  <input
                    type="number"
                    min={0}
                    value={newAtm}
                    onChange={(e) => setNewAtm(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-mono text-violet-300">
                  <span>Bụi</span>
                  <input
                    type="number"
                    min={0}
                    value={newDust}
                    onChange={(e) => setNewDust(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                  />
                </label>
                <button
                  type="submit"
                  disabled={mutatingUser}
                  className="col-span-3 sm:col-span-1 min-h-[42px] rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                >
                  Xác Nhận Tạo
                </button>
              </div>
            </form>
          )}

          {/* Users List + Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className={`${selectedUser ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-2.5`}>
              {loadingUsers ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs font-mono text-cyan-300">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Đang tải tài khoản...</span>
                </div>
              ) : users.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
                  Không có tài khoản phù hợp.
                </div>
              ) : (
                <div className="space-y-2">
                  {users.map((u) => {
                    const active = selectedUser?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => openInspector(u)}
                        className={`w-full text-left rounded-2xl border p-3.5 transition ${
                          active
                            ? 'border-amber-400/65 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-sm text-white truncate">
                                {u.display_name}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${
                                  ROLE_LABELS[u.role].cls
                                }`}
                              >
                                {ROLE_LABELS[u.role].label}
                              </span>
                              {u.banned && (
                                <span className="rounded-full bg-rose-500/20 border border-rose-400/50 px-2 py-0.5 text-[10px] font-black text-rose-300">
                                  BANNED
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono text-slate-400 truncate">
                              {u.email} · ID: {u.id.slice(0, 8)}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold tabular-nums">
                            <span className="text-amber-300">{fmtNum(u.elc)} ELC</span>
                            <span className="text-cyan-300">{fmtNum(u.atm)} ATM</span>
                            <span className="text-violet-300">{fmtNum(u.atom_dust)} Bụi</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pagination */}
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2 text-xs font-mono">
                <span className="text-slate-400">
                  Tổng {fmtNum(usersTotal)} · Trang {usersPage}/{usersTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={usersPage <= 1}
                    onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                    aria-label="Trang trước"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={usersPage >= usersTotalPages}
                    onClick={() => setUsersPage((p) => Math.min(usersTotalPages, p + 1))}
                    aria-label="Trang sau"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-200 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Selected User Inspector */}
            {selectedUser && (
              <div className="xl:col-span-5 rounded-2xl border border-amber-400/35 bg-slate-900/95 p-4 space-y-4 h-fit">
                <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-extrabold text-white">
                      {selectedUser.display_name}
                    </h3>
                    <p className="truncate text-[11px] font-mono text-slate-400">
                      {selectedUser.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    aria-label="Đóng quản lý user"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Profile, Role & Moderation */}
                <div className="space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                    Hồ Sơ & Kiểm Duyệt
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Tên hiển thị"
                      className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                      aria-label="Đổi quyền"
                      className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
                    >
                      <option value="user">USER</option>
                      <option value="moderator">MOD</option>
                      <option value="admin">ADMIN</option>
                      {isSuperAdmin && <option value="super_admin">SUPER ADMIN</option>}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={resetPw}
                      onChange={(e) => setResetPw(e.target.value)}
                      placeholder="Đặt lại mật khẩu mới (tùy chọn)"
                      className="flex-1 min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={mutatingUser}
                      onClick={() => void handleSaveUserProfile()}
                      className="min-h-[40px] rounded-xl bg-cyan-500 px-3.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                    >
                      Lưu
                    </button>
                  </div>

                  {/* Ban / Mute */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      placeholder="Lý do khóa..."
                      className="flex-1 min-w-[140px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={mutatingUser}
                      onClick={() => void handleToggleBan()}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                        selectedUser.banned
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-rose-500/20 border border-rose-400/50 text-rose-200 hover:bg-rose-500/30'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>{selectedUser.banned ? 'Mở Khóa' : 'Khóa TK'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 mr-1">
                      <VolumeX className="h-3.5 w-3.5" /> Mute:
                    </span>
                    {[
                      { label: '15p', mins: 15 },
                      { label: '60p', mins: 60 },
                      { label: '24h', mins: 1440 },
                      { label: 'Gỡ Mute', mins: 0 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={mutatingUser}
                        onClick={() => void handleMuteMinutes(opt.mins)}
                        className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] font-bold text-slate-200 hover:border-amber-400/50"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Currency Adjuster */}
                <form
                  onSubmit={handleAdjustCurrency}
                  className="space-y-2.5 border-t border-slate-800 pt-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      Điều Chỉnh Tiền Tệ
                    </span>
                    <div className="flex gap-1 rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px] font-bold">
                      {(['add', 'subtract', 'set'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCurMode(m)}
                          className={`rounded-md px-2 py-1 ${
                            curMode === m
                              ? 'bg-amber-400 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m === 'add' ? '+ Cộng' : m === 'subtract' ? '- Trừ' : '= Đặt'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1 text-[10px] font-mono text-amber-300">
                      <span>ELC ({fmtNum(selectedUser.elc)})</span>
                      <input
                        type="number"
                        min={0}
                        value={curElc}
                        onChange={(e) => setCurElc(Number(e.target.value))}
                        className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-1 text-[10px] font-mono text-cyan-300">
                      <span>ATM ({fmtNum(selectedUser.atm)})</span>
                      <input
                        type="number"
                        min={0}
                        value={curAtm}
                        onChange={(e) => setCurAtm(Number(e.target.value))}
                        className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-1 text-[10px] font-mono text-violet-300">
                      <span>Bụi ({fmtNum(selectedUser.atom_dust)})</span>
                      <input
                        type="number"
                        min={0}
                        value={curDust}
                        onChange={(e) => setCurDust(Number(e.target.value))}
                        className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={curNote}
                      onChange={(e) => setCurNote(e.target.value)}
                      placeholder="Ghi chú nhật ký..."
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={mutatingUser}
                      className="min-h-[38px] rounded-lg bg-amber-400 px-3.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                    >
                      Áp Dụng
                    </button>
                  </div>
                </form>

                {/* Grant / Revoke Items, Cards, Heroes, Skins, Themes, Frames */}
                <form
                  onSubmit={handleGrantRevoke}
                  className="space-y-2.5 border-t border-slate-800 pt-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      Cấp / Thu Hồi Vật Phẩm
                    </span>
                    <div className="flex gap-1 rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setGrantAction('grant')}
                        className={`rounded-md px-2.5 py-1 ${
                          grantAction === 'grant'
                            ? 'bg-emerald-400 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        Cấp
                      </button>
                      <button
                        type="button"
                        onClick={() => setGrantAction('revoke')}
                        className={`rounded-md px-2.5 py-1 ${
                          grantAction === 'revoke'
                            ? 'bg-rose-400 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        Thu Hồi
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={grantType}
                      onChange={(e) =>
                        setGrantType(
                          e.target.value as
                            | 'card'
                            | 'hero'
                            | 'skin'
                            | 'theme'
                            | 'avatar_frame'
                            | 'item'
                            | 'element',
                        )
                      }
                      aria-label="Loại vật phẩm"
                      className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-bold text-white"
                    >
                      <option value="item">Shop Item</option>
                      <option value="theme">Theme</option>
                      <option value="avatar_frame">Khung Avatar</option>
                      <option value="skin">Skin MOBA</option>
                      <option value="hero">Tướng MOBA</option>
                      <option value="card">Thẻ Bài (Card ID)</option>
                      <option value="element">Nguyên Tố (Z: 1-118)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={grantQty}
                      onChange={(e) => setGrantQty(Number(e.target.value))}
                      placeholder="SL"
                      className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                    />
                  </div>

                  {shopItems.length > 0 && grantType !== 'card' && grantType !== 'element' && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setGrantTargetId(e.target.value);
                      }}
                      aria-label="Chọn nhanh từ Shop"
                      className="w-full min-h-[36px] rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 text-[11px] text-slate-300"
                    >
                      <option value="">-- Chọn nhanh vật phẩm Shop --</option>
                      {shopItems.map((si) => (
                        <option key={si.id} value={si.id}>
                          {si.name_vi} ({si.id})
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={grantTargetId}
                      onChange={(e) => setGrantTargetId(e.target.value)}
                      placeholder={
                        grantType === 'element'
                          ? 'Số hiệu Z (VD: 79)'
                          : grantType === 'card'
                            ? 'Card ID (VD: el_au)'
                            : 'Item ID (VD: frame_dragon_spine)'
                      }
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={mutatingUser}
                      className={`min-h-[38px] rounded-lg px-3.5 text-xs font-extrabold text-slate-950 ${
                        grantAction === 'grant' ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    >
                      Thực Thi
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 3: MAIL & GLOBAL BROADCAST
      ================================================================ */}
      {subTab === 'mail' && (
        <form
          onSubmit={handleSendMail}
          className="max-w-3xl rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-cyan-400" />
              <h2 className="text-base font-extrabold text-white">
                Soạn Thư Phát Quà
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setMailGlobal((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                mailGlobal
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-950 text-slate-300'
              }`}
            >
              <Globe2 className="h-4 w-4" />
              <span>
                {mailGlobal ? 'Toàn Server (Global WS)' : 'Người Dùng Cụ Thể'}
              </span>
            </button>
          </div>

          {!mailGlobal && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                Danh Sách User ID (cách nhau bằng dấu phẩy hoặc xuống dòng)
              </label>
              <textarea
                rows={2}
                value={mailUserIds}
                onChange={(e) => setMailUserIds(e.target.value)}
                placeholder="uuid-1, uuid-2..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold text-slate-300">Tiêu Đề *</label>
              <input
                type="text"
                required
                value={mailTitle}
                onChange={(e) => setMailTitle(e.target.value)}
                placeholder="Quà Bảo Trì & Tri Ân"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Hết Hạn (Giờ)</label>
              <input
                type="number"
                min={0}
                value={mailExpiresHours}
                onChange={(e) => setMailExpiresHours(Number(e.target.value))}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-300">Nội Dung *</label>
            <textarea
              rows={3}
              required
              value={mailBody}
              onChange={(e) => setMailBody(e.target.value)}
              placeholder="Cảm ơn các nhà giả kim đã đồng hành cùng ELEMENTA!"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {/* Attachments */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Đính Kèm Phần Thưởng
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-amber-300">
                <span>+ELC</span>
                <input
                  type="number"
                  min={0}
                  value={mailElc}
                  onChange={(e) => setMailElc(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-cyan-300">
                <span>+ATM</span>
                <input
                  type="number"
                  min={0}
                  value={mailAtm}
                  onChange={(e) => setMailAtm(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-violet-300">
                <span>+Bụi</span>
                <input
                  type="number"
                  min={0}
                  value={mailDust}
                  onChange={(e) => setMailDust(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-sky-300">
                <span>Card IDs (phẩy cách)</span>
                <input
                  type="text"
                  value={mailCards}
                  onChange={(e) => setMailCards(e.target.value)}
                  placeholder="el_au, fusion_h2o"
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-emerald-300">
                <span>Shop / Cosmetic IDs (phẩy cách)</span>
                <input
                  type="text"
                  value={mailItems}
                  onChange={(e) => setMailItems(e.target.value)}
                  placeholder="frame_dragon_spine, theme_alchemist_gold"
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={sendingMail}
            className="flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 text-sm font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
          >
            {sendingMail ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>
              {mailGlobal ? 'Phát Quà Toàn Server' : 'Gửi Thư Cá Nhân'}
            </span>
          </button>
        </form>
      )}

      {/* ================================================================
          SUB-TAB 4: GIFTCODE GENERATOR (MANUAL & BATCH 10-500 + CSV)
      ================================================================ */}
      {subTab === 'giftcodes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateGiftcode}
            className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-amber-400" />
                <h2 className="text-base font-extrabold text-white">
                  Tạo Giftcode
                </h2>
              </div>
              <div className="flex gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setCodeMode('single')}
                  className={`min-h-[36px] rounded-lg px-3 ${
                    codeMode === 'single'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mã Thủ Công
                </button>
                <button
                  type="button"
                  onClick={() => setCodeMode('batch')}
                  className={`min-h-[36px] rounded-lg px-3 ${
                    codeMode === 'batch'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sinh Hàng Loạt (10–500)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {codeMode === 'single' ? (
                <label className="space-y-1 text-xs font-bold text-slate-300">
                  <span>Mã Code *</span>
                  <input
                    type="text"
                    required
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    placeholder="ELEMENTA2026"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs font-bold uppercase text-white"
                  />
                </label>
              ) : (
                <>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    <span>Tiền Tố (Prefix)</span>
                    <input
                      type="text"
                      value={batchPrefix}
                      onChange={(e) => setBatchPrefix(e.target.value.toUpperCase())}
                      placeholder="CHEM"
                      className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs font-bold uppercase text-white"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    <span>Số Lượng (10–500)</span>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={batchCount}
                      onChange={(e) => setBatchCount(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white"
                    />
                  </label>
                </>
              )}

              <label className="space-y-1 text-xs font-bold text-slate-300">
                <span>Tiêu Đề Quà</span>
                <input
                  type="text"
                  value={codeTitle}
                  onChange={(e) => setCodeTitle(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>

              <label className="space-y-1 text-xs font-bold text-slate-300">
                <span>Tổng Lượt Dùng</span>
                <input
                  type="number"
                  min={1}
                  value={codeMaxUses}
                  onChange={(e) => setCodeMaxUses(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-amber-300">
                <span>+ELC</span>
                <input
                  type="number"
                  min={0}
                  value={codeElc}
                  onChange={(e) => setCodeElc(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-cyan-300">
                <span>+ATM</span>
                <input
                  type="number"
                  min={0}
                  value={codeAtm}
                  onChange={(e) => setCodeAtm(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-violet-300">
                <span>+Bụi</span>
                <input
                  type="number"
                  min={0}
                  value={codeDust}
                  onChange={(e) => setCodeDust(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-slate-300">
                <span>Hạn (Giờ)</span>
                <input
                  type="number"
                  min={0}
                  value={codeExpiresHours}
                  onChange={(e) => setCodeExpiresHours(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-sky-300">
                <span>Card IDs</span>
                <input
                  type="text"
                  value={codeCards}
                  onChange={(e) => setCodeCards(e.target.value)}
                  placeholder="el_au, fusion_h2o"
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-emerald-300">
                <span>Shop Item IDs</span>
                <input
                  type="text"
                  value={codeItems}
                  onChange={(e) => setCodeItems(e.target.value)}
                  placeholder="frame_dragon_spine"
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={creatingCode}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
              >
                {creatingCode ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>
                  {codeMode === 'single' ? 'Tạo Giftcode' : `Sinh ${batchCount} Mã`}
                </span>
              </button>

              {lastBatchCsv && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsvFile(
                        `elementa-batch-${lastBatchCsv.count}-${Date.now()}.csv`,
                        lastBatchCsv.csv,
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Download className="h-4 w-4" />
                    <span>Xuất CSV ({lastBatchCsv.count} mã)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(lastBatchCsv.csv);
                      pushToast('info', 'Đã chép CSV vào bộ nhớ tạm.');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-xs font-bold text-slate-200"
                  >
                    <Copy className="h-4 w-4" />
                    <span>Copy CSV</span>
                  </button>
                </>
              )}
            </div>
          </form>

          {/* Giftcode Table */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">
                Danh Sách Giftcode ({fmtNum(giftcodesTotal)})
              </h3>
              {giftcodes.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportAllGiftcodesCsv}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-cyan-300 hover:border-cyan-400/50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Xuất CSV Toàn Bộ</span>
                </button>
              )}
            </div>

            {loadingCodes ? (
              <div className="py-8 text-center text-xs font-mono text-cyan-300">
                Đang tải...
              </div>
            ) : giftcodes.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Chưa có Giftcode nào.
              </div>
            ) : (
              <div className="space-y-2">
                {giftcodes.map((g) => (
                  <div
                    key={g.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-black text-amber-300">
                          {g.code}
                        </span>
                        <span className="text-xs font-bold text-white truncate">
                          {g.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
                        <span>
                          Dùng: {g.used_count}/{g.max_uses}
                        </span>
                        {g.rewards.elc > 0 && (
                          <span className="text-amber-300">+{g.rewards.elc} ELC</span>
                        )}
                        {g.rewards.atm > 0 && (
                          <span className="text-cyan-300">+{g.rewards.atm} ATM</span>
                        )}
                        {g.rewards.atom_dust > 0 && (
                          <span className="text-violet-300">+{g.rewards.atom_dust} Bụi</span>
                        )}
                        {g.expires_at && (
                          <span>Hạn {fmtDateTime(g.expires_at)}</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleGiftcode(g)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                        g.active
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {g.active ? (
                        <ToggleRight className="h-4 w-4" />
                      ) : (
                        <ToggleLeft className="h-4 w-4" />
                      )}
                      <span>{g.active ? 'Đang Bật' : 'Đã Tắt'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 5: SHOP PRICES & BOOSTER DROP RATES CONFIG
      ================================================================ */}
      {subTab === 'config' && (
        <div className="space-y-4">
          {/* x2 Event + Maintenance */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-extrabold text-white">
                  Sự Kiện & Thông Báo Hệ Thống
                </h2>
              </div>
              {config && (
                <span className="font-mono text-[11px] text-slate-400">
                  Cập nhật: {fmtDateTime(config.updated_at)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setConfigX2((v) => !v)}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-extrabold ${
                  configX2
                    ? 'border-amber-400/60 bg-amber-400 text-slate-950'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                <Flame className="h-4 w-4" />
                <span>{configX2 ? 'x2 Thưởng: ĐANG BẬT' : 'x2 Thưởng: TẮT'}</span>
              </button>

              <input
                type="text"
                value={configX2Label}
                onChange={(e) => setConfigX2Label(e.target.value)}
                placeholder="Nhãn sự kiện x2"
                className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
              />

              <input
                type="text"
                value={maintenanceNotice}
                onChange={(e) => setMaintenanceNotice(e.target.value)}
                placeholder="Thông báo bảo trì (để trống nếu không)"
                className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
              />
            </div>
          </div>

          {/* Booster Drop Rate Override */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-extrabold text-white">
                  Tỷ Lệ Rơi Gói Thẻ (bps · Tổng 10.000 = 100%)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-black tabular-nums ${
                    totalRateBps === 10_000
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {(totalRateBps / 100).toFixed(2)}%
                </span>
                <button
                  type="button"
                  onClick={() => setUseRateOverride((v) => !v)}
                  className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold ${
                    useRateOverride
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {useRateOverride ? 'Đang Ghi Đè' : 'Dùng Mặc Định'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(
                [
                  ['common_bps', 'Common', 'text-slate-300'],
                  ['rare_bps', 'Rare', 'text-sky-300'],
                  ['epic_bps', 'Epic', 'text-fuchsia-300'],
                  ['legendary_bps', 'Legendary', 'text-amber-300'],
                  ['mythic_bps', 'Mythic', 'text-rose-300'],
                ] as const
              ).map(([field, label, cls]) => (
                <label key={field} className={`space-y-1 text-xs font-mono ${cls}`}>
                  <span>
                    {label} ({(ratesDraft[field] / 100).toFixed(2)}%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    disabled={!useRateOverride}
                    value={ratesDraft[field]}
                    onChange={(e) =>
                      setRatesDraft((prev) => ({
                        ...prev,
                        [field]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white disabled:opacity-45"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Shop Price Overrides */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-white">
              Ghi Đè Giá Shop ({shopItems.length} vật phẩm)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {shopItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {item.name_vi}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      Gốc: {fmtNum(item.base_price ?? item.price)}{' '}
                      {item.currency === 'QuantumCrystals' ? 'ATM' : 'ELC'}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={priceOverrides[item.id] ?? ''}
                    onChange={(e) =>
                      setPriceOverrides((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder={String(item.base_price ?? item.price)}
                    className="w-24 min-h-[38px] shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 font-mono text-xs text-amber-200 text-right"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig()}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-6 text-sm font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
            >
              {savingConfig ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Lưu & Hot-Reload Cấu Hình</span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 6: ADMIN AUDIT LOGS
      ================================================================ */}
      {subTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/85 p-3.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Lọc theo actor, action, target ID..."
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-white"
              />
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-2 font-mono text-xs text-slate-400">
              <span>
                {fmtNum(auditTotal)} bản ghi · Trang {auditPage}/{auditTotalPages}
              </span>
              <button
                type="button"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                aria-label="Trang nhật ký trước"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={auditPage >= auditTotalPages}
                onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                aria-label="Trang nhật ký sau"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-white disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loadingAudit ? (
            <div className="py-10 text-center text-xs font-mono text-cyan-300">
              Đang tải nhật ký quản trị...
            </div>
          ) : filteredAuditLogs.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              Chưa có nhật ký nào.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/85 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-cyan-500/15 border border-cyan-400/35 px-2 py-0.5 font-mono text-[11px] font-extrabold text-cyan-200">
                        {log.action}
                      </span>
                      <span className="font-mono text-xs font-bold text-white">
                        {log.actor_email}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${
                          ROLE_LABELS[log.actor_role].cls
                        }`}
                      >
                        {ROLE_LABELS[log.actor_role].label}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {fmtDateTime(log.created_at)}
                    </span>
                  </div>

                  {log.target_id && (
                    <div className="font-mono text-[11px] text-amber-300">
                      Target: {log.target_id}
                    </div>
                  )}

                  <pre className="overflow-x-auto rounded-lg bg-slate-950/90 border border-slate-800/80 p-2 font-mono text-[11px] text-slate-300">
                    {JSON.stringify(log.details)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default AdminConsoleTab;
