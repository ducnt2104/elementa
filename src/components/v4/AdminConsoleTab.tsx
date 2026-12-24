// src/components/v4/AdminConsoleTab.tsx
// Full Production RBAC Admin Management Suite for ELEMENTA (/admin)
// 5 Core Pillars: Realtime Monitoring & Broadcast, Player Management (Collection/History/Warn/Ban/Currency/Grant),
// Live-Ops Content & Balance (CRUD Cards, Archetype Decks, MOBA Heroes, Shop Items & Gacha Drop Rates),
// Mail & Giftbox (Single / Rank Tier / All Server), Advanced Giftcode System (8-12 char generator, per-user limit,
// expiry datetime, active toggle & redemption report), and Searchable Audit Log.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Dices,
  Download,
  FileText,
  Flame,
  Gift,
  Globe2,
  History,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Megaphone,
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
  Swords,
  Ticket,
  ToggleLeft,
  ToggleRight,
  Trash2,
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
import { PLAYABLE_CARDS } from '../../data/playableCardsData';
import { ARCHETYPE_DECKS } from '../../data/archetypeDecksData';
import { HEROES_CATALOG } from '../../game/data/heroesData';

export interface AdminConsoleTabProps {
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onRequireAuth?: () => void;
}

type AdminSubTab =
  | 'overview'
  | 'users'
  | 'liveops'
  | 'mail'
  | 'giftcodes'
  | 'audit';

type LiveOpsSection = 'cards' | 'decks' | 'heroes' | 'shop_rates';
type MailAudienceMode = 'single' | 'rank_tier' | 'all_server';

interface AdminToast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface LiveOpsCardRow {
  id: string;
  name_vi: string;
  rarity: string;
  atk: number;
  def: number;
  level: number;
  isCustom?: boolean;
}

interface LiveOpsDeckRow {
  id: string;
  name: string;
  archetypeKey: string;
  difficulty: string;
  cardCount: number;
  signatureEquation: string;
  isCustom?: boolean;
}

interface LiveOpsHeroRow {
  id: string;
  symbol: string;
  name_vi: string;
  role: string;
  maxHp: number;
  attackDamage: number;
  armor: number;
  movementSpeed: number;
  qCooldown: number;
  wCooldown: number;
  eCooldown: number;
  rCooldown: number;
  isCustom?: boolean;
}

interface GiftcodeRedemptionRow {
  user_id: string;
  email: string;
  display_name: string;
  redeemed_at: string;
}

interface UserMatchHistoryRow {
  id: string;
  mode: string;
  outcome: string;
  opponent: string;
  duration_or_turns: string;
  mmr_delta: number;
  played_at: string;
}

interface TelemetryMetrics {
  api_avg_latency_ms: number;
  ws_avg_latency_ms: number;
  online_ccu: number;
  active_matches: number;
  active_rooms: number;
}

const DEFAULT_RATES: BoosterDropRates = {
  common_bps: 5500,
  rare_bps: 3000,
  epic_bps: 1100,
  legendary_bps: 350,
  mythic_bps: 50,
};

const RANK_TIER_GROUPS = [
  { id: 'BRONZE', label: 'Đồng (Bronze)' },
  { id: 'SILVER', label: 'Bạc (Silver)' },
  { id: 'GOLD', label: 'Vàng (Gold)' },
  { id: 'PLATINUM', label: 'Bạch Kim (Platinum)' },
  { id: 'DIAMOND', label: 'Kim Cương (Diamond)' },
  { id: 'MASTER', label: 'Cao Thủ (Master)' },
  { id: 'GRANDMASTER', label: 'Đại Kiện Tướng (Grandmaster)' },
] as const;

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

const LIVEOPS_LOCAL_KEY = 'elementa_admin_liveops_overrides_v1';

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

function generateRandomGiftcode(len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const clamped = Math.min(12, Math.max(8, len));
  let out = '';
  for (let i = 0; i < clamped; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function buildDefaultCards(): LiveOpsCardRow[] {
  return PLAYABLE_CARDS.slice(0, 80).map((c) => ({
    id: c.id,
    name_vi: c.name,
    rarity: c.rarity || 'COMMON',
    atk: c.atk ?? 1200,
    def: c.def ?? 1000,
    level: c.level ?? 4,
  }));
}

function buildDefaultDecks(): LiveOpsDeckRow[] {
  return ARCHETYPE_DECKS.map((d) => ({
    id: d.id,
    name: d.name,
    archetypeKey: d.archetypeKey,
    difficulty: d.difficulty,
    cardCount: d.mainDeck.length,
    signatureEquation: d.signatureEquation,
  }));
}

function buildDefaultHeroes(): LiveOpsHeroRow[] {
  return HEROES_CATALOG.map((h) => ({
    id: h.id,
    symbol: h.symbol,
    name_vi: h.name_vi,
    role: h.role,
    maxHp: h.baseStats.maxHp,
    attackDamage: h.baseStats.attackDamage,
    armor: h.baseStats.armor,
    movementSpeed: h.baseStats.movementSpeed,
    qCooldown: h.skills.q.cooldownSeconds,
    wCooldown: h.skills.w.cooldownSeconds,
    eCooldown: h.skills.e.cooldownSeconds,
    rCooldown: h.skills.r.cooldownSeconds,
  }));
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

  // 1. Realtime Overview, Telemetry & Broadcast Banner State
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryMetrics>({
    api_avg_latency_ms: 18,
    ws_avg_latency_ms: 24,
    online_ccu: 0,
    active_matches: 0,
    active_rooms: 0,
  });
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [x2LabelInput, setX2LabelInput] = useState('Sự Kiện x2 Cuối Tuần');
  const [togglingX2, setTogglingX2] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastSeverity, setBroadcastSeverity] = useState<
    'event' | 'info' | 'warning' | 'maintenance'
  >('event');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // 2. Player Management State
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [bannedFilter, setBannedFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'manage' | 'collection' | 'history'>('manage');
  const [selectedUserHistory, setSelectedUserHistory] = useState<UserMatchHistoryRow[]>([]);
  const [collectionFilter, setCollectionFilter] = useState('');
  const [warnReason, setWarnReason] = useState('');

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

  // 3. Live-Ops Content & Balance State
  const [liveOpsSection, setLiveOpsSection] = useState<LiveOpsSection>('cards');
  const [liveCards, setLiveCards] = useState<LiveOpsCardRow[]>(() => buildDefaultCards());
  const [cardSearch, setCardSearch] = useState('');
  const [newCardId, setNewCardId] = useState('');
  const [newCardName, setNewCardName] = useState('');
  const [newCardAtk, setNewCardAtk] = useState(1800);
  const [newCardDef, setNewCardDef] = useState(1400);
  const [newCardRarity, setNewCardRarity] = useState('RARE');

  const [liveDecks, setLiveDecks] = useState<LiveOpsDeckRow[]>(() => buildDefaultDecks());
  const [newDeckName, setNewDeckName] = useState('');
  const [newDeckEq, setNewDeckEq] = useState('');

  const [liveHeroes, setLiveHeroes] = useState<LiveOpsHeroRow[]>(() => buildDefaultHeroes());
  const [newHeroSymbol, setNewHeroSymbol] = useState('');
  const [newHeroName, setNewHeroName] = useState('');

  const [config, setConfig] = useState<ServerRuntimeConfig | null>(null);
  const [shopItems, setShopItems] = useState<ShopCatalogItem[]>([]);
  const [priceOverrides, setPriceOverrides] = useState<Record<string, string>>({});
  const [newShopId, setNewShopId] = useState('');
  const [newShopName, setNewShopName] = useState('');
  const [newShopPrice, setNewShopPrice] = useState(400);
  const [newShopCurrency, setNewShopCurrency] = useState<'Atoms' | 'QuantumCrystals'>('Atoms');
  const [ratesDraft, setRatesDraft] = useState<BoosterDropRates>(DEFAULT_RATES);
  const [useRateOverride, setUseRateOverride] = useState(false);
  const [configX2, setConfigX2] = useState(false);
  const [configX2Label, setConfigX2Label] = useState('Tỷ Lệ Tiêu Chuẩn');
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // 4. Mail & Giftbox State (1 player / Rank Tier / All Server)
  const [mailAudience, setMailAudience] = useState<MailAudienceMode>('all_server');
  const [mailRankTier, setMailRankTier] = useState<string>('GOLD');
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

  // 5. Advanced Giftcode State (Random 8-12 gen, global & per-user limit, expiry datetime, redemption report)
  const [giftcodes, setGiftcodes] = useState<GiftcodeRecord[]>([]);
  const [giftcodesTotal, setGiftcodesTotal] = useState(0);
  const [loadingCodes, setLoadingCodes] = useState(false);
  const [codeMode, setCodeMode] = useState<'single' | 'batch'>('single');
  const [manualCode, setManualCode] = useState('');
  const [randomLen, setRandomLen] = useState<8 | 10 | 12>(10);
  const [batchCount, setBatchCount] = useState(20);
  const [batchPrefix, setBatchPrefix] = useState('ELM');
  const [codeTitle, setCodeTitle] = useState('Quà ELEMENTA 2026');
  const [codeMaxUses, setCodeMaxUses] = useState(100);
  const [codePerUserLimit, setCodePerUserLimit] = useState(1);
  const [codeExpiresAt, setCodeExpiresAt] = useState('');
  const [codeElc, setCodeElc] = useState(300);
  const [codeAtm, setCodeAtm] = useState(50);
  const [codeDust, setCodeDust] = useState(50);
  const [codeCards, setCodeCards] = useState('');
  const [codeItems, setCodeItems] = useState('');
  const [creatingCode, setCreatingCode] = useState(false);
  const [lastBatchCsv, setLastBatchCsv] = useState<{ count: number; csv: string } | null>(null);
  const [inspectingCode, setInspectingCode] = useState<GiftcodeRecord | null>(null);
  const [redemptionReport, setRedemptionReport] = useState<GiftcodeRedemptionRow[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);

  // 6. Audit Logs State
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
    }, 3800);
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

  // Live WS CCU & room updates
  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    return wsClient.on('ONLINE_COUNT', (ev) => {
      setTelemetry((prev) => ({
        ...prev,
        online_ccu: ev.online_ccu,
        active_matches: ev.active_matches ?? prev.active_matches,
        active_rooms: ev.active_rooms ?? prev.active_rooms,
      }));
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
    const t0 = performance.now();
    try {
      const res = await rustApiClient.adminOverview();
      const apiLatency = Math.max(1, Math.round(performance.now() - t0));
      setOverview(res);
      setX2LabelInput(res.x2_event_label || 'Sự Kiện x2 Cuối Tuần');

      // Query dedicated strongly-typed `/api/admin/metrics`
      try {
        const metrics = await rustApiClient.adminGetMetrics();
        setTelemetry({
          api_avg_latency_ms: metrics.api_avg_latency_ms ?? apiLatency,
          ws_avg_latency_ms: metrics.ws_avg_latency_ms ?? Math.round(apiLatency * 1.15),
          online_ccu: metrics.online_ccu ?? res.online_ccu,
          active_matches: metrics.active_matches ?? res.active_matches,
          active_rooms: metrics.active_rooms ?? res.active_rooms,
        });
      } catch {
        setTelemetry({
          api_avg_latency_ms: apiLatency,
          ws_avg_latency_ms: Math.round(apiLatency * 1.15),
          online_ccu: res.online_ccu,
          active_matches: res.active_matches,
          active_rooms: res.active_rooms,
        });
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được chỉ số Tổng Quan.',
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
        banned: bannedFilter === 'all' ? undefined : bannedFilter === 'banned',
        page: usersPage,
        limit: 15,
      });
      setUsers(res.users);
      setUsersTotal(res.total);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không tải được danh sách người chơi.',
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
        err instanceof RustApiError ? err.message : 'Không tải được danh sách Giftcode.',
      );
    } finally {
      setLoadingCodes(false);
    }
  }, [pushToast]);

  const loadConfigAndLiveOps = useCallback(async () => {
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
        err instanceof RustApiError ? err.message : 'Không tải được cấu hình Live-Ops.',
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
        err instanceof RustApiError ? err.message : 'Không tải được Nhật ký kiểm toán.',
      );
    } finally {
      setLoadingAudit(false);
    }
  }, [auditPage, pushToast]);

  // Restore saved local Live-Ops overrides on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LIVEOPS_LOCAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          cards?: LiveOpsCardRow[];
          decks?: LiveOpsDeckRow[];
          heroes?: LiveOpsHeroRow[];
        };
        if (Array.isArray(parsed.cards) && parsed.cards.length > 0) setLiveCards(parsed.cards);
        if (Array.isArray(parsed.decks) && parsed.decks.length > 0) setLiveDecks(parsed.decks);
        if (Array.isArray(parsed.heroes) && parsed.heroes.length > 0) setLiveHeroes(parsed.heroes);
      }
    } catch {
      // ignore
    }
  }, []);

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
    if (subTab === 'liveops') void loadConfigAndLiveOps();
    if (subTab === 'giftcodes') void loadGiftcodes();
    if (subTab === 'audit') void loadAuditLogs();
  }, [
    isAuthorizedAdmin,
    subTab,
    loadOverview,
    loadUsers,
    loadConfigAndLiveOps,
    loadGiftcodes,
    loadAuditLogs,
  ]);

  const openInspector = async (u: PublicUser) => {
    setSelectedUser(u);
    setInspectorTab('manage');
    setEditName(u.display_name);
    setEditRole(u.role);
    setResetPw('');
    setBanReason(u.ban_reason ?? '');
    setWarnReason('');
    setCurMode('add');
    setCurElc(0);
    setCurAtm(0);
    setCurDust(0);
    setCurNote('');
    setGrantAction('grant');
    setGrantType('item');
    setGrantTargetId(shopItems[0]?.id ?? 'frame_dragon_spine');
    setGrantQty(1);
    setSelectedUserHistory([]);

    // Fetch full player inventory, warnings & match history via strongly-typed endpoint
    try {
      const inspected = await rustApiClient.adminInspectUser(u.id);
      if (inspected.user) {
        setSelectedUser(inspected.user);
      }
      if (Array.isArray(inspected.match_history)) {
        setSelectedUserHistory(
          inspected.match_history.map((m) => {
            const sum = m.summary ?? {};
            const isWin = m.winner_id === u.id;
            const opponentName =
              typeof sum.opponent_name === 'string'
                ? sum.opponent_name
                : m.player_ids.find((pid) => pid !== u.id) || 'AI';
            const turnsOrDur =
              typeof sum.turns === 'number'
                ? `${sum.turns} lượt`
                : typeof sum.duration_secs === 'number'
                  ? `${sum.duration_secs}s`
                  : '—';
            const mmrDelta = typeof sum.mmr_delta === 'number' ? sum.mmr_delta : 0;
            return {
              id: m.id,
              mode: m.mode.toUpperCase(),
              outcome: isWin ? 'VICTORY' : m.winner_id ? 'DEFEAT' : 'DRAW',
              opponent: opponentName,
              duration_or_turns: turnsOrDur,
              mmr_delta: mmrDelta,
              played_at: m.ended_at || m.started_at,
            };
          }),
        );
      }
    } catch {
      // Non-fatal
    }
  };

  const syncUpdatedUserInList = (updated: PublicUser) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setSelectedUser(updated);
    if (currentUser && updated.id === currentUser.id) {
      setCurrentUser(updated);
      onUserChange?.(updated);
    }
  };

  // === BROADCAST BANNER HANDLER ===
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = broadcastMessage.trim();
    if (!msg) return;
    setSendingBroadcast(true);
    soundManagerV4.playSfx('ui_click');
    try {
      await rustApiClient.adminSendBroadcast({
        message: msg,
        severity: broadcastSeverity,
      });

      // Immediately dispatch live banner to current client shell
      window.dispatchEvent(
        new CustomEvent('elementa:broadcast_banner', {
          detail: {
            id: String(Date.now()),
            message: msg,
            severity: broadcastSeverity,
            sender: currentUser?.display_name || 'Ban Quản Trị ELEMENTA',
            timestamp: new Date().toISOString(),
          },
        }),
      );
      setBroadcastMessage('');
      pushToast('success', 'Đã phát Thông Báo Toàn Máy Chủ (Broadcast Banner)!');
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Phát thông báo thất bại.',
      );
    } finally {
      setSendingBroadcast(false);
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
        x2_event_label: x2LabelInput.trim() || (nextFlag ? 'Sự Kiện x2 Thưởng' : 'Tỷ Lệ Tiêu Chuẩn'),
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
          ? 'Đã BẬT Sự Kiện x2 Thưởng toàn máy chủ!'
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

  // === USER MANAGEMENT HANDLERS ===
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

  const handleIssueWarning = async () => {
    if (!selectedUser || !warnReason.trim()) {
      pushToast('error', 'Vui lòng nhập nội dung cảnh cáo.');
      return;
    }
    setMutatingUser(true);
    try {
      const res = await rustApiClient.adminWarnUser(selectedUser.id, warnReason.trim(), true);
      syncUpdatedUserInList(res.user);
      setWarnReason('');
      pushToast('success', `Đã gửi cảnh cáo tới ${selectedUser.display_name} & ghi nhận Audit Log!`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Gửi cảnh cáo thất bại.',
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
        atom_dust: curMode === 'set' || curDust !== 0 ? Number(curDust) : undefined,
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

  // === LIVE-OPS PERSISTENCE & CRUD ===
  const persistLiveOpsOverrides = async (
    nextCards: LiveOpsCardRow[],
    nextDecks: LiveOpsDeckRow[],
    nextHeroes: LiveOpsHeroRow[],
    successMsg: string,
  ) => {
    try {
      localStorage.setItem(
        LIVEOPS_LOCAL_KEY,
        JSON.stringify({ cards: nextCards, decks: nextDecks, heroes: nextHeroes }),
      );
    } catch {
      // ignore storage quota
    }

    try {
      const cardOverrides: Record<string, { atk?: number; hp?: number }> = {};
      for (const c of nextCards) {
        cardOverrides[c.id] = { atk: c.atk, hp: c.def };
      }
      const heroOverrides: Record<
        string,
        { max_hp?: number; attack_damage?: number; armor?: number; movement_speed?: number }
      > = {};
      for (const h of nextHeroes) {
        heroOverrides[h.id] = {
          max_hp: h.maxHp,
          attack_damage: h.attackDamage,
          armor: h.armor,
          movement_speed: h.movementSpeed,
        };
      }
      await rustApiClient.adminUpdateBalance({
        card_balance_overrides: cardOverrides,
        hero_balance_overrides: heroOverrides,
      });
    } catch {
      // keep local hot-reload active even if offline
    }
    soundManagerV4.playSfx('rank_up');
    pushToast('success', successMsg);
  };

  const handleAddLiveCard = (e: React.FormEvent) => {
    e.preventDefault();
    const id = newCardId.trim() || `card_live_${Date.now()}`;
    const name = newCardName.trim();
    if (!name) return;
    const row: LiveOpsCardRow = {
      id,
      name_vi: name,
      rarity: newCardRarity,
      atk: Math.max(0, Number(newCardAtk) || 0),
      def: Math.max(0, Number(newCardDef) || 0),
      level: 4,
      isCustom: true,
    };
    const next = [row, ...liveCards];
    setLiveCards(next);
    setNewCardId('');
    setNewCardName('');
    void persistLiveOpsOverrides(next, liveDecks, liveHeroes, `Đã thêm thẻ ${name} vào Live-Ops!`);
    void rustApiClient
      .adminUpsertLiveCard({
        id: row.id,
        name_vi: row.name_vi,
        name_en: row.name_vi,
        symbol_or_formula: row.id,
        kind: 'element',
        rarity: row.rarity,
        electron_cost: row.level,
        atk: row.atk,
        hp: row.def,
        active: true,
      })
      .catch(() => {});
  };

  const handleAddLiveDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeckName.trim()) return;
    const row: LiveOpsDeckRow = {
      id: `deck_live_${Date.now()}`,
      name: newDeckName.trim(),
      archetypeKey: 'CUSTOM_LIVEOPS',
      difficulty: 'Trung bình',
      cardCount: 40,
      signatureEquation: newDeckEq.trim() || '2Na + 2H₂O → 2NaOH + H₂↑',
      isCustom: true,
    };
    const next = [row, ...liveDecks];
    setLiveDecks(next);
    setNewDeckName('');
    setNewDeckEq('');
    void persistLiveOpsOverrides(liveCards, next, liveHeroes, `Đã tạo Bộ Bài Mẫu ${row.name}!`);
    void rustApiClient
      .adminUpsertLiveDeck({
        id: row.id,
        name_vi: row.name,
        archetype: row.archetypeKey,
        description_vi: row.signatureEquation,
        card_ids: [],
        active: true,
      })
      .catch(() => {});
  };

  const handleAddLiveHero = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHeroSymbol.trim() || !newHeroName.trim()) return;
    const row: LiveOpsHeroRow = {
      id: `hero_live_${newHeroSymbol.trim().toLowerCase()}_${Date.now()}`,
      symbol: newHeroSymbol.trim(),
      name_vi: newHeroName.trim(),
      role: 'MAGE',
      maxHp: 780,
      attackDamage: 56,
      armor: 32,
      movementSpeed: 345,
      qCooldown: 7,
      wCooldown: 10,
      eCooldown: 12,
      rCooldown: 45,
      isCustom: true,
    };
    const next = [row, ...liveHeroes];
    setLiveHeroes(next);
    setNewHeroSymbol('');
    setNewHeroName('');
    void persistLiveOpsOverrides(liveCards, liveDecks, next, `Đã thêm Tướng MOBA ${row.name_vi}!`);
    void rustApiClient
      .adminUpsertLiveHero({
        id: row.id,
        symbol: row.symbol,
        name_vi: row.name_vi,
        role: row.role,
        max_hp: row.maxHp,
        max_mana: 320,
        attack_damage: row.attackDamage,
        ability_power: 0,
        armor: row.armor,
        magic_resist: 30,
        move_speed: row.movementSpeed,
        attack_range: 150,
        active: true,
      })
      .catch(() => {});
  };

  const handleAddShopItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    const id = newShopId.trim() || `shop_live_${Date.now()}`;
    const nextItem: ShopCatalogItem = {
      id,
      name_vi: newShopName.trim(),
      name_en: newShopName.trim(),
      category: 'UiTheme',
      rarity: 'Rare',
      currency: newShopCurrency,
      base_price: Math.max(0, Number(newShopPrice) || 0),
      price: Math.max(0, Number(newShopPrice) || 0),
      description_vi: 'Vật phẩm Live-Ops thêm từ Bảng Quản Trị',
      css_or_vfx_key: id,
    };
    setShopItems((prev) => [nextItem, ...prev]);
    setPriceOverrides((prev) => ({ ...prev, [id]: String(nextItem.price) }));
    setNewShopId('');
    setNewShopName('');
    void rustApiClient
      .adminUpsertLiveShopItem({
        id: nextItem.id,
        name_vi: nextItem.name_vi,
        name_en: nextItem.name_en,
        category: String(nextItem.category),
        rarity: String(nextItem.rarity),
        currency: nextItem.currency,
        price: nextItem.price,
        description_vi: nextItem.description_vi,
        css_or_vfx_key: nextItem.css_or_vfx_key,
        active: true,
      })
      .catch(() => {});
    pushToast('success', `Đã thêm vật phẩm Shop ${nextItem.name_vi} (nhấn Lưu & Hot-Reload để áp dụng)!`);
  };

  // === MAIL & GIFTBOX HANDLER ===
  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailTitle.trim() || !mailBody.trim()) {
      pushToast('error', 'Nhập đủ tiêu đề và nội dung thư.');
      return;
    }

    let targetUserIds: string[] | undefined = undefined;
    if (mailAudience === 'single') {
      const recipients = parseIdList(mailUserIds);
      if (recipients.length === 0) {
        pushToast('error', 'Nhập ít nhất 1 User ID người nhận.');
        return;
      }
      targetUserIds = recipients;
    } else if (mailAudience === 'rank_tier') {
      // Resolve users matching rank tier if available, else forward rank_tier metadata to backend
      const matchedIds = users
        .filter((u) => (u.rank_tier || '').toUpperCase().includes(mailRankTier))
        .map((u) => u.id);
      if (matchedIds.length > 0) {
        targetUserIds = matchedIds;
      }
    }

    setSendingMail(true);
    try {
      const payload = {
        is_global: mailAudience === 'all_server',
        target_type: (mailAudience === 'all_server'
          ? 'all'
          : mailAudience === 'rank_tier'
            ? 'rank_tier'
            : 'user') as 'user' | 'rank_tier' | 'all',
        user_ids: targetUserIds,
        rank_tier: mailAudience === 'rank_tier' ? mailRankTier : undefined,
        title:
          mailAudience === 'rank_tier'
            ? `[Hạng ${mailRankTier}] ${mailTitle.trim()}`
            : mailTitle.trim(),
        body: mailBody.trim(),
        expires_in_hours: mailExpiresHours > 0 ? mailExpiresHours : undefined,
        rewards: {
          elc: Math.max(0, Number(mailElc) || 0),
          atm: Math.max(0, Number(mailAtm) || 0),
          atom_dust: Math.max(0, Number(mailDust) || 0),
          cards: parseIdList(mailCards),
          items: parseIdList(mailItems),
        },
      };

      await rustApiClient.adminSendMail(payload);
      soundManagerV4.playSfx('rank_up');
      pushToast(
        'success',
        mailAudience === 'all_server'
          ? 'Đã phát quà Toàn Máy Chủ + đẩy thông báo WS!'
          : mailAudience === 'rank_tier'
            ? `Đã gửi quà nhóm Xếp Hạng ${mailRankTier}!`
            : `Đã gửi thư tới ${targetUserIds?.length ?? 1} người chơi!`,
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

  // === ADVANCED GIFTCODE HANDLERS ===
  const handleCreateGiftcode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCode(true);
    try {
      let expiresInHours: number | undefined = undefined;
      if (codeExpiresAt) {
        const diffMs = new Date(codeExpiresAt).getTime() - Date.now();
        if (diffMs > 0) {
          expiresInHours = Math.max(1, Math.ceil(diffMs / 3600000));
        }
      }

      const finalSingleCode = manualCode.trim().toUpperCase() || generateRandomGiftcode(randomLen);
      const res = await rustApiClient.adminCreateGiftcode(
        codeMode === 'single'
          ? {
              code: finalSingleCode,
              auto_generate: !manualCode.trim(),
              code_length: randomLen,
              title: codeTitle.trim() || 'ELEMENTA Giftcode',
              max_uses: Math.max(1, Number(codeMaxUses) || 1),
              per_user_limit: Math.max(1, Number(codePerUserLimit) || 1),
              expires_in_hours: expiresInHours,
              expires_at: codeExpiresAt ? new Date(codeExpiresAt).toISOString() : undefined,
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
              per_user_limit: Math.max(1, Number(codePerUserLimit) || 1),
              expires_in_hours: expiresInHours,
              expires_at: codeExpiresAt ? new Date(codeExpiresAt).toISOString() : undefined,
              rewards: {
                elc: Math.max(0, Number(codeElc) || 0),
                atm: Math.max(0, Number(codeAtm) || 0),
                atom_dust: Math.max(0, Number(codeDust) || 0),
                cards: parseIdList(codeCards),
                items: parseIdList(codeItems),
              },
            },
      );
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

  const handleInspectRedemptions = async (rec: GiftcodeRecord) => {
    setInspectingCode(rec);
    setLoadingRedemptions(true);
    setRedemptionReport([]);
    try {
      const res = await rustApiClient.adminGetGiftcodeRedemptions(rec.code, 1, 100);
      setRedemptionReport(
        res.redemptions.map((entry) => ({
          user_id: entry.user_id,
          email: entry.user_email,
          display_name: entry.display_name,
          redeemed_at: entry.redeemed_at,
        })),
      );
    } catch {
      // show empty state cleanly
    } finally {
      setLoadingRedemptions(false);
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

  const handleExportAuditCsv = () => {
    const lines = ['timestamp,actor_email,actor_role,action,target_id,details'];
    for (const log of filteredAuditLogs) {
      lines.push(
        `${log.created_at},${log.actor_email},${log.actor_role},${log.action},${log.target_id ?? ''},"${JSON.stringify(log.details).replace(/"/g, '""')}"`,
      );
    }
    downloadCsvFile(`elementa-audit-${Date.now()}.csv`, `${lines.join('\n')}\n`);
    pushToast('success', `Đã xuất ${filteredAuditLogs.length} dòng nhật ký kiểm toán!`);
  };

  const totalRateBps =
    ratesDraft.common_bps +
    ratesDraft.rare_bps +
    ratesDraft.epic_bps +
    ratesDraft.legendary_bps +
    ratesDraft.mythic_bps;

  const handleSaveConfig = async () => {
    if (useRateOverride && totalRateBps !== 10_000) {
      pushToast(
        'error',
        `Tổng tỷ lệ phải bằng 100.00% (hiện tại ${(totalRateBps / 100).toFixed(2)}%)`,
      );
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
        x2_event_label: configX2Label.trim() || 'Tỷ Lệ Tiêu Chuẩn',
        shop_price_overrides: overridesClean,
        booster_rate_override: useRateOverride ? ratesDraft : null,
        maintenance_notice: maintenanceNotice.trim() ? maintenanceNotice.trim() : null,
      });
      setConfig(res.config);
      soundManagerV4.playSfx('rank_up');
      pushToast('success', 'Đã lưu & Hot-Reload giá Shop, Gacha và cấu hình máy chủ!');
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

  const filteredLiveCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    if (!q) return liveCards.slice(0, 30);
    return liveCards
      .filter((c) => c.id.toLowerCase().includes(q) || c.name_vi.toLowerCase().includes(q))
      .slice(0, 30);
  }, [liveCards, cardSearch]);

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
              Từ Chối Truy Cập Bảng Quản Trị
            </h1>
            <p className="text-xs text-slate-400">
              Khu vực này chỉ dành cho tài khoản có quyền ADMIN hoặc SUPER ADMIN.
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
                <span>Đăng Nhập Quản Trị</span>
              </button>
            )
          )}
        </div>
      </section>
    );
  }

  const navItems: Array<{ key: AdminSubTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Giám Sát Realtime', icon: <Activity className="h-4 w-4 shrink-0" /> },
    { key: 'users', label: 'Người Chơi', icon: <Users className="h-4 w-4 shrink-0" /> },
    { key: 'liveops', label: 'Live-Ops & Cân Bằng', icon: <Sliders className="h-4 w-4 shrink-0" /> },
    { key: 'mail', label: 'Hộp Thư & Quà', icon: <Mail className="h-4 w-4 shrink-0" /> },
    { key: 'giftcodes', label: 'Giftcode Nâng Cao', icon: <Ticket className="h-4 w-4 shrink-0" /> },
    { key: 'audit', label: 'Nhật Ký Kiểm Toán', icon: <FileText className="h-4 w-4 shrink-0" /> },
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-[#0F1627]/95 p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                Hệ Thống Quản Trị ELEMENTA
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
              {currentUser.email} • Mọi thao tác đều ghi nhận Nhật ký kiểm toán
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundManagerV4.playSfx('ui_click');
            if (subTab === 'overview') void loadOverview();
            if (subTab === 'users') void loadUsers();
            if (subTab === 'liveops') void loadConfigAndLiveOps();
            if (subTab === 'giftcodes') void loadGiftcodes();
            if (subTab === 'audit') void loadAuditLogs();
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-xs font-bold text-slate-200 hover:border-cyan-400/50 hover:text-white transition"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Làm Mới</span>
        </button>
      </div>

      {/* 6 Sub-Tabs Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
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
                  : 'border-slate-800 bg-[#0F1627]/85 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================
          SUB-TAB 1: REALTIME MONITORING, TELEMETRY & BROADCAST BANNER
      ================================================================ */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {loadingOverview && !overview ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-mono text-cyan-300">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Đang nạp chỉ số thời gian thực...</span>
            </div>
          ) : (
            <>
              {/* Top KPI + Latency Telemetry Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="rounded-2xl border border-emerald-500/30 bg-[#0F1627]/90 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>CCU Trực Tuyến</span>
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-emerald-300">
                    {fmtNum(telemetry.online_ccu || overview?.online_ccu || 0)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    Uptime {fmtUptime(overview?.uptime_secs ?? 0)}
                  </div>
                </div>

                <div className="rounded-2xl border border-cyan-500/30 bg-[#0F1627]/90 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Phòng &amp; Trận Live</span>
                    <Activity className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-cyan-300">
                    {fmtNum(telemetry.active_matches || overview?.active_matches || 0)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    {telemetry.active_rooms || overview?.active_rooms || 0} phòng đang mở
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-500/30 bg-[#0F1627]/90 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Độ Trễ API / WS</span>
                    <Sparkles className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 font-mono text-xl font-black tabular-nums text-sky-300">
                    {telemetry.api_avg_latency_ms}ms / {telemetry.ws_avg_latency_ms}ms
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-emerald-400">
                    Độ ổn định tối ưu
                  </div>
                </div>

                <div className="rounded-2xl border border-indigo-500/30 bg-[#0F1627]/90 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Tổng Người Chơi</span>
                    <Users className="h-4 w-4 text-indigo-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-white">
                    {fmtNum(overview?.economy.total_users ?? 0)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-rose-300">
                    {overview?.economy.banned_users ?? 0} bị khóa · {overview?.storage_backend ?? 'MongoDB'}
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-500/30 bg-[#0F1627]/90 p-4 col-span-2 lg:col-span-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Giao Dịch Kinh Tế</span>
                    <Coins className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-black tabular-nums text-amber-300">
                    {fmtNum(overview?.economy.total_transactions ?? 0)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    {overview?.economy.total_giftcodes ?? 0} mã · {overview?.economy.total_global_mails ?? 0} thư
                  </div>
                </div>
              </div>

              {/* Server-Wide Realtime Broadcast Banner Composer */}
              <form
                onSubmit={handleSendBroadcast}
                className="rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-[#0F1B2E] via-[#111829] to-[#0B0F19] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-5 w-5 text-amber-400" />
                    <h2 className="text-sm sm:text-base font-extrabold text-white">
                      Phát Thông Báo Toàn Máy Chủ (Realtime Broadcast Banner)
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-cyan-300">
                    Đẩy tức thì qua WebSocket tới mọi người chơi đang online
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <select
                    value={broadcastSeverity}
                    onChange={(e) =>
                      setBroadcastSeverity(
                        e.target.value as 'event' | 'info' | 'warning' | 'maintenance',
                      )
                    }
                    aria-label="Mức độ thông báo"
                    className="sm:col-span-3 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
                  >
                    <option value="event">Sự Kiện Nổi Bật</option>
                    <option value="info">Thông Báo Chung</option>
                    <option value="warning">Cảnh Báo Hệ Thống</option>
                    <option value="maintenance">Thông Báo Bảo Trì</option>
                  </select>

                  <input
                    type="text"
                    required
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="VD: Sự kiện X2 ELC & Gói Bài Nguyên Tố đã khai mở đến 22:00 hôm nay!"
                    className="sm:col-span-6 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={sendingBroadcast || !broadcastMessage.trim()}
                    className="sm:col-span-3 min-h-[44px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-4 text-xs sm:text-sm font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-45 flex items-center justify-center gap-2 transition"
                  >
                    {sendingBroadcast ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Phát Broadcast</span>
                  </button>
                </div>
              </form>

              {/* Circulation + Quick x2 Event Toggle */}
              {overview && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                    <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      <span>Lưu Thông Tiền Tệ Toàn Máy Chủ</span>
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

                  <div
                    className={`rounded-2xl border p-4 space-y-3 ${
                      overview.x2_reward_event
                        ? 'border-amber-400/55 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0F1627]/90'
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
                          Sự Kiện x2 Thưởng Toàn Server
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
              )}
            </>
          )}
        </div>
      )}

      {/* ================================================================
          SUB-TAB 2: PLAYER MANAGEMENT (SEARCH, INSPECT, WARN, BAN, GRANT)
      ================================================================ */}
      {subTab === 'users' && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col md:flex-row gap-2.5 rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-3.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUsersPage(1);
                }}
                placeholder="Tìm theo email, tên hiển thị, ID..."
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
              <option value="">Tất cả vai trò</option>
              <option value="user">USER</option>
              <option value="moderator">MOD</option>
              <option value="admin">ADMIN</option>
              <option value="super_admin">SUPER ADMIN</option>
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
              <option value="all">Mọi trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="banned">Đang bị khóa</option>
            </select>

            <button
              type="button"
              onClick={() => setShowCreateUser((v) => !v)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-extrabold text-slate-950 hover:brightness-110 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo Tài Khoản</span>
            </button>
          </div>

          {showCreateUser && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-2xl border border-cyan-500/35 bg-[#0F1627]/95 p-4 space-y-3 animate-fadeIn"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-cyan-200">Tạo Tài Khoản Mới</h3>
                <button type="button" onClick={() => setShowCreateUser(false)} className="text-slate-400 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <input type="text" required value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} placeholder="Tên hiển thị *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mật khẩu (>=6 ký tự) *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)} className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white">
                  <option value="user">USER</option>
                  <option value="moderator">MOD</option>
                  {isSuperAdmin && <option value="admin">ADMIN</option>}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-mono text-amber-300">ELC <input type="number" value={newElc} onChange={(e) => setNewElc(Number(e.target.value))} className="ml-1 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-white" /></label>
                <label className="text-xs font-mono text-cyan-300">ATM <input type="number" value={newAtm} onChange={(e) => setNewAtm(Number(e.target.value))} className="ml-1 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-white" /></label>
                <label className="text-xs font-mono text-violet-300">Bụi <input type="number" value={newDust} onChange={(e) => setNewDust(Number(e.target.value))} className="ml-1 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-white" /></label>
                <button type="submit" disabled={mutatingUser} className="ml-auto min-h-[40px] rounded-xl bg-emerald-400 px-5 text-xs font-extrabold text-slate-950">
                  Xác Nhận Tạo
                </button>
              </div>
            </form>
          )}

          {/* Split User List & User Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* List */}
            <div className={`${selectedUser ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-2.5`}>
              {loadingUsers ? (
                <div className="py-10 text-center text-xs font-mono text-cyan-300">Đang tải danh sách...</div>
              ) : users.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/70 p-8 text-center text-xs text-slate-400">
                  Không tìm thấy người chơi phù hợp.
                </div>
              ) : (
                users.map((u) => {
                  const isSel = selectedUser?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      onClick={() => void openInspector(u)}
                      className={`rounded-2xl border p-3.5 cursor-pointer transition flex flex-wrap items-center justify-between gap-3 ${
                        isSel
                          ? 'border-cyan-400 bg-cyan-950/25'
                          : 'border-slate-800 bg-[#0F1627]/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-white truncate">{u.display_name}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${ROLE_LABELS[u.role].cls}`}>
                            {ROLE_LABELS[u.role].label}
                          </span>
                          {u.banned && (
                            <span className="rounded-full bg-rose-500/20 border border-rose-400/50 px-2 py-0.5 text-[10px] font-black text-rose-300">
                              ĐÃ KHÓA
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-400 truncate">{u.email}</div>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                        <span className="text-amber-300 font-bold">{fmtNum(u.elc)} ELC</span>
                        <span className="text-cyan-300 font-bold">{fmtNum(u.atm)} ATM</span>
                        <span className="text-slate-400">{u.wins}W/{u.losses}L</span>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Pagination */}
              <div className="flex items-center justify-between pt-2 text-xs font-mono text-slate-400">
                <span>Tổng {fmtNum(usersTotal)} tài khoản • Trang {usersPage}/{usersTotalPages}</span>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={usersPage <= 1} onClick={() => setUsersPage((p) => Math.max(1, p - 1))} className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-950 flex items-center justify-center text-white disabled:opacity-40">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button type="button" disabled={usersPage >= usersTotalPages} onClick={() => setUsersPage((p) => Math.min(usersTotalPages, p + 1))} className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-950 flex items-center justify-center text-white disabled:opacity-40">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Selected User Inspector */}
            {selectedUser && (
              <div className="lg:col-span-6 rounded-2xl border border-cyan-500/35 bg-[#0F1627]/95 p-4 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">{selectedUser.display_name}</h3>
                    <p className="text-xs font-mono text-slate-400 truncate">{selectedUser.email} • ID: {selectedUser.id}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedUser(null)} className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Inspector Sub-Tabs: Quản Lý | Kho Thẻ & Vật Phẩm | Lịch Sử Đấu */}
                <div className="flex items-center gap-1.5 rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-bold">
                  {(
                    [
                      { id: 'manage', label: 'Điều Chỉnh & Xử Phạt' },
                      { id: 'collection', label: `Kho Thẻ (${Object.keys(selectedUser.owned_cards || {}).length})` },
                      { id: 'history', label: `Lịch Sử Đấu (${selectedUser.wins + selectedUser.losses})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className={`flex-1 min-h-[36px] rounded-lg px-2 transition ${
                        inspectorTab === t.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {inspectorTab === 'manage' && (
                  <div className="space-y-4">
                    {/* Profile & Role */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Tên hiển thị" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                      <select value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)} disabled={!isSuperAdmin} className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white disabled:opacity-50">
                        <option value="user">USER</option>
                        <option value="moderator">MOD</option>
                        <option value="admin">ADMIN</option>
                        <option value="super_admin">SUPER ADMIN</option>
                      </select>
                      <input type="password" value={resetPw} onChange={(e) => setResetPw(e.target.value)} placeholder="Đặt lại mật khẩu mới (tuỳ chọn)" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                      <button type="button" disabled={mutatingUser} onClick={() => void handleSaveUserProfile()} className="min-h-[40px] rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">
                        Lưu Hồ Sơ
                      </button>
                    </div>

                    {/* Issue Warning + Lock/Unlock + Mute */}
                    <div className="space-y-2.5 border-t border-slate-800 pt-3">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                        Cảnh Cáo, Khóa Tài Khoản &amp; Cấm Chat
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={warnReason}
                          onChange={(e) => setWarnReason(e.target.value)}
                          placeholder="Nội dung cảnh cáo chính thức..."
                          className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={mutatingUser}
                          onClick={() => void handleIssueWarning()}
                          className="min-h-[38px] px-3 rounded-lg border border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 text-xs font-extrabold inline-flex items-center gap-1"
                        >
                          <Bell className="h-3.5 w-3.5" />
                          <span>Cảnh Cáo</span>
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={banReason}
                          onChange={(e) => setBanReason(e.target.value)}
                          placeholder="Lý do khóa tài khoản..."
                          className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={mutatingUser}
                          onClick={() => void handleToggleBan()}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold ${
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
                    <form onSubmit={handleAdjustCurrency} className="space-y-2.5 border-t border-slate-800 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          Điều Chỉnh ELC / ATM / Bụi
                        </span>
                        <div className="flex gap-1 rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px] font-bold">
                          {(['add', 'subtract', 'set'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setCurMode(m)}
                              className={`rounded-md px-2 py-1 ${curMode === m ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}
                            >
                              {m === 'add' ? '+ Cộng' : m === 'subtract' ? '- Trừ' : '= Đặt'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1 text-[10px] font-mono text-amber-300">
                          <span>ELC ({fmtNum(selectedUser.elc)})</span>
                          <input type="number" min={0} value={curElc} onChange={(e) => setCurElc(Number(e.target.value))} className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white" />
                        </label>
                        <label className="space-y-1 text-[10px] font-mono text-cyan-300">
                          <span>ATM ({fmtNum(selectedUser.atm)})</span>
                          <input type="number" min={0} value={curAtm} onChange={(e) => setCurAtm(Number(e.target.value))} className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white" />
                        </label>
                        <label className="space-y-1 text-[10px] font-mono text-violet-300">
                          <span>Bụi ({fmtNum(selectedUser.atom_dust)})</span>
                          <input type="number" min={0} value={curDust} onChange={(e) => setCurDust(Number(e.target.value))} className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white" />
                        </label>
                      </div>

                      <div className="flex gap-2">
                        <input type="text" value={curNote} onChange={(e) => setCurNote(e.target.value)} placeholder="Ghi chú kiểm toán..." className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                        <button type="submit" disabled={mutatingUser} className="min-h-[38px] rounded-lg bg-amber-400 px-3.5 text-xs font-extrabold text-slate-950">
                          Áp Dụng
                        </button>
                      </div>
                    </form>

                    {/* Grant / Revoke Items, Skins, Cards */}
                    <form onSubmit={handleGrantRevoke} className="space-y-2.5 border-t border-slate-800 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                          Cấp / Thu Hồi Thẻ, Skin &amp; Vật Phẩm
                        </span>
                        <div className="flex gap-1 rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px] font-bold">
                          <button type="button" onClick={() => setGrantAction('grant')} className={`rounded-md px-2.5 py-1 ${grantAction === 'grant' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400'}`}>Cấp</button>
                          <button type="button" onClick={() => setGrantAction('revoke')} className={`rounded-md px-2.5 py-1 ${grantAction === 'revoke' ? 'bg-rose-400 text-slate-950' : 'text-slate-400'}`}>Thu Hồi</button>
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
                          className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-bold text-white"
                        >
                          <option value="item">Shop Item</option>
                          <option value="theme">Theme Giao Diện</option>
                          <option value="avatar_frame">Khung Avatar</option>
                          <option value="skin">Skin Tướng / Thẻ</option>
                          <option value="hero">Tướng MOBA</option>
                          <option value="card">Thẻ Bài (Card ID)</option>
                          <option value="element">Nguyên Tố (Z: 1-118)</option>
                        </select>
                        <input type="number" min={1} max={99} value={grantQty} onChange={(e) => setGrantQty(Number(e.target.value))} className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white" />
                      </div>

                      <div className="flex gap-2">
                        <input type="text" required value={grantTargetId} onChange={(e) => setGrantTargetId(e.target.value)} placeholder="ID thẻ / skin / vật phẩm..." className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                        <button type="submit" disabled={mutatingUser} className={`min-h-[38px] rounded-lg px-3.5 text-xs font-extrabold text-slate-950 ${grantAction === 'grant' ? 'bg-emerald-400' : 'bg-rose-400'}`}>
                          Thực Thi
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {inspectorTab === 'collection' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Nguyên Tố</div>
                        <div className="text-sm font-black text-cyan-300">
                          {(selectedUser.unlocked_elements || []).length}/118
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Loại Thẻ</div>
                        <div className="text-sm font-black text-amber-300">
                          {Object.keys(selectedUser.owned_cards || {}).length}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Vật Phẩm Shop</div>
                        <div className="text-sm font-black text-emerald-300">
                          {(selectedUser.owned_items || []).length}
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={collectionFilter}
                      onChange={(e) => setCollectionFilter(e.target.value)}
                      placeholder="Lọc mã thẻ trong kho người chơi..."
                      className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />

                    <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                      {Object.entries(selectedUser.owned_cards || {})
                        .filter(([cardId]) =>
                          !collectionFilter.trim() ||
                          cardId.toLowerCase().includes(collectionFilter.trim().toLowerCase()),
                        )
                        .map(([cardId, qty]) => (
                          <div key={cardId} className="flex items-center justify-between rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-xs font-mono">
                            <span className="text-slate-200 truncate">{cardId}</span>
                            <span className="text-cyan-300 font-bold">x{qty}</span>
                          </div>
                        ))}
                      {Object.keys(selectedUser.owned_cards || {}).length === 0 && (
                        <div className="py-6 text-center text-xs text-slate-400">Chưa sở hữu thẻ nào.</div>
                      )}
                    </div>
                  </div>
                )}

                {inspectorTab === 'history' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Xếp Hạng</div>
                        <div className="text-sm font-black text-amber-300">{selectedUser.rank_tier}</div>
                        <div className="text-[10px] text-slate-400">{selectedUser.rank_mmr} MMR</div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Thắng / Thua</div>
                        <div className="text-sm font-black text-white">
                          <span className="text-emerald-400">{selectedUser.wins}W</span> - <span className="text-rose-400">{selectedUser.losses}L</span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Chuỗi Thắng</div>
                        <div className="text-sm font-black text-cyan-300">{selectedUser.win_streak}</div>
                      </div>
                    </div>

                    {selectedUserHistory.length > 0 ? (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {selectedUserHistory.map((m) => (
                          <div key={m.id} className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex items-center justify-between text-xs font-mono">
                            <div>
                              <span className={`font-bold ${m.outcome === 'VICTORY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {m.outcome}
                              </span>
                              <span className="text-slate-300 ml-2">{m.mode} vs {m.opponent}</span>
                              <div className="text-[10px] text-slate-500">{m.duration_or_turns} • {fmtDateTime(m.played_at)}</div>
                            </div>
                            <span className={m.mmr_delta >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                              {m.mmr_delta >= 0 ? `+${m.mmr_delta}` : m.mmr_delta} MMR
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                        <History className="h-5 w-5 text-slate-500" />
                        <span>Tổng cộng {selectedUser.wins + selectedUser.losses} trận đã ghi nhận trong mùa giải.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 3: LIVE-OPS CONTENT & GAME BALANCE (NO REDEPLOY)
      ================================================================ */}
      {subTab === 'liveops' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-2">
            {(
              [
                { id: 'cards', label: 'Thẻ Bài (CRUD & ATK/DEF)', icon: <Layers className="h-4 w-4" /> },
                { id: 'decks', label: 'Bộ Bài Mẫu', icon: <Package className="h-4 w-4" /> },
                { id: 'heroes', label: 'Tướng MOBA (HP/AD/CD)', icon: <Swords className="h-4 w-4" /> },
                { id: 'shop_rates', label: 'Cửa Hàng & Tỷ Lệ Gacha', icon: <Sliders className="h-4 w-4" /> },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setLiveOpsSection(s.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition ${
                  liveOpsSection === s.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {s.icon}
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          {/* LIVE-OPS 1: CRUD CARDS & STAT TUNING */}
          {liveOpsSection === 'cards' && (
            <div className="space-y-4">
              <form onSubmit={handleAddLiveCard} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-cyan-200">Thêm Thẻ Bài Live-Ops Mới</h3>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <input type="text" value={newCardId} onChange={(e) => setNewCardId(e.target.value)} placeholder="Card ID (tuỳ chọn)" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                  <input type="text" required value={newCardName} onChange={(e) => setNewCardName(e.target.value)} placeholder="Tên thẻ bài *" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                  <input type="number" value={newCardAtk} onChange={(e) => setNewCardAtk(Number(e.target.value))} placeholder="ATK" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                  <input type="number" value={newCardDef} onChange={(e) => setNewCardDef(Number(e.target.value))} placeholder="DEF" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                  <button type="submit" className="min-h-[40px] rounded-xl bg-emerald-400 text-slate-950 text-xs font-extrabold">
                    + Thêm Thẻ
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder="Tìm thẻ để tinh chỉnh ATK / DEF trực tiếp..."
                    className="min-h-[40px] w-full sm:w-80 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void persistLiveOpsOverrides(liveCards, liveDecks, liveHeroes, 'Đã đồng bộ cân bằng Thẻ Bài tức thì!')}
                    className="min-h-[40px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Save className="h-4 w-4" />
                    <span>Lưu Cân Bằng Thẻ</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                  {filteredLiveCards.map((c) => (
                    <div key={c.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-xs">
                      <div className="sm:col-span-5 min-w-0">
                        <div className="font-bold text-white truncate">{c.name_vi}</div>
                        <div className="font-mono text-[10px] text-slate-400 truncate">{c.id} • {c.rarity}</div>
                      </div>
                      <label className="sm:col-span-3 flex items-center gap-1.5 font-mono text-amber-300">
                        <span>ATK</span>
                        <input
                          type="number"
                          value={c.atk}
                          onChange={(e) =>
                            setLiveCards((prev) =>
                              prev.map((row) => row.id === c.id ? { ...row, atk: Number(e.target.value) || 0 } : row),
                            )
                          }
                          className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="sm:col-span-3 flex items-center gap-1.5 font-mono text-cyan-300">
                        <span>DEF</span>
                        <input
                          type="number"
                          value={c.def}
                          onChange={(e) =>
                            setLiveCards((prev) =>
                              prev.map((row) => row.id === c.id ? { ...row, def: Number(e.target.value) || 0 } : row),
                            )
                          }
                          className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                        />
                      </label>
                      <div className="sm:col-span-1 flex justify-end">
                        {c.isCustom && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = liveCards.filter((row) => row.id !== c.id);
                              setLiveCards(next);
                              void rustApiClient.adminDeleteLiveCard(c.id).catch(() => {});
                              void persistLiveOpsOverrides(next, liveDecks, liveHeroes, `Đã xóa thẻ ${c.name_vi}`);
                            }}
                            aria-label="Xóa thẻ"
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* LIVE-OPS 2: CRUD ARCHETYPE DECKS */}
          {liveOpsSection === 'decks' && (
            <div className="space-y-4">
              <form onSubmit={handleAddLiveDeck} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input type="text" required value={newDeckName} onChange={(e) => setNewDeckName(e.target.value)} placeholder="Tên Bộ Bài Mẫu mới *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <input type="text" value={newDeckEq} onChange={(e) => setNewDeckEq(e.target.value)} placeholder="Phương trình đại diện (VD: Fe + CuSO₄ → FeSO₄ + Cu)" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <button type="submit" className="min-h-[42px] rounded-xl bg-emerald-400 text-slate-950 text-xs font-extrabold">+ Tạo Bộ Bài Mẫu</button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {liveDecks.map((d) => (
                  <div key={d.id} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-extrabold text-white">{d.name}</div>
                      <div className="text-xs font-mono text-cyan-300">{d.signatureEquation}</div>
                      <div className="text-[11px] text-slate-400">{d.cardCount} lá • Độ khó: {d.difficulty}</div>
                    </div>
                    {d.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = liveDecks.filter((x) => x.id !== d.id);
                          setLiveDecks(next);
                          void rustApiClient.adminDeleteLiveDeck(d.id).catch(() => {});
                          void persistLiveOpsOverrides(liveCards, next, liveHeroes, `Đã xóa bộ bài ${d.name}`);
                        }}
                        className="p-2 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LIVE-OPS 3: CRUD MOBA HEROES & COOLDOWN BALANCE */}
          {liveOpsSection === 'heroes' && (
            <div className="space-y-4">
              <form onSubmit={handleAddLiveHero} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input type="text" required value={newHeroSymbol} onChange={(e) => setNewHeroSymbol(e.target.value)} placeholder="Ký hiệu nguyên tố (VD: Cu, Zn) *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                <input type="text" required value={newHeroName} onChange={(e) => setNewHeroName(e.target.value)} placeholder="Tên Tướng MOBA *" className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <button type="submit" className="min-h-[42px] rounded-xl bg-emerald-400 text-slate-950 text-xs font-extrabold">+ Thêm Tướng MOBA</button>
              </form>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void persistLiveOpsOverrides(liveCards, liveDecks, liveHeroes, 'Đã Hot-Reload chỉ số HP/AD/Cooldown Tướng MOBA!')}
                  className="min-h-[42px] px-5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2"
                >
                  <Save className="h-4 w-4" />
                  <span>Lưu Cân Bằng Tướng MOBA</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {liveHeroes.map((h) => (
                  <div key={h.id} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 font-mono text-xs font-black text-cyan-300">
                          {h.symbol}
                        </span>
                        <span className="text-sm font-extrabold text-white">{h.name_vi}</span>
                        <span className="text-[11px] font-mono text-slate-400">({h.role})</span>
                      </div>
                      {h.isCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = liveHeroes.filter((x) => x.id !== h.id);
                            setLiveHeroes(next);
                            void rustApiClient.adminDeleteLiveHero(h.id).catch(() => {});
                            void persistLiveOpsOverrides(liveCards, liveDecks, next, `Đã xóa tướng ${h.name_vi}`);
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 font-mono text-[11px]">
                      {(
                        [
                          ['maxHp', 'HP', 'text-emerald-300'],
                          ['attackDamage', 'AD', 'text-rose-300'],
                          ['armor', 'Giáp', 'text-amber-300'],
                          ['movementSpeed', 'Tốc Chạy', 'text-cyan-300'],
                          ['qCooldown', 'CD Q (s)', 'text-slate-300'],
                          ['wCooldown', 'CD W (s)', 'text-slate-300'],
                          ['rCooldown', 'CD R (s)', 'text-fuchsia-300'],
                        ] as const
                      ).map(([field, label, cls]) => (
                        <label key={field} className={`space-y-1 ${cls}`}>
                          <span>{label}</span>
                          <input
                            type="number"
                            value={h[field]}
                            onChange={(e) =>
                              setLiveHeroes((prev) =>
                                prev.map((row) =>
                                  row.id === h.id ? { ...row, [field]: Number(e.target.value) || 0 } : row,
                                ),
                              )
                            }
                            className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-white"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LIVE-OPS 4: SHOP ITEMS CRUD + GACHA DROP RATES */}
          {liveOpsSection === 'shop_rates' && (
            <div className="space-y-4">
              {/* x2 Event & Maintenance */}
              <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Settings className="h-4 w-4 text-amber-400" />
                    <h2 className="text-sm font-extrabold text-white">Cấu Hình Sự Kiện &amp; Thông Báo</h2>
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
                      configX2 ? 'border-amber-400/60 bg-amber-400 text-slate-950' : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    <Flame className="h-4 w-4" />
                    <span>{configX2 ? 'x2 Thưởng: ĐANG BẬT' : 'x2 Thưởng: TẮT'}</span>
                  </button>
                  <input type="text" value={configX2Label} onChange={(e) => setConfigX2Label(e.target.value)} placeholder="Nhãn sự kiện x2" className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                  <input type="text" value={maintenanceNotice} onChange={(e) => setMaintenanceNotice(e.target.value)} placeholder="Thông báo bảo trì (để trống nếu không)" className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                </div>
              </div>

              {/* Live Gacha Drop Rates */}
              <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Package className="h-4 w-4 text-cyan-400" />
                    <span>Tỷ Lệ Rơi Gacha Trực Tiếp (bps · Tổng 10.000 = 100%)</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-black tabular-nums ${totalRateBps === 10_000 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                      {(totalRateBps / 100).toFixed(2)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setUseRateOverride((v) => !v)}
                      className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold ${useRateOverride ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 bg-slate-950 text-slate-400'}`}
                    >
                      {useRateOverride ? 'Đang Ghi Đè Live' : 'Dùng Mặc Định'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {(
                    [
                      ['common_bps', 'Thường (Common)', 'text-slate-300'],
                      ['rare_bps', 'Hiếm (Rare)', 'text-sky-300'],
                      ['epic_bps', 'Sử Thi (Epic)', 'text-fuchsia-300'],
                      ['legendary_bps', 'Huyền Thoại', 'text-amber-300'],
                      ['mythic_bps', 'Thần Thoại', 'text-rose-300'],
                    ] as const
                  ).map(([field, label, cls]) => (
                    <label key={field} className={`space-y-1 text-xs font-mono ${cls}`}>
                      <span>{label} ({(ratesDraft[field] / 100).toFixed(2)}%)</span>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        disabled={!useRateOverride}
                        value={ratesDraft[field]}
                        onChange={(e) =>
                          setRatesDraft((prev) => ({ ...prev, [field]: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white disabled:opacity-45"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Add Shop Item + Live Price Overrides */}
              <form onSubmit={handleAddShopItem} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <input type="text" value={newShopId} onChange={(e) => setNewShopId(e.target.value)} placeholder="Shop Item ID" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                <input type="text" required value={newShopName} onChange={(e) => setNewShopName(e.target.value)} placeholder="Tên vật phẩm Shop *" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
                <input type="number" min={0} value={newShopPrice} onChange={(e) => setNewShopPrice(Number(e.target.value))} placeholder="Giá" className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                <select value={newShopCurrency} onChange={(e) => setNewShopCurrency(e.target.value as 'Atoms' | 'QuantumCrystals')} className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white">
                  <option value="Atoms">ELC</option>
                  <option value="QuantumCrystals">ATM</option>
                </select>
                <button type="submit" className="min-h-[40px] rounded-xl bg-emerald-400 text-slate-950 text-xs font-extrabold">+ Thêm Vật Phẩm</button>
              </form>

              <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
                <h2 className="text-sm font-extrabold text-white">Ghi Đè Giá Vật Phẩm Shop ({shopItems.length})</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {shopItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{item.name_vi}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          Gốc: {fmtNum(item.base_price ?? item.price)} {item.currency === 'QuantumCrystals' ? 'ATM' : 'ELC'}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={priceOverrides[item.id] ?? ''}
                        onChange={(e) => setPriceOverrides((prev) => ({ ...prev, [item.id]: e.target.value }))}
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
                  {savingConfig ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Lưu &amp; Hot-Reload Không Cần Redeploy</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          SUB-TAB 4: MAIL & GIFTBOX (1 PLAYER / RANK TIER / ALL SERVER)
      ================================================================ */}
      {subTab === 'mail' && (
        <form
          onSubmit={handleSendMail}
          className="max-w-3xl rounded-2xl border border-slate-800 bg-[#0F1627]/95 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-cyan-400" />
              <h2 className="text-base font-extrabold text-white">Hộp Thư &amp; Phát Quà Hệ Thống</h2>
            </div>

            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-extrabold">
              {(
                [
                  { id: 'single', label: '1 Người Chơi' },
                  { id: 'rank_tier', label: 'Theo Nhóm Hạng' },
                  { id: 'all_server', label: 'Toàn Server' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMailAudience(m.id)}
                  className={`min-h-[36px] rounded-lg px-3 transition ${
                    mailAudience === m.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {mailAudience === 'single' && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                User ID người nhận (nhiều ID cách nhau bằng dấu phẩy)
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

          {mailAudience === 'rank_tier' && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-300">
                Chọn Nhóm Bậc Xếp Hạng Nhận Quà
              </label>
              <select
                value={mailRankTier}
                onChange={(e) => setMailRankTier(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-amber-400/40 bg-slate-950 px-3 text-sm font-bold text-white"
              >
                {RANK_TIER_GROUPS.map((rt) => (
                  <option key={rt.id} value={rt.id}>{rt.label}</option>
                ))}
              </select>
            </div>
          )}

          {mailAudience === 'all_server' && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/25 px-3.5 py-2.5 text-xs text-cyan-200 flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>Thư đính kèm sẽ được gửi tới toàn bộ tài khoản trên máy chủ kèm thông báo WebSocket tức thì.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold text-slate-300">Tiêu Đề *</label>
              <input type="text" required value={mailTitle} onChange={(e) => setMailTitle(e.target.value)} placeholder="Quà Tri Ân & Cân Bằng Mùa Giải" className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Hết Hạn (Giờ)</label>
              <input type="number" min={0} value={mailExpiresHours} onChange={(e) => setMailExpiresHours(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-300">Nội Dung *</label>
            <textarea rows={3} required value={mailBody} onChange={(e) => setMailBody(e.target.value)} placeholder="Cảm ơn bạn đã đồng hành cùng ELEMENTA!" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-cyan-400 focus:outline-none" />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">Đính Kèm Phần Thưởng</div>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-amber-300"><span>+ELC</span><input type="number" min={0} value={mailElc} onChange={(e) => setMailElc(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-cyan-300"><span>+ATM</span><input type="number" min={0} value={mailAtm} onChange={(e) => setMailAtm(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-violet-300"><span>+Bụi</span><input type="number" min={0} value={mailDust} onChange={(e) => setMailDust(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white" /></label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-sky-300"><span>Card IDs (phẩy cách)</span><input type="text" value={mailCards} onChange={(e) => setMailCards(e.target.value)} placeholder="card_elem_79_au, card_comp_h2o" className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-emerald-300"><span>Shop / Skin IDs (phẩy cách)</span><input type="text" value={mailItems} onChange={(e) => setMailItems(e.target.value)} placeholder="frame_dragon_spine, theme_quantum" className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white" /></label>
            </div>
          </div>

          <button type="submit" disabled={sendingMail} className="flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 text-sm font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 transition">
            {sendingMail ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>
              {mailAudience === 'all_server' ? 'Phát Quà Toàn Server' : mailAudience === 'rank_tier' ? `Gửi Quà Hạng ${mailRankTier}` : 'Gửi Thư Cá Nhân'}
            </span>
          </button>
        </form>
      )}

      {/* ================================================================
          SUB-TAB 5: ADVANCED GIFTCODE SUITE + REDEMPTION REPORT
      ================================================================ */}
      {subTab === 'giftcodes' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateGiftcode} className="rounded-2xl border border-slate-800 bg-[#0F1627]/95 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-amber-400" />
                <h2 className="text-base font-extrabold text-white">Giftcode Nâng Cao (Sinh 8–12 Ký Tự &amp; Báo Cáo)</h2>
              </div>
              <div className="flex gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-extrabold">
                <button type="button" onClick={() => setCodeMode('single')} className={`min-h-[36px] rounded-lg px-3 ${codeMode === 'single' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}>Mã Đơn / Ngẫu Nhiên</button>
                <button type="button" onClick={() => setCodeMode('batch')} className={`min-h-[36px] rounded-lg px-3 ${codeMode === 'batch' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}>Sinh Hàng Loạt (10–500)</button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {codeMode === 'single' ? (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">Mã Code (8–12 ký tự)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                      placeholder="ELEMENTA26"
                      className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs font-bold uppercase text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setManualCode(generateRandomGiftcode(randomLen))}
                      title={`Sinh ngẫu nhiên ${randomLen} ký tự`}
                      className="min-h-[42px] px-2.5 rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 flex items-center gap-1 text-xs font-bold shrink-0"
                    >
                      <Dices className="h-4 w-4" />
                      <span>{randomLen}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1 pt-0.5 text-[10px] font-mono text-slate-400">
                    <span>Độ dài:</span>
                    {([8, 10, 12] as const).map((l) => (
                      <button key={l} type="button" onClick={() => { setRandomLen(l); setManualCode(generateRandomGiftcode(l)); }} className={`px-1.5 py-0.5 rounded ${randomLen === l ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    <span>Tiền Tố</span>
                    <input type="text" value={batchPrefix} onChange={(e) => setBatchPrefix(e.target.value.toUpperCase())} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs font-bold uppercase text-white" />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    <span>Số Lượng (10–500)</span>
                    <input type="number" min={10} max={500} value={batchCount} onChange={(e) => setBatchCount(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-xs text-white" />
                  </label>
                </>
              )}

              <label className="space-y-1 text-xs font-bold text-slate-300">
                <span>Tiêu Đề Quà</span>
                <input type="text" value={codeTitle} onChange={(e) => setCodeTitle(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-xs font-bold text-slate-300">
                  <span>Tổng Lượt</span>
                  <input type="number" min={1} value={codeMaxUses} onChange={(e) => setCodeMaxUses(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-white" />
                </label>
                <label className="space-y-1 text-xs font-bold text-slate-300">
                  <span>Mỗi Người</span>
                  <input type="number" min={1} max={20} value={codePerUserLimit} onChange={(e) => setCodePerUserLimit(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-white" />
                </label>
              </div>

              <label className="space-y-1 text-xs font-bold text-slate-300">
                <span>Ngày &amp; Giờ Hết Hạn</span>
                <input
                  type="datetime-local"
                  value={codeExpiresAt}
                  onChange={(e) => setCodeExpiresAt(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <label className="space-y-1 text-[11px] font-mono text-amber-300"><span>+ELC</span><input type="number" min={0} value={codeElc} onChange={(e) => setCodeElc(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-cyan-300"><span>+ATM</span><input type="number" min={0} value={codeAtm} onChange={(e) => setCodeAtm(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-violet-300"><span>+Bụi</span><input type="number" min={0} value={codeDust} onChange={(e) => setCodeDust(Number(e.target.value))} className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-sky-300"><span>Card IDs</span><input type="text" value={codeCards} onChange={(e) => setCodeCards(e.target.value)} placeholder="card_elem_79_au" className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" /></label>
              <label className="space-y-1 text-[11px] font-mono text-emerald-300"><span>Item IDs</span><input type="text" value={codeItems} onChange={(e) => setCodeItems(e.target.value)} placeholder="frame_dragon_spine" className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" /></label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={creatingCode} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50">
                {creatingCode ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span>{codeMode === 'single' ? 'Tạo Giftcode' : `Sinh ${batchCount} Mã`}</span>
              </button>

              {lastBatchCsv && (
                <>
                  <button type="button" onClick={() => downloadCsvFile(`elementa-batch-${lastBatchCsv.count}-${Date.now()}.csv`, lastBatchCsv.csv)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 text-xs font-extrabold text-emerald-200">
                    <Download className="h-4 w-4" />
                    <span>Xuất CSV ({lastBatchCsv.count} mã)</span>
                  </button>
                  <button type="button" onClick={() => { void navigator.clipboard?.writeText(lastBatchCsv.csv); pushToast('info', 'Đã sao chép CSV.'); }} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-xs font-bold text-slate-200">
                    <Copy className="h-4 w-4" />
                    <span>Copy CSV</span>
                  </button>
                </>
              )}
            </div>
          </form>

          {/* Giftcode List + Redemption Report Drawer */}
          <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">Danh Sách Giftcode ({fmtNum(giftcodesTotal)})</h3>
              {giftcodes.length > 0 && (
                <button type="button" onClick={handleExportAllGiftcodesCsv} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-cyan-300">
                  <Download className="h-3.5 w-3.5" />
                  <span>Xuất CSV Toàn Bộ</span>
                </button>
              )}
            </div>

            {loadingCodes ? (
              <div className="py-8 text-center text-xs font-mono text-cyan-300">Đang tải...</div>
            ) : giftcodes.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">Chưa có Giftcode nào.</div>
            ) : (
              <div className="space-y-2">
                {giftcodes.map((g) => (
                  <div key={g.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-black text-amber-300">{g.code}</span>
                        <span className="text-xs font-bold text-white truncate">{g.title}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
                        <span>Đã dùng: {g.used_count}/{g.max_uses}</span>
                        {g.rewards.elc > 0 && <span className="text-amber-300">+{g.rewards.elc} ELC</span>}
                        {g.rewards.atm > 0 && <span className="text-cyan-300">+{g.rewards.atm} ATM</span>}
                        {g.expires_at && <span>Hạn: {fmtDateTime(g.expires_at)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleInspectRedemptions(g)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Báo Cáo ({g.used_count})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleGiftcode(g)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                          g.active
                            ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {g.active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                        <span>{g.active ? 'Đang Bật' : 'Đã Tắt'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Redemption Report Table */}
          {inspectingCode && (
            <div className="rounded-2xl border border-cyan-400/40 bg-[#0F1627]/95 p-4 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <h4 className="text-sm font-extrabold text-cyan-200">
                    Báo Cáo Đổi Mã: <span className="font-mono text-amber-300">{inspectingCode.code}</span>
                  </h4>
                  <p className="text-xs text-slate-400">
                    Tổng lượt đã đổi: {inspectingCode.used_count}/{inspectingCode.max_uses}
                  </p>
                </div>
                <button type="button" onClick={() => setInspectingCode(null)} className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>

              {loadingRedemptions ? (
                <div className="py-6 text-center text-xs font-mono text-cyan-300">Đang tải danh sách người đã đổi...</div>
              ) : redemptionReport.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Chưa có bản ghi đổi mã chi tiết nào cho mã này.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Người Chơi</th>
                        <th className="py-2 pr-3">Email / ID</th>
                        <th className="py-2 text-right">Thời Gian Đổi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {redemptionReport.map((r, idx) => (
                        <tr key={`${r.user_id}-${idx}`}>
                          <td className="py-2 pr-3 font-sans font-bold text-white">{r.display_name}</td>
                          <td className="py-2 pr-3 text-slate-300">{r.email || r.user_id}</td>
                          <td className="py-2 text-right text-cyan-300">{fmtDateTime(r.redeemed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          SUB-TAB 6: SEARCHABLE AUDIT LOG
      ================================================================ */}
      {subTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-3.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Tìm theo email quản trị, hành động, target ID hoặc chi tiết..."
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-white"
              />
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 font-mono text-xs text-slate-400">
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="min-h-[36px] px-3 rounded-lg border border-slate-700 bg-slate-950 text-cyan-300 hover:border-cyan-400/50 inline-flex items-center gap-1.5 font-sans font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <span>{fmtNum(auditTotal)} bản ghi · {auditPage}/{auditTotalPages}</span>
              <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))} aria-label="Trang trước" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-white disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))} aria-label="Trang sau" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-white disabled:opacity-40">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loadingAudit ? (
            <div className="py-10 text-center text-xs font-mono text-cyan-300">Đang tải Nhật ký kiểm toán...</div>
          ) : filteredAuditLogs.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0F1627]/70 p-8 text-center text-xs text-slate-400">
              Chưa có bản ghi kiểm toán nào.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredAuditLogs.map((log) => (
                <div key={log.id} className="rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-cyan-500/15 border border-cyan-400/35 px-2 py-0.5 font-mono text-[11px] font-extrabold text-cyan-200">
                        {log.action}
                      </span>
                      <span className="font-mono text-xs font-bold text-white">{log.actor_email}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${ROLE_LABELS[log.actor_role].cls}`}>
                        {ROLE_LABELS[log.actor_role].label}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">{fmtDateTime(log.created_at)}</span>
                  </div>

                  {log.target_id && (
                    <div className="font-mono text-[11px] text-amber-300">Target: {log.target_id}</div>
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
