// src/App.tsx
// Root Application Shell for ELEMENTA (P0 + P1 + P2 + P3 + P4)
// - Consolidated 5 Core Tabs: /play (default), /deck, /rewards, /codex, /admin (admin only)
// - Clean redirect from all legacy routes to canonical routes (zero 404s)
// - One-time 3-step Onboarding Tutorial synced with DB (`PATCH /api/users/me/tutorial-complete`)
// - Simplified 30s TCG Arena & Streamlined 60FPS MOBA Arena with real DB reward persistence.

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { CoreRouteTab, Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { OnboardingModal } from './components/OnboardingModal';
import {
  BattleLobbyTab,
  LobbyLaunchRequest,
  MobaSubMode,
  TcgSubMode,
} from './components/unified/BattleLobbyTab';
import { DeckAndHeroesTab } from './components/unified/DeckAndHeroesTab';
import { RewardsHubTab } from './components/unified/RewardsHubTab';
import { ChemistryCodexHub } from './components/unified/ChemistryCodexHub';
import {
  SimplifiedTcgArena,
  TcgMatchSummaryPayload,
  TcgPersistedRewards,
} from './components/tcg/SimplifiedTcgArena';
import { MobaArenaTab } from './components/moba/MobaArenaTab';
import { MobaDebriefModal, MobaPersistedRewards } from './components/moba/MobaDebriefModal';
import { DailyLoginModal } from './components/rewards/DailyLoginModal';
import { GachaPackOpenPage } from './components/shop/GachaPackOpenPage';
import { executeBoosterPackRoll } from './components/shop/BoosterShopTab';
import type { GachaPackOpenSession } from './domain/gachaChoreography';
import { CommandPaletteModal } from './components/ui/CommandPaletteModal';
import { ShortcutsCheatSheetModal } from './components/ui/ShortcutsCheatSheetModal';
import { QuickControlsDock } from './components/ui/QuickControlsDock';
import {
  classifyShortcutEvent,
  dispatchUxAction,
  emitUxFeedback,
  isEditableTarget,
  publishUxZoomState,
  subscribeUxAction,
} from './domain/shortcutsManager';
import {
  findHorizontalScrollableAncestor,
  normalizeWheelDelta,
} from './hooks/useViewportWheelPanZoom';

import { DuelDeckConfig, PlayerProfile } from './domain/types';
import { MobaMatchDebrief } from './game/types';
import type { MobaEngineSnapshot } from './game/engine/mobaEngine';
import type { SimplifiedTcgState } from './domain/simplifiedTcgEngine';
import {
  clearActiveMatchSnapshot,
  loadActiveMatchSnapshot,
} from './domain/matchPersistence';
import { GameStorage, UserSettings } from './storage/localStore';
import { sound } from './audio/soundEngine';
import { rustApiClient, type PublicUser } from './services/rustApiClient';
import { wsClient } from './services/wsClient';
import { initWasm } from './services/wasmBridge';
import { restorePersistedTheme } from './vfx/themeRegistry';
import { restorePersistedPhase2Theme } from './data/phase2/themesCatalog50';
import { soundManagerV4, adaptiveAudio } from './vfx/soundManagerV4';
import { GlobalSystemVfxLayer } from './components/vfx/GlobalSystemVfxLayer';
import { MiniMusicPlayerWidget } from './components/vfx/MiniMusicPlayerWidget';
import { GraphicsControlModal } from './components/vfx/GraphicsControlModal';
import { VfxVaultModal } from './components/vfx/VfxVaultModal';
import { Megaphone, ShieldAlert, X } from 'lucide-react';

const AdminConsoleTab = React.lazy(() =>
  import('./components/v4/AdminConsoleTab').then((m) => ({ default: m.AdminConsoleTab })),
);
const AuthV4Modal = React.lazy(() =>
  import('./components/v4/AuthV4Modal').then((m) => ({ default: m.AuthV4Modal })),
);
const InboxGiftcodeModal = React.lazy(() =>
  import('./components/v4/InboxGiftcodeModal').then((m) => ({ default: m.InboxGiftcodeModal })),
);

const ROUTE_PATHS: Record<CoreRouteTab, string> = {
  PLAY: '/play',
  DECK: '/deck',
  REWARDS: '/rewards',
  CODEX: '/codex',
  ADMIN: '/admin',
};

const TUTORIAL_LOCAL_PREFIX = 'elementa_tutorial_done_';

function resolveRouteFromPathname(pathname: string): { tab: CoreRouteTab; needsRedirect: boolean } {
  const clean = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';

  if (clean === '/play') return { tab: 'PLAY', needsRedirect: false };
  if (clean === '/deck') return { tab: 'DECK', needsRedirect: false };
  if (clean === '/rewards') return { tab: 'REWARDS', needsRedirect: false };
  if (clean === '/rewards/open' || clean === '/gacha/open') {
    return { tab: 'REWARDS', needsRedirect: true };
  }
  if (clean === '/codex') return { tab: 'CODEX', needsRedirect: false };
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { tab: 'ADMIN', needsRedirect: clean !== '/admin' };
  }

  // Legacy route redirects (zero 404s)
  if (
    clean.startsWith('/deck') ||
    clean.startsWith('/collection') ||
    clean.startsWith('/library') ||
    clean.startsWith('/hero') ||
    clean.startsWith('/roster') ||
    clean.startsWith('/skill') ||
    clean.startsWith('/workshop')
  ) {
    return { tab: 'DECK', needsRedirect: true };
  }

  if (
    clean.startsWith('/reward') ||
    clean.startsWith('/shop') ||
    clean.startsWith('/store') ||
    clean.startsWith('/cosmetic') ||
    clean.startsWith('/mission') ||
    clean.startsWith('/quest') ||
    clean.startsWith('/event') ||
    clean.startsWith('/economy') ||
    clean.startsWith('/pass')
  ) {
    return { tab: 'REWARDS', needsRedirect: true };
  }

  if (
    clean.startsWith('/codex') ||
    clean.startsWith('/periodic') ||
    clean.startsWith('/handbook') ||
    clean.startsWith('/tutorial') ||
    clean.startsWith('/resource') ||
    clean.startsWith('/srs') ||
    clean.startsWith('/teacher')
  ) {
    return { tab: 'CODEX', needsRedirect: true };
  }

  // Default & legacy play routes (`/`, `/home`, `/menu`, `/tcg`, `/moba`, `/duel`, `/battle`, `/tower`, `/ranked`, ...)
  return { tab: 'PLAY', needsRedirect: true };
}

function readTutorialLocalDone(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${TUTORIAL_LOCAL_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

function writeTutorialLocalDone(userId: string): void {
  try {
    window.localStorage.setItem(`${TUTORIAL_LOCAL_PREFIX}${userId}`, '1');
  } catch {
    // ignore storage errors
  }
}

interface BroadcastBannerPayload {
  id: string;
  message: string;
  severity?: 'info' | 'warning' | 'event' | 'maintenance';
  sender?: string;
}

const ViewLoadingFallback: React.FC = () => (
  <div className="flex-1 w-full min-h-[360px] flex flex-col items-center justify-center p-8 gap-4">
    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-indigo-600 p-0.5 animate-pulse">
      <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
        <span className="font-serif font-black text-cyan-300 text-xl">E</span>
      </div>
    </div>
    <span className="text-base font-semibold text-cyan-200">Đang tải dữ liệu...</span>
  </div>
);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<CoreRouteTab>(() => {
    if (typeof window === 'undefined') return 'PLAY';
    return resolveRouteFromPathname(window.location.pathname).tab;
  });

  // Active Match & Dedicated Full-Screen Pack Opening Route (/rewards/open)
  // Restores seamlessly from Anti-F5 snapshot if user reloaded mid-match!
  const [activeMatch, setActiveMatch] = useState<
    | {
        game: 'TCG';
        subMode: TcgSubMode;
        towerFloor: number;
        matchKey: number;
        matchId?: string;
        initialMatchState?: SimplifiedTcgState;
        initialTurnSeconds?: number;
      }
    | {
        game: 'MOBA';
        subMode: MobaSubMode;
        heroId: string;
        matchKey: number;
        matchId?: string;
        initialEngineSnapshot?: MobaEngineSnapshot;
      }
    | null
  >(null);
  const [reconnectingMatchLabel, setReconnectingMatchLabel] = useState<string | null>(null);
  const [packOpenSession, setPackOpenSession] = useState<GachaPackOpenSession | null>(null);
  const [rewardsInitialSubTab, setRewardsInitialSubTab] = useState<'MISSIONS' | 'SHOP' | 'EVENTS'>('MISSIONS');

  const [selectedHeroId, setSelectedHeroId] = useState<string>('hero_na_brawler');
  const [profile, setProfile] = useState<PlayerProfile>(() => GameStorage.loadProfile());
  const [settings, setSettings] = useState<UserSettings>(() => GameStorage.loadSettings());
  const [rustUser, setRustUser] = useState<PublicUser | null>(() => rustApiClient.getCachedUser());

  // Keep local profile ELC/ATM strictly synchronized with authoritative authenticated user wallet
  const syncProfileWalletFromUser = useCallback((user: PublicUser | null) => {
    if (!user) return;
    setProfile((prev) => {
      if (prev.knowledgeTokens === user.elc && (prev.elementalShards || 0) === user.atm) {
        return prev;
      }
      const next: PlayerProfile = {
        ...prev,
        knowledgeTokens: user.elc,
        elementalShards: user.atm,
      };
      GameStorage.saveProfile(next);
      return next;
    });
  }, []);
  const [unreadInboxCount, setUnreadInboxCount] = useState<number>(0);
  const [broadcastBanner, setBroadcastBanner] = useState<BroadcastBannerPayload | null>(null);

  // Modals
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showInboxModal, setShowInboxModal] = useState<boolean>(false);
  const [inboxInitialTab, setInboxInitialTab] = useState<'inbox' | 'giftcode'>('inbox');
  const [showDailyLogin, setShowDailyLogin] = useState<boolean>(false);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [showGraphicsModal, setShowGraphicsModal] = useState<boolean>(false);
  const [showVfxVaultModal, setShowVfxVaultModal] = useState<boolean>(false);
  const [codexFocusElementZ, setCodexFocusElementZ] = useState<number | null>(null);
  const [uiZoomScale, setUiZoomScale] = useState<number>(1);
  const [isGlobalSpacePan, setIsGlobalSpacePan] = useState<boolean>(false);
  const [isGlobalPanning, setIsGlobalPanning] = useState<boolean>(false);
  const [mobaDebrief, setMobaDebrief] = useState<MobaMatchDebrief | null>(null);
  const [mobaRewards, setMobaRewards] = useState<MobaPersistedRewards | null>(null);
  const [savingMobaRewards, setSavingMobaRewards] = useState<boolean>(false);

  const isInActiveMatch = activeMatch !== null || packOpenSession !== null;
  const isAdmin = rustUser?.role === 'admin' || rustUser?.role === 'super_admin';

  // Navigate cleanly & sync URL path
  const navigateToTab = useCallback((tab: CoreRouteTab, replace = false) => {
    setActiveMatch(null);
    setPackOpenSession(null);
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const targetPath = ROUTE_PATHS[tab];
      if (window.location.pathname !== targetPath) {
        if (replace) {
          window.history.replaceState({}, '', targetPath);
        } else {
          window.history.pushState({}, '', targetPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Enter dedicated full-screen Gacha route (/rewards/open)
  const handleStartPackOpenSession = useCallback((session: GachaPackOpenSession) => {
    setActiveMatch(null);
    setActiveTab('REWARDS');
    setRewardsInitialSubTab('SHOP');
    setPackOpenSession(session);
    if (typeof window !== 'undefined') {
      window.history.pushState({ gachaSessionId: session.sessionId }, '', '/rewards/open');
    }
  }, []);

  const handleCompletePackOpen = useCallback(() => {
    setPackOpenSession(null);
    setRewardsInitialSubTab('SHOP');
    setActiveTab('REWARDS');
    if (typeof window !== 'undefined' && window.location.pathname !== '/rewards') {
      window.history.pushState({}, '', '/rewards');
    }
  }, []);

  // Anti-F5 / Reload Auto-Reconnect on mount (< 450ms seamless restore)
  useEffect(() => {
    const snap = loadActiveMatchSnapshot();
    if (!snap) return;

    const label =
      snap.game === 'TCG'
        ? 'Đang kết nối lại trận đấu bài TCG Hóa Học...'
        : 'Đang kết nối lại trận Đấu Trường MOBA...';
    setReconnectingMatchLabel(label);

    if (snap.game === 'TCG') {
      setActiveMatch({
        game: 'TCG',
        subMode: snap.payload.mode,
        towerFloor: snap.payload.towerFloor,
        matchKey: snap.savedAt,
        matchId: snap.payload.matchId,
        initialMatchState: snap.payload.matchState as SimplifiedTcgState,
        initialTurnSeconds: snap.payload.turnSeconds,
      });
    } else {
      setSelectedHeroId(snap.payload.heroId);
      setActiveMatch({
        game: 'MOBA',
        subMode: snap.payload.subMode,
        heroId: snap.payload.heroId,
        matchKey: snap.savedAt,
        matchId: snap.payload.matchId,
        initialEngineSnapshot: snap.payload.engineSnapshot as MobaEngineSnapshot,
      });
    }

    const hideId = window.setTimeout(() => {
      setReconnectingMatchLabel(null);
    }, 420);
    return () => window.clearTimeout(hideId);
  }, []);

  // Restore persisted Phase 2 System UI Theme on boot
  useEffect(() => {
    restorePersistedPhase2Theme();
  }, []);

  // Gentle beforeunload guard while in an active match (prevents accidental tab close)
  useEffect(() => {
    if (!activeMatch) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Trận đấu đang diễn ra. Nếu tải lại trang (F5), trạng thái trận sẽ tự động khôi phục.';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [activeMatch]);

  // Normalize initial URL (e.g. `/` or legacy paths -> `/play`, `/deck`, `/rewards`, `/codex`, `/admin`)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const { tab, needsRedirect } = resolveRouteFromPathname(window.location.pathname);
    setActiveTab(tab);
    if (needsRedirect) {
      window.history.replaceState({}, '', ROUTE_PATHS[tab]);
    }

    const onPopState = () => {
      const resolved = resolveRouteFromPathname(window.location.pathname);
      setActiveMatch(null);
      setPackOpenSession(null);
      setActiveTab(resolved.tab);
      if (resolved.needsRedirect) {
        window.history.replaceState({}, '', ROUTE_PATHS[resolved.tab]);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Boot sequence: Theme, WASM, Health, JWT Session, Inbox & Broadcast
  useEffect(() => {
    let alive = true;
    restorePersistedTheme();
    void initWasm().catch(() => {});
    void rustApiClient.checkHealth().catch(() => {});

    const unsubUser = rustApiClient.subscribeUser((user) => {
      if (!alive) return;
      setRustUser(user);
      syncProfileWalletFromUser(user);
      if (user) {
        restorePersistedTheme(user.equipped?.theme, user.owned_items);
      }
    });

    const unsubInbox = wsClient.on('INBOX_NOTIFICATION', () => {
      if (!alive) return;
      setUnreadInboxCount((prev) => prev + 1);
      soundManagerV4.playSfx('coin_drop', 0.45);
    });

    const unsubBroadcast = wsClient.on('BROADCAST_BANNER', (ev) => {
      if (!alive) return;
      if (ev.cleared || !ev.message?.trim()) {
        setBroadcastBanner(null);
        return;
      }
      setBroadcastBanner({
        id: ev.id || String(Date.now()),
        message: ev.message.trim(),
        severity:
          ev.severity === 'warning' || ev.severity === 'maintenance' || ev.severity === 'event'
            ? ev.severity
            : 'info',
        sender: ev.created_by || 'Ban Quản Trị ELEMENTA',
      });
    });

    void rustApiClient
      .getActiveBroadcast()
      .then((res) => {
        if (!alive || !res.active || !res.banner) return;
        setBroadcastBanner({
          id: res.banner.id,
          message: res.banner.message,
          severity:
            res.banner.severity === 'warning' ||
            res.banner.severity === 'maintenance' ||
            res.banner.severity === 'event'
              ? res.banner.severity
              : 'info',
          sender: res.banner.created_by || 'Ban Quản Trị ELEMENTA',
        });
      })
      .catch(() => {});

    const token = rustApiClient.getToken();
    if (token) {
      wsClient.connect(token);
      void rustApiClient
        .me()
        .then(async (res) => {
          if (!alive) return;
          setRustUser(res.user);
          syncProfileWalletFromUser(res.user);
          restorePersistedTheme(res.user.equipped?.theme, res.user.owned_items);
          try {
            const inbox = await rustApiClient.getInbox();
            if (alive) setUnreadInboxCount(inbox.unclaimed_count);
          } catch {
            // non-fatal
          }
        })
        .catch(() => {
          // stay gracefully in guest/offline mode
        });
    }

    return () => {
      alive = false;
      unsubUser();
      unsubInbox();
      unsubBroadcast();
    };
  }, []);

  // Sync audio mute & volume settings
  useEffect(() => {
    sound.setVolume(settings.volume);
    sound.setMute(settings.isMuted);
    soundManagerV4.setMuted(settings.isMuted);
  }, [settings]);

  // Adaptive audio context
  useEffect(() => {
    try {
      if (activeMatch?.game === 'TCG') adaptiveAudio.setContext('tcg_normal');
      else if (activeMatch?.game === 'MOBA') adaptiveAudio.setContext('moba_normal');
      else if (activeTab === 'REWARDS') adaptiveAudio.setContext('shop');
      else if (activeTab === 'CODEX') adaptiveAudio.setContext('academy');
      else adaptiveAudio.setContext('lobby');
    } catch {
      // non-fatal before first audio unlock
    }
  }, [activeTab, activeMatch]);

  // =========================================================================
  // P2: STRICT ONE-TIME ONBOARDING TUTORIAL TRIGGER
  // Exact condition:
  // isAuthenticated && user.id && user.tutorialCompleted === false &&
  // localStorage.getItem('elementa_tutorial_done_' + user.id) !== '1'
  // =========================================================================
  useEffect(() => {
    if (isInActiveMatch) return;
    const isAuthenticated = Boolean(rustUser && rustUser.id);
    if (
      isAuthenticated &&
      rustUser!.tutorialCompleted === false &&
      !readTutorialLocalDone(rustUser!.id)
    ) {
      setShowOnboarding(true);
    }
  }, [rustUser, isInActiveMatch]);

  // Sync initial cached user wallet on mount
  useEffect(() => {
    if (rustUser) {
      syncProfileWalletFromUser(rustUser);
    }
  }, [rustUser?.id, rustUser?.elc, rustUser?.atm, syncProfileWalletFromUser]);

  const updateProfile = useCallback((updater: (prev: PlayerProfile) => PlayerProfile) => {
    setProfile((prev) => {
      const next = updater(prev);
      GameStorage.saveProfile(next);
      // Mirror ELC/ATM wallet updates immediately onto live header state when authenticated
      if (
        next.knowledgeTokens !== prev.knowledgeTokens ||
        (next.elementalShards || 0) !== (prev.elementalShards || 0)
      ) {
        setRustUser((curr) =>
          curr
            ? {
                ...curr,
                elc: Math.max(0, Math.floor(next.knowledgeTokens)),
                atm: Math.max(0, Math.floor(next.elementalShards || 0)),
              }
            : curr,
        );
      }
      return next;
    });
  }, []);

  // Seamlessly roll next pack directly on /rewards/open without leaving the full-screen stage
  const handleOpenNextPackFromStage = useCallback(
    (
      currentSession: GachaPackOpenSession,
    ): { ok: true; nextSession: GachaPackOpenSession } | { ok: false; error: string } => {
      const liveProfile: PlayerProfile = {
        ...profile,
        knowledgeTokens: rustUser ? rustUser.elc : profile.knowledgeTokens,
        elementalShards: rustUser ? rustUser.atm : (profile.elementalShards || 0),
      };
      const rolled = executeBoosterPackRoll(
        currentSession.subPack,
        currentSession.pullCount,
        false,
        liveProfile,
      );
      if (!rolled.ok) {
        return { ok: false, error: rolled.error };
      }

      updateProfile((prev) => ({
        ...prev,
        knowledgeTokens: rolled.nextKnowledgeTokens,
        elementalShards: rolled.nextElementalShards,
        hasClaimedFree10Pack: rolled.nextHasClaimedFree10Pack,
        cardCollection: rolled.nextCardCollection,
      }));
      setPackOpenSession(rolled.session);
      return { ok: true, nextSession: rolled.session };
    },
    [profile, rustUser, updateProfile],
  );

  const handleDismissOrCompleteTutorial = useCallback(() => {
    // 1. Immediately close modal & persist local per-user done flag
    setShowOnboarding(false);
    if (rustUser?.id) {
      writeTutorialLocalDone(rustUser.id);
      // 2. Immediately update Auth user state (`tutorialCompleted = true`)
      setRustUser((prev) =>
        prev
          ? {
              ...prev,
              tutorialCompleted: true,
              tutorialCompletedAt: prev.tutorialCompletedAt ?? new Date().toISOString(),
            }
          : prev,
      );
      // 3. Persist to DB via PATCH /api/users/me/tutorial-complete (with built-in retry)
      void rustApiClient.completeTutorial();
    }
    updateProfile((prev) => ({ ...prev, tutorialCompleted: true }));
  }, [rustUser?.id, updateProfile]);

  const handleAuthChange = useCallback((user: PublicUser | null) => {
    setRustUser(user);
    syncProfileWalletFromUser(user);
    if (user) {
      restorePersistedTheme(user.equipped?.theme, user.owned_items);
      const token = rustApiClient.getToken();
      if (token) wsClient.connect(token);
      void rustApiClient
        .getInbox()
        .then((res) => setUnreadInboxCount(res.unclaimed_count))
        .catch(() => {});
    } else {
      // Logout: NEVER delete `elementa_tutorial_done_*` keys in localStorage
      setUnreadInboxCount(0);
      setShowOnboarding(false);
    }
  }, []);

  const handleLaunchMatch = useCallback((req: LobbyLaunchRequest) => {
    clearActiveMatchSnapshot();
    setMobaDebrief(null);
    setMobaRewards(null);
    if (req.game === 'TCG') {
      setActiveMatch({
        game: 'TCG',
        subMode: req.tcgSubMode ?? 'NORMAL',
        towerFloor: req.towerFloor ?? 1,
        matchKey: Date.now(),
        matchId: `tcg_${Date.now()}`,
      });
    } else {
      const heroId = req.heroId ?? selectedHeroId;
      setSelectedHeroId(heroId);
      setActiveMatch({
        game: 'MOBA',
        subMode: req.mobaSubMode ?? 'QUICK_3MIN',
        heroId,
        matchKey: Date.now(),
        matchId: `moba_${Date.now()}`,
      });
    }
  }, [selectedHeroId]);

  // Persist TCG rewards to backend DB (when logged in) + local profile
  const handleTcgMatchFinished = useCallback(
    async (payload: TcgMatchSummaryPayload): Promise<TcgPersistedRewards> => {
      const fallbackElc = payload.won ? 150 + payload.reactionsTriggered * 15 : 50;
      const fallbackAtm = payload.won ? (payload.mode === 'RANKED' ? 20 : 12) : 3;
      const fallbackXp = payload.won ? 120 : 45;

      let finalRewards: TcgPersistedRewards = {
        elc: fallbackElc,
        atm: fallbackAtm,
        xp: fallbackXp,
        syncedToServer: false,
      };

      if (rustApiClient.getToken()) {
        try {
          const apiMode = payload.mode === 'RANKED' ? 'ranked' : 'tcg';
          const res = await rustApiClient.claimMatchReward({
            mode: apiMode,
            won: payload.won,
            reactions_triggered: payload.reactionsTriggered,
          });
          setRustUser(res.user);
          syncProfileWalletFromUser(res.user);
          finalRewards = {
            elc: res.rewards.elc,
            atm: res.rewards.atm,
            xp: res.rewards.xp,
            syncedToServer: true,
          };
        } catch (err) {
          console.warn('[ELEMENTA] TCG match reward sync fell back locally:', err);
        }
      }

      updateProfile((prev) => ({
        ...prev,
        knowledgeTokens: finalRewards.syncedToServer
          ? prev.knowledgeTokens
          : prev.knowledgeTokens + finalRewards.elc,
        elementalShards: finalRewards.syncedToServer
          ? (prev.elementalShards || 0)
          : (prev.elementalShards || 0) + finalRewards.atm,
        xp: prev.xp + finalRewards.xp,
        stats: {
          ...prev.stats,
          battlesPlayed: prev.stats.battlesPlayed + 1,
          battlesWon: prev.stats.battlesWon + (payload.won ? 1 : 0),
          reactionsTriggered: prev.stats.reactionsTriggered + payload.reactionsTriggered,
        },
      }));

      return finalRewards;
    },
    [updateProfile, syncProfileWalletFromUser],
  );

  // Persist MOBA rewards to backend DB (when logged in) + local profile
  const handleMobaMatchFinished = useCallback(
    (debrief: MobaMatchDebrief) => {
      const isWin = debrief.outcome === 'VICTORY';
      setActiveMatch(null);
      setMobaDebrief(debrief);
      setSavingMobaRewards(true);

      const fallbackRewards: MobaPersistedRewards = {
        elc: isWin ? 160 : 55,
        atm: isWin ? 12 : 3,
        xp: debrief.xpEarned || (isWin ? 130 : 50),
        syncedToServer: false,
      };

      const finalizeLocal = (r: MobaPersistedRewards) => {
        setMobaRewards(r);
        setSavingMobaRewards(false);
        updateProfile((prev) => ({
          ...prev,
          knowledgeTokens: r.syncedToServer ? prev.knowledgeTokens : prev.knowledgeTokens + r.elc,
          elementalShards: r.syncedToServer
            ? (prev.elementalShards || 0)
            : (prev.elementalShards || 0) + r.atm,
          xp: prev.xp + r.xp,
          stats: {
            ...prev.stats,
            battlesPlayed: prev.stats.battlesPlayed + 1,
            battlesWon: prev.stats.battlesWon + (isWin ? 1 : 0),
            reactionsTriggered: prev.stats.reactionsTriggered + debrief.reactionsTriggered.length,
          },
        }));
      };

      if (rustApiClient.getToken()) {
        void rustApiClient
          .claimMatchReward({
            mode: 'moba',
            won: isWin,
            reactions_triggered: debrief.reactionsTriggered.length,
          })
          .then((res) => {
            setRustUser(res.user);
            syncProfileWalletFromUser(res.user);
            finalizeLocal({
              elc: res.rewards.elc,
              atm: res.rewards.atm,
              xp: res.rewards.xp,
              syncedToServer: true,
            });
          })
          .catch(() => finalizeLocal(fallbackRewards));
      } else {
        finalizeLocal(fallbackRewards);
      }
    },
    [updateProfile, syncProfileWalletFromUser],
  );

  // Global UI zoom helper (clamped 80%–130% via root font-size so sticky bars & scroll never break!)
  const applyGlobalUiZoom = useCallback((nextScale: number, silent = false) => {
    const clamped = Number(Math.max(0.8, Math.min(1.3, nextScale)).toFixed(2));
    setUiZoomScale(clamped);
    if (typeof document !== 'undefined') {
      document.documentElement.style.fontSize = `${Math.round(16 * clamped * 10) / 10}px`;
    }
    publishUxZoomState({
      scale: clamped,
      contextLabel: 'Giao diện',
      canReset: Math.round(clamped * 100) !== 100,
    });
    if (!silent) {
      emitUxFeedback(
        `Tỷ lệ giao diện: ${Math.round(clamped * 100)}%`,
        clamped === 1 ? 'Mod + 0' : clamped > 1 ? 'Mod + +' : 'Mod + -',
        clamped === 1 ? 'emerald' : 'cyan',
      );
    }
  }, []);

  // Cleanup root font-size on unmount
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement.style.fontSize = '';
      }
    };
  }, []);

  // =========================================================================
  // CENTRALIZED KEYBOARD SHORTCUTS, GLOBAL SHIFT+WHEEL, CTRL+WHEEL ZOOM & PAN
  // =========================================================================
  useEffect(() => {
    // 1. Default App-level handler for global UX actions (runs after active child handlers)
    const unsubUx = subscribeUxAction((payload) => {
      if (payload.handled) return;
      if (payload.action === 'OPEN_SEARCH') {
        payload.handled = true;
        setShowShortcutsModal(false);
        setShowCommandPalette((v) => !v);
      } else if (payload.action === 'OPEN_SHORTCUTS') {
        payload.handled = true;
        setShowCommandPalette(false);
        setShowShortcutsModal((v) => !v);
      } else if (payload.action === 'ESCAPE') {
        if (showCommandPalette) {
          payload.handled = true;
          setShowCommandPalette(false);
        } else if (showShortcutsModal) {
          payload.handled = true;
          setShowShortcutsModal(false);
        } else if (showAuthModal) {
          payload.handled = true;
          setShowAuthModal(false);
        } else if (showInboxModal) {
          payload.handled = true;
          setShowInboxModal(false);
        } else if (showDailyLogin) {
          payload.handled = true;
          setShowDailyLogin(false);
        } else if (showOnboarding) {
          payload.handled = true;
          handleDismissOrCompleteTutorial();
        }
      } else if (payload.action === 'ZOOM_IN') {
        payload.handled = true;
        applyGlobalUiZoom(uiZoomScale + 0.1);
      } else if (payload.action === 'ZOOM_OUT') {
        payload.handled = true;
        applyGlobalUiZoom(uiZoomScale - 0.1);
      } else if (payload.action === 'ZOOM_RESET') {
        payload.handled = true;
        applyGlobalUiZoom(1);
      }
    });

    // 2. Centralized Keyboard Listener (ignores typing inside inputs/textareas/contenteditable)
    let spaceHeld = false;
    let isDraggingPage = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let startWinX = 0;
    let startWinY = 0;
    let panScrollTarget: HTMLElement | null = null;
    let startTargetLeft = 0;
    let startTargetTop = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      // Space + Left-Click Drag Pan (only outside matches & editable fields)
      if (
        e.code === 'Space' &&
        !isInActiveMatch &&
        !isEditableTarget(e.target) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        if (!spaceHeld) {
          spaceHeld = true;
          setIsGlobalSpacePan(true);
        }
        // Prevent browser jumping page down when user holds Space to pan
        if (e.repeat) e.preventDefault();
        return;
      }

      const action = classifyShortcutEvent(e);
      if (!action) return;

      // In MOBA match, let MOBA handle arrows directly for hero movement
      if (
        activeMatch?.game === 'MOBA' &&
        (action === 'ARROW_UP' ||
          action === 'ARROW_DOWN' ||
          action === 'ARROW_LEFT' ||
          action === 'ARROW_RIGHT')
      ) {
        return;
      }

      // Handle top-priority modal toggles immediately
      if (action === 'OPEN_SEARCH') {
        e.preventDefault();
        setShowShortcutsModal(false);
        setShowCommandPalette((v) => !v);
        emitUxFeedback('Thanh Tìm Kiếm Nhanh', 'Mod + K', 'cyan');
        return;
      }

      if (action === 'OPEN_SHORTCUTS') {
        e.preventDefault();
        setShowCommandPalette(false);
        setShowShortcutsModal((v) => !v);
        emitUxFeedback('Bảng Tra Cứu Phím Tắt', '?', 'amber');
        return;
      }

      const handled = dispatchUxAction(action, 'keyboard');
      if (
        handled ||
        action === 'ZOOM_IN' ||
        action === 'ZOOM_OUT' ||
        action === 'ZOOM_RESET'
      ) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeld = false;
        isDraggingPage = false;
        setIsGlobalSpacePan(false);
        setIsGlobalPanning(false);
      }
    };

    // 3. Global Wheel Helper:
    //    - NEVER blocks normal vertical scroll or 2-finger trackpad scroll!
    //    - Shift + Wheel -> smoothly scrolls any hovered horizontal container
    //    - Ctrl/Cmd + Wheel (outside MOBA/Periodic dedicated canvas) -> smooth global UI zoom
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented) return;
      if (activeMatch?.game === 'MOBA') return;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 0.06 : -0.06;
        applyGlobalUiZoom(uiZoomScale + step, true);
        return;
      }

      if (e.shiftKey) {
        const hTarget = findHorizontalScrollableAncestor(e.target);
        if (hTarget) {
          const delta = normalizeWheelDelta(
            Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX,
            e.deltaMode,
          );
          if (Math.abs(delta) > 0) {
            e.preventDefault();
            hTarget.scrollLeft += delta;
          }
        }
      }
    };

    // 4. Global Middle-Click Drag & Space + Left-Click Drag Panning (outside MOBA canvas)
    const onMouseDown = (e: MouseEvent) => {
      if (activeMatch?.game === 'MOBA') return;
      if (e.defaultPrevented) return;
      const isMiddle = e.button === 1;
      const isSpaceLeft = e.button === 0 && spaceHeld;
      if (!isMiddle && !isSpaceLeft) return;

      // Avoid hijacking middle-click on links
      if (isMiddle && e.target instanceof HTMLElement && e.target.closest('a[href]')) return;

      e.preventDefault();
      isDraggingPage = true;
      setIsGlobalPanning(true);
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      panScrollTarget = findHorizontalScrollableAncestor(e.target);
      if (panScrollTarget) {
        startTargetLeft = panScrollTarget.scrollLeft;
        startTargetTop = panScrollTarget.scrollTop;
      }
      startWinX = window.scrollX;
      startWinY = window.scrollY;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDraggingPage) return;
      e.preventDefault();
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (panScrollTarget) {
        panScrollTarget.scrollLeft = startTargetLeft - dx;
        panScrollTarget.scrollTop = startTargetTop - dy;
      }
      window.scrollTo(startWinX - dx, startWinY - dy);
    };

    const onMouseUp = () => {
      if (!isDraggingPage) return;
      isDraggingPage = false;
      panScrollTarget = null;
      setIsGlobalPanning(false);
    };

    const onWindowBlur = () => {
      spaceHeld = false;
      isDraggingPage = false;
      setIsGlobalSpacePan(false);
      setIsGlobalPanning(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      unsubUx();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    activeMatch?.game,
    isInActiveMatch,
    uiZoomScale,
    applyGlobalUiZoom,
    showCommandPalette,
    showShortcutsModal,
    showAuthModal,
    showInboxModal,
    showDailyLogin,
    showOnboarding,
    handleDismissOrCompleteTutorial,
  ]);

  const handleSaveDeck = useCallback(
    (deck: DuelDeckConfig) => {
      updateProfile((prev) => ({ ...prev, activeDuelDeck: deck }));
    },
    [updateProfile],
  );

  return (
    <div
      className={`min-h-[100dvh] flex flex-col bg-slate-950 text-slate-100 overflow-x-clip ${
        isInActiveMatch ? '' : 'pb-20 lg:pb-0'
      } ${isGlobalPanning ? 'ux-panning' : isGlobalSpacePan ? 'ux-pan-ready' : ''}`}
    >
      {/* Server Realtime Broadcast Banner */}
      {broadcastBanner && !isInActiveMatch && (
        <div
          role="status"
          aria-live="polite"
          className={`w-full z-50 px-4 py-2.5 border-b text-sm sm:text-base font-bold flex items-center justify-between gap-3 ${
            broadcastBanner.severity === 'warning' || broadcastBanner.severity === 'maintenance'
              ? 'bg-amber-950/95 border-amber-400/50 text-amber-100'
              : 'bg-cyan-950/95 border-cyan-400/45 text-cyan-100'
          }`}
        >
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="w-5 h-5 text-amber-300 shrink-0" />
              <span className="truncate sm:whitespace-normal">
                <strong className="text-amber-300 mr-1.5">
                  [{broadcastBanner.sender || 'Thông Báo'}]:
                </strong>
                {broadcastBanner.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBroadcastBanner(null)}
              aria-label="Đóng thông báo"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-200 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Single Clean Navigation Shell (Desktop Topbar >= 1024px | Mobile Compact Topbar + Bottom Tab Bar) */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        isInActiveMatch={isInActiveMatch}
        profile={profile}
        rustUser={rustUser}
        unreadInboxCount={unreadInboxCount}
        isMuted={settings.isMuted}
        toggleMute={() => {
          const nextMute = !settings.isMuted;
          const nextSettings = { ...settings, isMuted: nextMute };
          setSettings(nextSettings);
          GameStorage.saveSettings(nextSettings);
          soundManagerV4.setMuted(nextMute);
        }}
        openTutorial={() => setShowOnboarding(true)}
        openShortcuts={() => setShowShortcutsModal(true)}
        openCommandPalette={() => setShowCommandPalette(true)}
        openGraphics={() => setShowGraphicsModal(true)}
        openInbox={() => {
          setInboxInitialTab('inbox');
          setShowInboxModal(true);
        }}
        openAuth={() => setShowAuthModal(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full flex flex-col">
        {packOpenSession ? (
          <GachaPackOpenPage
            session={packOpenSession}
            elcBalance={rustUser ? rustUser.elc : profile.knowledgeTokens}
            atmBalance={rustUser ? rustUser.atm : (profile.elementalShards || 0)}
            onOpenNextPack={handleOpenNextPackFromStage}
            onCompleteAndReturn={handleCompletePackOpen}
          />
        ) : activeMatch?.game === 'TCG' ? (
          <SimplifiedTcgArena
            key={`tcg-${activeMatch.matchKey}`}
            mode={activeMatch.subMode}
            towerFloor={activeMatch.towerFloor}
            playerName={rustUser?.display_name || profile.name}
            matchId={activeMatch.matchId}
            initialMatchState={activeMatch.initialMatchState}
            initialTurnSeconds={activeMatch.initialTurnSeconds}
            onMatchFinished={handleTcgMatchFinished}
            onReturnToLobby={() => {
              clearActiveMatchSnapshot('tcg');
              navigateToTab('PLAY');
            }}
          />
        ) : activeMatch?.game === 'MOBA' ? (
          <MobaArenaTab
            key={`moba-${activeMatch.matchKey}`}
            mobaSubMode={activeMatch.subMode}
            initialHeroId={activeMatch.heroId}
            matchId={activeMatch.matchId}
            initialEngineSnapshot={activeMatch.initialEngineSnapshot}
            settings={settings}
            onMatchFinished={handleMobaMatchFinished}
            onExitToLobby={() => {
              clearActiveMatchSnapshot('moba');
              navigateToTab('PLAY');
            }}
            isActiveView={true}
          />
        ) : activeTab === 'PLAY' ? (
          <BattleLobbyTab
            profile={profile}
            rustUser={rustUser}
            selectedHeroId={selectedHeroId}
            onSelectHeroId={setSelectedHeroId}
            onLaunchMatch={handleLaunchMatch}
            onNavigateDeck={() => navigateToTab('DECK')}
            onNavigateRewards={() => navigateToTab('REWARDS')}
            onOpenGraphics={() => setShowGraphicsModal(true)}
            onOpenVfxVault={() => setShowVfxVaultModal(true)}
          />
        ) : activeTab === 'DECK' ? (
          <DeckAndHeroesTab
            profile={profile}
            rustUser={rustUser}
            selectedHeroId={selectedHeroId}
            onSelectHeroId={setSelectedHeroId}
            onSaveDeck={handleSaveDeck}
            onUpdateProfile={updateProfile}
            onLaunchMobaWithHero={(heroId) =>
              handleLaunchMatch({ game: 'MOBA', mobaSubMode: 'QUICK_3MIN', heroId })
            }
          />
        ) : activeTab === 'REWARDS' ? (
          <RewardsHubTab
            profile={profile}
            rustUser={rustUser}
            initialSubTab={rewardsInitialSubTab}
            onUserChange={(u) => {
              setRustUser(u);
              syncProfileWalletFromUser(u);
            }}
            onUpdateProfile={updateProfile}
            onStartPackOpenSession={handleStartPackOpenSession}
            onRequireAuth={() => setShowAuthModal(true)}
            onOpenGiftcode={() => {
              setInboxInitialTab('giftcode');
              setShowInboxModal(true);
            }}
            onOpenDailyLogin={() => setShowDailyLogin(true)}
            onOpenVfxVault={() => setShowVfxVaultModal(true)}
            onNavigateCoreTab={(t) => navigateToTab(t)}
          />
        ) : activeTab === 'CODEX' ? (
          <ChemistryCodexHub
            profile={profile}
            rustUser={rustUser}
            onUpdateProfile={updateProfile}
            onNavigateCoreTab={(t) => navigateToTab(t)}
            focusElementZ={codexFocusElementZ}
          />
        ) : activeTab === 'ADMIN' ? (
          isAdmin ? (
            <Suspense fallback={<ViewLoadingFallback />}>
              <AdminConsoleTab
                user={rustUser}
                onUserChange={(u) => {
              setRustUser(u);
              syncProfileWalletFromUser(u);
            }}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            </Suspense>
          ) : (
            <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-extrabold text-white">Khu Vực Quản Trị Viên</h1>
              <p className="text-base text-slate-300">
                Vui lòng đăng nhập bằng tài khoản có quyền Quản Trị (`admin`) để truy cập bảng điều
                khiển và công cụ đồng bộ dữ liệu.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="min-h-[46px] px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-base font-extrabold transition"
                >
                  Đăng Nhập Quản Trị
                </button>
                <button
                  type="button"
                  onClick={() => navigateToTab('PLAY')}
                  className="min-h-[46px] px-5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-base font-bold transition"
                >
                  Về Sảnh Chiến Đấu
                </button>
              </div>
            </div>
          )
        ) : null}
      </main>

      {/* Compact Commercial Footer (hidden during matches) */}
      <Footer
        hidden={isInActiveMatch}
        onOpenRookieGuide={() => setShowOnboarding(true)}
        onOpenAudioVfx={() => setShowGraphicsModal(true)}
        onOpenControlsEditor={() => setShowShortcutsModal(true)}
        onNavigateCodex={() => navigateToTab('CODEX')}
      />

      {/* Phase 2 System-Wide 60-120FPS VFX Layer + Scientific Breakthrough Cut-In */}
      <GlobalSystemVfxLayer disabled={activeMatch?.game === 'MOBA'} />

      {/* Phase 2 Floating Collapsible 54-Track BGM Mini Player (bottom-left, hidden in combat) */}
      <MiniMusicPlayerWidget
        hidden={isInActiveMatch}
        onOpenGraphics={() => setShowGraphicsModal(true)}
        onOpenVfxVault={() => setShowVfxVaultModal(true)}
      />

      {/* Anti-F5 Auto-Reconnect Overlay (< 450ms) */}
      {reconnectingMatchLabel && (
        <div className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="w-12 h-12 rounded-2xl border-2 border-cyan-400 bg-cyan-500/20 flex items-center justify-center animate-spin">
            <span className="w-4 h-4 rounded-full bg-cyan-300" />
          </div>
          <div className="text-lg font-black text-cyan-200">{reconnectingMatchLabel}</div>
          <div className="text-sm text-slate-400">Đang đồng bộ nguyên trạng chiến trường...</div>
        </div>
      )}

      {/* Always-Accessible Quick Controls Dock + Instant Shortcut Visual Feedback Pill */}
      <QuickControlsDock
        hideDockButtons={activeMatch?.game === 'MOBA' || packOpenSession !== null}
        isSpacePanReady={isGlobalSpacePan && !isInActiveMatch}
      />

      {/* =====================================================================
          PORTAL MODALS
          ===================================================================== */}
      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        isAdmin={isAdmin}
        isMuted={settings.isMuted}
        onNavigateTab={(tab) => navigateToTab(tab)}
        onQuickLaunchTcg={(subMode) =>
          handleLaunchMatch({ game: 'TCG', tcgSubMode: subMode, towerFloor: 1 })
        }
        onQuickLaunchMoba={(subMode) =>
          handleLaunchMatch({ game: 'MOBA', mobaSubMode: subMode, heroId: selectedHeroId })
        }
        onInspectElementZ={(z) => {
          setCodexFocusElementZ(z);
          navigateToTab('CODEX');
          emitUxFeedback(`Mở nguyên tố Z = ${z} trong Bảng Tuần Hoàn`, 'Enter', 'cyan');
        }}
        onZoomIn={() => dispatchUxAction('ZOOM_IN', 'palette')}
        onZoomOut={() => dispatchUxAction('ZOOM_OUT', 'palette')}
        onZoomReset={() => dispatchUxAction('ZOOM_RESET', 'palette')}
        onToggleMute={() => {
          const nextMute = !settings.isMuted;
          const nextSettings = { ...settings, isMuted: nextMute };
          setSettings(nextSettings);
          GameStorage.saveSettings(nextSettings);
          soundManagerV4.setMuted(nextMute);
          emitUxFeedback(nextMute ? 'Đã tắt âm thanh' : 'Đã bật âm thanh', undefined, 'cyan');
        }}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenOnboarding={() => setShowOnboarding(true)}
      />

      <ShortcutsCheatSheetModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        onOpenOnboarding={() => setShowOnboarding(true)}
      />

      <GraphicsControlModal
        isOpen={showGraphicsModal}
        onClose={() => setShowGraphicsModal(false)}
        onOpenVfxVault={() => setShowVfxVaultModal(true)}
      />

      <VfxVaultModal
        isOpen={showVfxVaultModal}
        onClose={() => setShowVfxVaultModal(false)}
      />

      <OnboardingModal
        isOpen={showOnboarding && !isInActiveMatch}
        onComplete={handleDismissOrCompleteTutorial}
        onSkip={handleDismissOrCompleteTutorial}
      />

      {mobaDebrief && (
        <MobaDebriefModal
          debrief={mobaDebrief}
          persistedRewards={mobaRewards}
          savingRewards={savingMobaRewards}
          onClose={() => {
            setMobaDebrief(null);
            navigateToTab('PLAY');
          }}
          onRematch={() => {
            setMobaDebrief(null);
            handleLaunchMatch({
              game: 'MOBA',
              mobaSubMode: 'QUICK_3MIN',
              heroId: selectedHeroId,
            });
          }}
        />
      )}

      {showDailyLogin && (
        <DailyLoginModal
          isOpen={showDailyLogin}
          onClose={() => setShowDailyLogin(false)}
          profile={profile}
          updateProfile={updateProfile}
        />
      )}

      {showAuthModal && (
        <Suspense fallback={null}>
          <AuthV4Modal
            isOpen={showAuthModal}
            onClose={() => setShowAuthModal(false)}
            user={rustUser}
            onAuthChange={handleAuthChange}
            onOpenShop={() => {
              setShowAuthModal(false);
              navigateToTab('REWARDS');
            }}
            onOpenAdmin={() => {
              setShowAuthModal(false);
              navigateToTab('ADMIN');
            }}
          />
        </Suspense>
      )}

      {showInboxModal && (
        <Suspense fallback={null}>
          <InboxGiftcodeModal
            isOpen={showInboxModal}
            onClose={() => setShowInboxModal(false)}
            initialTab={inboxInitialTab}
            user={rustUser}
            onUserChange={(u) => {
              setRustUser(u);
              syncProfileWalletFromUser(u);
            }}
            onUnreadCountChange={setUnreadInboxCount}
          />
        </Suspense>
      )}
    </div>
  );
};
