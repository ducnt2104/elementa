// src/App.tsx
// Root Application Shell for ELEMENTA
// Integrates Single-Tier Navigation, Battle Guard Navigation Lock, Match Snapshot Auto-Reconnect,
// Realtime Broadcast Banner, Adaptive Audio Contexts, and Commercial 3-Column Footer (Đội ngũ DNT).

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { Navbar, ActiveTab, MissionSubView } from './components/Navbar';
import { Footer } from './components/Footer';
import { MainMenuTab } from './components/MainMenuTab';
import { MobaArenaTab } from './components/moba/MobaArenaTab';
import { MobaDebriefModal } from './components/moba/MobaDebriefModal';
import { TutorialLabTab } from './components/TutorialLabTab';
import type { UnifiedResourceTab } from './components/resources/UnifiedResourcesModal';
import { SpotlightTour } from './components/onboarding/SpotlightTour';
import { DebriefModal } from './components/DebriefModal';
import { SettingsModal } from './components/SettingsModal';
import { OnlineMultiplayerLobbyModal } from './components/duel/OnlineMultiplayerLobbyModal';
import { ControlsEditorModal } from './components/controls/ControlsEditorModal';
import { MatchReplayModal } from './components/duel/MatchReplayModal';

import { TacticalDuelArenaTab } from './components/duel/TacticalDuelArenaTab';
import { TacticalCollectionTab } from './components/collection/TacticalCollectionTab';
import { TacticalDeckBuilderTab } from './components/deck/TacticalDeckBuilderTab';
import { BoosterShopTab } from './components/shop/BoosterShopTab';
import { CampaignStoryTab, CampaignStage } from './components/campaign/CampaignStoryTab';
import { TcgMainMenu } from './components/tcg/TcgMainMenu';
import { MobaMainMenu } from './components/moba/MobaMainMenu';
import { MobaHeroShopModal } from './components/moba/MobaHeroShopModal';
import { RankedDashboardSection } from './components/ranked/RankedDashboardSection';
import { PlayHubTab, PlayLaunchConfig } from './components/play/PlayHubTab';
import { BotDifficulty } from './game/ai/mobaBotAi';
import { ARCHETYPE_DECKS } from './data/archetypeDecksData';
import { MissionsTab } from './components/missions/MissionsTab';
import { EventsTab } from './components/events/EventsTab';
import { DailyLoginModal } from './components/rewards/DailyLoginModal';
import { rankedEngine } from './domain/rankedSystem';
import { AiLevel } from './domain/duelEngine';
import {
  ActiveMatchSnapshot,
  clearActiveMatchSnapshot,
  loadActiveMatchSnapshotAsync,
} from './domain/battleGuard';

import { SpacedRepetitionService } from './domain/spacedRepetition';
import { PlayerProfile, DuelDeckConfig } from './domain/types';
import { GameStorage, UserSettings } from './storage/localStore';
import { BattleDebriefData } from './domain/battleEngine';
import { MobaMatchDebrief } from './game/types';
import { sound } from './audio/soundEngine';

// Core Services, WASM & Living Theme/Audio
import { rustApiClient, type PublicUser } from './services/rustApiClient';
import { wsClient } from './services/wsClient';
import { initWasm } from './services/wasmBridge';
import { restorePersistedTheme } from './vfx/themeRegistry';
import { soundManagerV4, adaptiveAudio } from './vfx/soundManagerV4';

import {
  AlertTriangle,
  Megaphone,
  Play,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';

// Code-split heavy visualizer, shop, handbook & admin tabs for fast initial paint
const PeriodicCodexTab = React.lazy(() =>
  import('./components/PeriodicCodexTab').then((m) => ({ default: m.PeriodicCodexTab })),
);
const TeacherDashboardTab = React.lazy(() =>
  import('./components/TeacherDashboardTab').then((m) => ({ default: m.TeacherDashboardTab })),
);
const UnifiedResourcesModal = React.lazy(() =>
  import('./components/resources/UnifiedResourcesModal').then((m) => ({
    default: m.UnifiedResourcesModal,
  })),
);
const EconomyHubTab = React.lazy(() =>
  import('./components/v4/EconomyHubTab').then((m) => ({ default: m.EconomyHubTab })),
);
const CosmeticShopV4Tab = React.lazy(() =>
  import('./components/v4/CosmeticShopV4Tab').then((m) => ({ default: m.CosmeticShopV4Tab })),
);
const AdminConsoleTab = React.lazy(() =>
  import('./components/v4/AdminConsoleTab').then((m) => ({ default: m.AdminConsoleTab })),
);
const HandbookV4Tab = React.lazy(() =>
  import('./components/v4/HandbookV4Tab').then((m) => ({ default: m.HandbookV4Tab })),
);
const DeckCraftV4Tab = React.lazy(() =>
  import('./components/v4/DeckCraftV4Tab').then((m) => ({ default: m.DeckCraftV4Tab })),
);

// Lazy-loaded Modals & Audio/VFX Panel
const AuthV4Modal = React.lazy(() =>
  import('./components/v4/AuthV4Modal').then((m) => ({ default: m.AuthV4Modal })),
);
const InboxGiftcodeModal = React.lazy(() =>
  import('./components/v4/InboxGiftcodeModal').then((m) => ({ default: m.InboxGiftcodeModal })),
);
const PlayableTutorialModal = React.lazy(() =>
  import('./components/v4/PlayableTutorialModal').then((m) => ({
    default: m.PlayableTutorialModal,
  })),
);
const AudioVfxSettingsPanel = React.lazy(() =>
  import('./components/v4/AudioVfxSettingsPanel').then((m) => ({
    default: m.AudioVfxSettingsPanel,
  })),
);

interface BroadcastBannerPayload {
  id: string;
  message: string;
  severity?: 'info' | 'warning' | 'event' | 'maintenance';
  sender?: string;
  timestamp?: string;
}

const ViewLoadingFallback: React.FC = () => (
  <div className="flex-1 w-full min-h-[400px] flex flex-col items-center justify-center p-8 space-y-4 animate-fadeIn">
    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-indigo-600 p-0.5 animate-pulse shadow-lg shadow-cyan-500/20">
      <div className="w-full h-full bg-obsidian rounded-[14px] flex items-center justify-center">
        <span className="font-serif font-black text-cyan-300 text-lg">E</span>
      </div>
    </div>
    <div className="flex items-center gap-2 text-xs font-mono font-bold tracking-wider text-cyan-300 uppercase">
      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
      <span>Đang Khởi Tạo...</span>
    </div>
  </div>
);

function isAdminUrlPath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path === '/admin' || path.startsWith('/admin/') || hash === '#/admin';
}

const VALID_ACTIVE_TABS: ReadonlySet<ActiveTab> = new Set([
  'MENU',
  'PLAY',
  'DUEL',
  'BATTLE',
  'CAMPAIGN',
  'COLLECTION',
  'DECK',
  'SHOP',
  'CODEX',
  'TUTORIAL',
  'TEACHER',
  'TCG_MENU',
  'MOBA_MENU',
  'LIBRARY',
  'ROSTER',
  'SKILLS',
  'RANKED',
  'QUESTS',
  'MISSIONS',
  'EVENTS',
  'ECONOMY',
  'COSMETIC_SHOP',
  'ADMIN',
  'HANDBOOK',
  'DECK_V4',
]);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    isAdminUrlPath() ? 'ADMIN' : 'MENU',
  );
  const [missionsSubView, setMissionsSubView] = useState<MissionSubView>('QUESTS');
  const [systemMode, setSystemMode] = useState<'HOME' | 'TCG' | 'MOBA'>('HOME');
  const [showHeroShop, setShowHeroShop] = useState<boolean>(false);
  const [tcgAiLevel, setTcgAiLevel] = useState<AiLevel>('ADEPT');
  const [mobaGameMode, setMobaGameMode] = useState<'CASUAL_AI' | 'RANKED_AI' | 'RANKED_PVP'>(
    'CASUAL_AI',
  );
  const [mobaFormat, setMobaFormat] = useState<'SOLO_AI_3V3' | 'SOLO_AI_5V5'>('SOLO_AI_5V5');
  const [mobaDifficulty, setMobaDifficulty] = useState<BotDifficulty>('STANDARD');
  const [duelDeckOverride, setDuelDeckOverride] = useState<{ mainDeck: string[]; extraDeck: string[] } | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => GameStorage.loadProfile());
  const [settings, setSettings] = useState<UserSettings>(() => GameStorage.loadSettings());

  // Rust Backend Auth & Realtime Inbox State
  const [rustUser, setRustUser] = useState<PublicUser | null>(() =>
    rustApiClient.getCachedUser(),
  );
  const [unreadInboxCount, setUnreadInboxCount] = useState<number>(0);

  // Battle Guard & Auto-Reconnect Snapshot State
  const [activeMatchLocked, setActiveMatchLocked] = useState<boolean>(false);
  const [pendingSnapshot, setPendingSnapshot] = useState<ActiveMatchSnapshot | null>(null);
  const [resumingSnapshot, setResumingSnapshot] = useState<ActiveMatchSnapshot | null>(null);

  // Global Realtime Server Broadcast Banner
  const [broadcastBanner, setBroadcastBanner] = useState<BroadcastBannerPayload | null>(null);

  // Modals State
  const [showUnifiedResources, setShowUnifiedResources] = useState<boolean>(false);
  const [unifiedResourceTab, setUnifiedResourceTab] = useState<UnifiedResourceTab>('REACTIONS');
  const [showSpotlightTour, setShowSpotlightTour] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showAudioVfxModal, setShowAudioVfxModal] = useState<boolean>(false);
  const [showControlsModal, setShowControlsModal] = useState<boolean>(false);
  const [controlsInitialTab, setControlsInitialTab] = useState<'DESKTOP' | 'MOBILE_HUD'>('DESKTOP');
  const [showReplayModal, setShowReplayModal] = useState<boolean>(false);
  const [initialReplayId, setInitialReplayId] = useState<string | undefined>(undefined);
  const [showMultiplayerLobby, setShowMultiplayerLobby] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showInboxModal, setShowInboxModal] = useState<boolean>(false);
  const [inboxInitialTab, setInboxInitialTab] = useState<'inbox' | 'giftcode'>('inbox');
  const [showPlayableTutorial, setShowPlayableTutorial] = useState<boolean>(false);
  const [showDailyLogin, setShowDailyLogin] = useState<boolean>(false);
  const [activeDebrief, setActiveDebrief] = useState<BattleDebriefData | null>(null);
  const [activeMobaDebrief, setActiveMobaDebrief] = useState<MobaMatchDebrief | null>(null);
  const [currentCampaignStage, setCurrentCampaignStage] = useState<CampaignStage | null>(null);
  const [mobaMatchKey, setMobaMatchKey] = useState<number>(0);
  const [duelMatchKey, setDuelMatchKey] = useState<number>(0);

  const isInActiveMatch =
    (activeTab === 'BATTLE' || activeTab === 'DUEL') && activeMatchLocked ||
    activeTab === 'BATTLE' ||
    activeTab === 'DUEL';

  // Ensure Battle Guard lock is always released when outside match tabs
  useEffect(() => {
    if (activeTab !== 'BATTLE' && activeTab !== 'DUEL' && activeMatchLocked) {
      setActiveMatchLocked(false);
    }
  }, [activeTab, activeMatchLocked]);

  // Non-Blocking Boot Sequence: Theme, WASM, Healthz, JWT me(), WS, Broadcast Banner & Match Snapshot Check
  useEffect(() => {
    let alive = true;

    restorePersistedTheme();
    void initWasm().catch(() => {});
    void rustApiClient.checkHealth().catch(() => {});

    // Check BattleGuard for an unfinished match snapshot (F5 / network drop recovery)
    void loadActiveMatchSnapshotAsync().then((snap) => {
      if (alive && snap && !isAdminUrlPath()) {
        setPendingSnapshot(snap);
      }
    });

    const unsubUser = rustApiClient.subscribeUser((user) => {
      if (!alive) return;
      setRustUser(user);
      if (user) {
        restorePersistedTheme(user.equipped?.theme, user.owned_items);
      }
    });

    const unsubInbox = wsClient.on('INBOX_NOTIFICATION', () => {
      if (!alive) return;
      setUnreadInboxCount((prev) => prev + 1);
      soundManagerV4.playSfx('coin_drop', 0.45);
    });

    // Hydrate currently active server Broadcast Banner on startup
    void rustApiClient
      .getActiveBroadcast()
      .then((res) => {
        if (!alive || !res.active || !res.banner) return;
        const b = res.banner;
        setBroadcastBanner({
          id: b.id,
          message: b.message,
          severity:
            b.severity === 'warning' || b.severity === 'maintenance' || b.severity === 'event'
              ? b.severity
              : 'info',
          sender: b.created_by || 'Ban Quản Trị ELEMENTA',
          timestamp: b.created_at,
        });
      })
      .catch(() => {
        // Non-fatal if offline
      });

    // Listen to server-wide Broadcast Banner over WebSocket (strongly typed)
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
        timestamp: ev.created_at || new Date().toISOString(),
      });
    });

    const onLocalBroadcast = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!alive || !detail) return;
      if (detail.cleared) {
        setBroadcastBanner(null);
        return;
      }
      const msg = String(detail.message || '').trim();
      if (!msg) return;
      setBroadcastBanner({
        id: String(detail.id || Date.now()),
        message: msg,
        severity:
          detail.severity === 'warning' ||
          detail.severity === 'maintenance' ||
          detail.severity === 'event'
            ? detail.severity
            : 'info',
        sender: typeof detail.sender === 'string' ? detail.sender : 'Ban Quản Trị ELEMENTA',
        timestamp: typeof detail.timestamp === 'string' ? detail.timestamp : new Date().toISOString(),
      });
    };
    window.addEventListener('elementa:broadcast_banner', onLocalBroadcast);

    const token = rustApiClient.getToken();
    if (token) {
      wsClient.connect(token);
      void rustApiClient
        .me()
        .then(async (res) => {
          if (!alive) return;
          setRustUser(res.user);
          restorePersistedTheme(res.user.equipped?.theme, res.user.owned_items);
          try {
            const inbox = await rustApiClient.getInbox();
            if (alive) setUnreadInboxCount(inbox.unclaimed_count);
          } catch {
            // Non-fatal if offline
          }
          // Restore active server match snapshot if none found locally
          try {
            const serverSnap = await rustApiClient.getMatchSnapshot();
            if (alive && serverSnap.has_snapshot && serverSnap.snapshot) {
              const rec = serverSnap.snapshot;
              const modeUpper = rec.mode.toUpperCase() === 'MOBA' ? 'MOBA' : 'TCG';
              const meta = rec.metadata ?? {};
              const normalized: ActiveMatchSnapshot = {
                matchId: rec.match_id,
                mode: modeUpper,
                savedAt: Date.parse(rec.updated_at) || Date.now(),
                turnOrTime:
                  typeof meta.turn_or_time === 'string'
                    ? meta.turn_or_time
                    : modeUpper === 'TCG'
                      ? `Lượt ${rec.turn_or_tick}`
                      : `${rec.turn_or_tick}s`,
                playerSummary:
                  typeof meta.player_summary === 'string'
                    ? meta.player_summary
                    : res.user.display_name,
                opponentSummary:
                  typeof meta.opponent_summary === 'string'
                    ? meta.opponent_summary
                    : 'Đối thủ',
                serializedState:
                  rec.state && typeof rec.state === 'object'
                    ? (rec.state as Record<string, unknown>)
                    : {},
              };
              setPendingSnapshot((curr) => curr ?? normalized);
            }
          } catch {
            // Non-fatal
          }
        })
        .catch(() => {
          // Gracefully remain in offline / guest mode
        });
    }

    const onPopState = () => {
      if (isAdminUrlPath()) {
        setActiveTab('ADMIN');
      }
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      alive = false;
      unsubUser();
      unsubInbox();
      unsubBroadcast();
      window.removeEventListener('elementa:broadcast_banner', onLocalBroadcast);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  // Battle Guard browser beforeunload protection when inside an active match
  useEffect(() => {
    if (!isInActiveMatch) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isInActiveMatch]);

  // Adaptive Audio Context Switching based on active view
  useEffect(() => {
    try {
      if (activeTab === 'DUEL') adaptiveAudio.setContext('tcg_normal');
      else if (activeTab === 'BATTLE') adaptiveAudio.setContext('moba_normal');
      else if (activeTab === 'SHOP' || activeTab === 'COSMETIC_SHOP') adaptiveAudio.setContext('shop');
      else if (activeTab === 'CODEX' || activeTab === 'TUTORIAL' || activeTab === 'HANDBOOK') {
        adaptiveAudio.setContext('academy');
      } else {
        adaptiveAudio.setContext('lobby');
      }
    } catch {
      // Non-fatal before audio gesture unlock
    }
  }, [activeTab]);

  // Scroll to top smoothly on every tab change
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  // Sync settings with Sound Engines
  useEffect(() => {
    sound.setVolume(settings.volume);
    sound.setMute(settings.isMuted);
    soundManagerV4.setMuted(settings.isMuted);
  }, [settings]);

  // Escape key closes Audio/VFX quick modal cleanly
  useEffect(() => {
    if (!showAudioVfxModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAudioVfxModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAudioVfxModal]);

  // First-time visit auto-launch of Spotlight Tour (skip if directly opening /admin or recovering a match)
  useEffect(() => {
    const isFirstTime = !profile.tutorialCompleted && !isAdminUrlPath() && !pendingSnapshot;
    if (isFirstTime) {
      const tourTimer = setTimeout(() => {
        setShowSpotlightTour(true);
      }, 700);
      return () => clearTimeout(tourTimer);
    }
  }, [profile.tutorialCompleted, pendingSnapshot]);

  const updateProfile = useCallback((updater: (prev: PlayerProfile) => PlayerProfile) => {
    setProfile((prev) => {
      const next = updater(prev);
      GameStorage.saveProfile(next);
      return next;
    });
  }, []);

  const handleRustAuthChange = useCallback((user: PublicUser | null) => {
    setRustUser(user);
    if (user) {
      restorePersistedTheme(user.equipped?.theme, user.owned_items);
      const token = rustApiClient.getToken();
      if (token) wsClient.connect(token);
      void rustApiClient
        .getInbox()
        .then((res) => setUnreadInboxCount(res.unclaimed_count))
        .catch(() => {});
    } else {
      setUnreadInboxCount(0);
    }
  }, []);

  const handleOpenInbox = useCallback((tab: 'inbox' | 'giftcode' = 'inbox') => {
    setInboxInitialTab(tab);
    setShowInboxModal(true);
  }, []);

  const handleOpenControlsEditor = useCallback((tab?: 'DESKTOP' | 'MOBILE_HUD') => {
    const defaultTab =
      tab ??
      (typeof window !== 'undefined' && window.innerWidth < 768 ? 'MOBILE_HUD' : 'DESKTOP');
    setControlsInitialTab(defaultTab);
    setShowControlsModal(true);
  }, []);

  const handleOpenMatchReplay = useCallback((replayId?: string) => {
    setInitialReplayId(replayId);
    setShowReplayModal(true);
  }, []);

  const handleOpenMissionsSection = useCallback((section: MissionSubView) => {
    setMissionsSubView(section);
    setActiveTab('MISSIONS');
  }, []);

  const handleNavigate = useCallback(
    (target: string) => {
      const upper = target.trim().toUpperCase();
      if (upper === 'INBOX') {
        handleOpenInbox('inbox');
        return;
      }
      if (upper === 'GIFTCODE') {
        handleOpenInbox('giftcode');
        return;
      }
      if (upper === 'PLAYABLE_TUTORIAL') {
        setShowPlayableTutorial(true);
        return;
      }
      if (upper === 'CONTROLS') {
        handleOpenControlsEditor();
        return;
      }
      if (upper === 'REPLAY') {
        handleOpenMatchReplay();
        return;
      }
      if (VALID_ACTIVE_TABS.has(upper as ActiveTab)) {
        const nextTab = upper as ActiveTab;
        if (nextTab === 'TCG_MENU' || nextTab === 'DUEL') setSystemMode('TCG');
        else if (nextTab === 'MOBA_MENU' || nextTab === 'BATTLE') setSystemMode('MOBA');
        else if (nextTab === 'MENU') setSystemMode('HOME');
        setActiveTab(nextTab);
      }
    },
    [handleOpenInbox, handleOpenControlsEditor, handleOpenMatchReplay],
  );

  const handleResumeSnapshot = () => {
    if (!pendingSnapshot) return;
    sound.playUiClick();
    setResumingSnapshot(pendingSnapshot);
    setPendingSnapshot(null);
    if (pendingSnapshot.mode === 'MOBA') {
      setSystemMode('MOBA');
      setMobaMatchKey((k) => k + 1);
      setActiveTab('BATTLE');
    } else {
      setSystemMode('TCG');
      setDuelMatchKey((k) => k + 1);
      setActiveTab('DUEL');
    }
  };

  const handleDiscardSnapshot = () => {
    sound.playUiClick();
    clearActiveMatchSnapshot();
    setPendingSnapshot(null);
    setResumingSnapshot(null);
  };

  const handleSaveDuelDeck = (updatedDeck: DuelDeckConfig) => {
    updateProfile((prev) => ({
      ...prev,
      activeDuelDeck: updatedDeck,
    }));
  };

  const handleCampaignStageWon = (stageId: string, rewardCardId: string) => {
    updateProfile((prev) => {
      const currentCompleted = prev.completedCampaignStages || ['stage_1_acid_rain'];
      const nextCompleted = currentCompleted.includes(stageId)
        ? currentCompleted
        : [...currentCompleted, stageId];
      const nextCollection = { ...(prev.cardCollection || {}) };
      nextCollection[rewardCardId] = (nextCollection[rewardCardId] || 0) + 1;
      return {
        ...prev,
        completedCampaignStages: nextCompleted,
        cardCollection: nextCollection,
        knowledgeTokens: prev.knowledgeTokens + 200,
        elementalShards: (prev.elementalShards || 0) + 50,
        xp: prev.xp + 150,
      };
    });
  };

  const handleMobaMatchFinished = (debrief: MobaMatchDebrief) => {
    setActiveMatchLocked(false);
    setResumingSnapshot(null);
    clearActiveMatchSnapshot();

    updateProfile((prev) => {
      const nextXp = prev.xp + debrief.xpEarned;
      const nextTokens = prev.knowledgeTokens + debrief.knowledgeTokensEarned;
      const isWin = debrief.outcome === 'VICTORY';

      let updatedMobaRank = prev.mobaBotRank;
      if (mobaGameMode === 'RANKED_AI') {
        const curRank = prev.mobaBotRank || {
          tier: 'BRONZE',
          division: 4,
          mmr: 100,
          wins: 0,
          losses: 0,
        };
        const nextWins = curRank.wins + (isWin ? 1 : 0);
        const nextLosses = curRank.losses + (isWin ? 0 : 1);
        const nextMmr = Math.max(0, curRank.mmr + (isWin ? 25 : -15));
        const { tier, division } = rankedEngine.calculateTier(nextMmr);
        updatedMobaRank = {
          tier: tier.id,
          division,
          mmr: nextMmr,
          wins: nextWins,
          losses: nextLosses,
        };
      }

      const updatedSrsItems = [...prev.srsItems];
      if (debrief.chemicalTrapsEncountered && debrief.chemicalTrapsEncountered.length > 0) {
        for (const trap of debrief.chemicalTrapsEncountered) {
          const alreadyExists = updatedSrsItems.some(
            (i) => i.question.includes(trap.equation) || i.targetId === trap.reactionRule.id,
          );
          if (!alreadyExists) {
            const srsCard = SpacedRepetitionService.createItemFromMistake(
              trap.reactionRule.id,
              'REACTION',
              trap.reactionRule.name_vi,
              `Tại sao phản ứng sau không xảy ra trong điều kiện axit loãng thông thường: ${trap.equation}?`,
              `${trap.targetEntityId || 'Kim loại'} đứng sau H trong dãy điện hóa (E° > 0), không đẩy được H⁺ ra khỏi axit loãng.`,
              [
                `${trap.targetEntityId || 'Kim loại'} đứng sau H trong dãy điện hóa (E° > 0), không đẩy được H⁺ ra khỏi axit loãng.`,
                'Nhiệt độ chưa đạt điểm bắt cháy.',
                'Dung dịch thiếu chất xúc tác quang hóa.',
                'Thể tích dung môi quá nhỏ làm bão hòa nồng độ.',
              ],
              trap.pedagogicalNoteVI || trap.reactionRule.pedagogicalExplanation,
              3,
            );
            updatedSrsItems.push(srsCard);
          }
        }
      }

      return {
        ...prev,
        xp: nextXp,
        knowledgeTokens: nextTokens,
        mobaBotRank: updatedMobaRank,
        srsItems: updatedSrsItems,
        stats: {
          ...prev.stats,
          battlesPlayed: prev.stats.battlesPlayed + 1,
          battlesWon: isWin ? prev.stats.battlesWon + 1 : prev.stats.battlesWon,
          reactionsTriggered:
            prev.stats.reactionsTriggered + debrief.reactionsTriggered.length,
        },
      };
    });

    setActiveMobaDebrief(debrief);
  };

  const handleDuelFinished = (outcome: string) => {
    setActiveMatchLocked(false);
    setResumingSnapshot(null);
    clearActiveMatchSnapshot();

    const isWin = outcome === 'PLAYER_VICTORY';
    const rankedProfile = rankedEngine.getProfile();
    updateProfile((prev) => ({
      ...prev,
      tcgBotRank: {
        tier: rankedProfile.currentTierId,
        division: rankedProfile.division,
        mmr: rankedProfile.mmr,
        wins: rankedProfile.wins,
        losses: rankedProfile.losses,
      },
      stats: {
        ...prev.stats,
        battlesPlayed: prev.stats.battlesPlayed + 1,
        battlesWon: isWin ? prev.stats.battlesWon + 1 : prev.stats.battlesWon,
      },
    }));
  };

  const handleCompleteTutorial = () => {
    updateProfile((prev) => {
      if (prev.tutorialCompleted) return prev;
      return {
        ...prev,
        tutorialCompleted: true,
        knowledgeTokens: (prev.knowledgeTokens || 0) + 200,
        elementalShards: (prev.elementalShards || 0) + 50,
        xp: prev.xp + 150,
      };
    });
    setShowSpotlightTour(false);
  };

  const handleCompletePlayableTutorial = useCallback(
    (reward: { elc: number; packs: number }) => {
      updateProfile((prev) => ({
        ...prev,
        tutorialCompleted: true,
        knowledgeTokens: (prev.knowledgeTokens || 0) + reward.elc,
        xp: prev.xp + 150,
      }));
      soundManagerV4.playSfx('rank_up', 0.8);
    },
    [updateProfile],
  );

  const handleOpenUnifiedResources = (tab: UnifiedResourceTab = 'REACTIONS') => {
    sound.playUiClick();
    setUnifiedResourceTab(tab);
    setShowUnifiedResources(true);
  };

  return (
    <div
      className={`min-h-screen min-h-[100dvh] flex flex-col bg-obsidian text-ivory selection:bg-cyan-ion selection:text-obsidian overflow-x-clip ${
        isInActiveMatch ? 'safe-pb' : 'pb-16 md:pb-0'
      }`}
    >
      {/* Server-Wide Realtime Broadcast Banner */}
      {broadcastBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`w-full z-50 px-4 py-2.5 border-b text-xs sm:text-sm font-bold flex items-center justify-between gap-3 animate-slideDown ${
            broadcastBanner.severity === 'warning' || broadcastBanner.severity === 'maintenance'
              ? 'bg-amber-950/95 border-amber-400/50 text-amber-100'
              : 'bg-gradient-to-r from-cyan-950/95 via-indigo-950/95 to-cyan-950/95 border-cyan-400/45 text-cyan-100'
          }`}
        >
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="w-4 h-4 text-amber-300 shrink-0 animate-pulse" />
              <span className="truncate sm:whitespace-normal">
                <strong className="text-amber-300 mr-1.5">[{broadcastBanner.sender || 'Thông Báo'}]:</strong>
                {broadcastBanner.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBroadcastBanner(null)}
              aria-label="Đóng thông báo máy chủ"
              className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Single-Tier Desktop Topbar + 5-Button Mobile Bottom Bar (Auto-hidden when isInActiveMatch) */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isInActiveMatch={isInActiveMatch}
        systemMode={systemMode}
        onNavigateHome={() => {
          setSystemMode('HOME');
          setActiveTab('MENU');
        }}
        onEnterTcg={() => {
          setSystemMode('TCG');
          setActiveTab('TCG_MENU');
        }}
        onEnterMoba={() => {
          setSystemMode('MOBA');
          setActiveTab('MOBA_MENU');
        }}
        onOpenMissionsSection={handleOpenMissionsSection}
        profile={profile}
        rustUser={rustUser}
        unreadInboxCount={unreadInboxCount}
        isMuted={settings.isMuted}
        toggleMute={() => {
          const nextMute = !settings.isMuted;
          setSettings((s) => ({ ...s, isMuted: nextMute }));
          GameStorage.saveSettings({ ...settings, isMuted: nextMute });
          soundManagerV4.setMuted(nextMute);
        }}
        openSettings={() => setShowSettings(true)}
        openTutorial={() => setShowSpotlightTour(true)}
        openUnifiedResources={handleOpenUnifiedResources}
        openMultiplayerLobby={() => setShowMultiplayerLobby(true)}
        openDailyLogin={() => setShowDailyLogin(true)}
        openInbox={handleOpenInbox}
        openAuth={() => setShowAuthModal(true)}
        openAudioVfx={() => setShowAudioVfxModal(true)}
        openControlsEditor={() => handleOpenControlsEditor()}
        openMatchReplay={() => handleOpenMatchReplay()}
        openPlayableTutorial={() => setShowPlayableTutorial(true)}
      />

      {/* Main Screen Views */}
      <main className="flex-1 w-full flex flex-col">
        {/* HOME HUB / LOBBY */}
        {activeTab === 'MENU' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <MainMenuTab
              profile={profile}
              setActiveTab={setActiveTab}
              onEnterTcg={() => {
                setSystemMode('TCG');
                setActiveTab('TCG_MENU');
              }}
              onEnterMoba={() => {
                setSystemMode('MOBA');
                setActiveTab('MOBA_MENU');
              }}
              onUpdateProfile={updateProfile}
              onOpenCompendium={() => handleOpenUnifiedResources('REACTIONS')}
              onOpenMultiplayerLobby={() => setShowMultiplayerLobby(true)}
              onOpenRookieAcademy={() => setShowPlayableTutorial(true)}
              onOpenMatchReplay={() => handleOpenMatchReplay()}
              onOpenControlsEditor={() => handleOpenControlsEditor()}
              onOpenMissionsSection={handleOpenMissionsSection}
            />
          </div>
        )}

        {/* PLAY HUB TAB: Unified Matchmaking & Mode Gateway */}
        {activeTab === 'PLAY' && (
          <div className="w-full flex-1 flex flex-col">
            <PlayHubTab
              profile={profile}
              onSelectMode={(mode, aiLevel) => {
                if (mode === 'TUTORIAL') setShowPlayableTutorial(true);
                else if (mode === 'CAMPAIGN') setActiveTab('CAMPAIGN');
                else if (mode === 'CASUAL_TCG') {
                  setDuelDeckOverride(null);
                  setTcgAiLevel(aiLevel || 'ADEPT');
                  setDuelMatchKey((k) => k + 1);
                  setActiveTab('DUEL');
                } else if (mode === 'RANKED_TCG') {
                  setDuelDeckOverride(null);
                  setTcgAiLevel('RANKED_AI');
                  setDuelMatchKey((k) => k + 1);
                  setActiveTab('DUEL');
                } else if (mode === 'MOBA') {
                  setMobaGameMode('CASUAL_AI');
                  setMobaFormat('SOLO_AI_5V5');
                  setMobaDifficulty('STANDARD');
                  setMobaMatchKey((k) => k + 1);
                  setActiveTab('BATTLE');
                } else {
                  setActiveTab('CODEX');
                }
              }}
              onLaunchMatch={(cfg: PlayLaunchConfig) => {
                if (cfg.game === 'MOBA') {
                  setSystemMode('MOBA');
                  setMobaGameMode(cfg.matchType === 'RANKED_PVP' ? 'RANKED_PVP' : 'CASUAL_AI');
                  setMobaFormat(cfg.mobaMode ?? 'SOLO_AI_5V5');
                  setMobaDifficulty(cfg.mobaDifficulty ?? 'STANDARD');
                  setResumingSnapshot(null);
                  if (cfg.matchType === 'CASUAL_ROOM' && !cfg.autoBotFill) {
                    setShowMultiplayerLobby(true);
                  } else {
                    setMobaMatchKey((k) => k + 1);
                    setActiveTab('BATTLE');
                  }
                } else {
                  setSystemMode('TCG');
                  const chosenDeck = cfg.deckId
                    ? ARCHETYPE_DECKS.find((d) => d.id === cfg.deckId)
                    : undefined;
                  setDuelDeckOverride(
                    chosenDeck
                      ? { mainDeck: chosenDeck.mainDeck, extraDeck: chosenDeck.extraDeck }
                      : null,
                  );
                  setTcgAiLevel(
                    cfg.matchType === 'RANKED_PVP' ? 'RANKED_AI' : (cfg.aiLevel ?? 'ADEPT'),
                  );
                  setResumingSnapshot(null);
                  if (cfg.matchType === 'CASUAL_ROOM' && !cfg.autoBotFill) {
                    setShowMultiplayerLobby(true);
                  } else {
                    setDuelMatchKey((k) => k + 1);
                    setActiveTab('DUEL');
                  }
                }
              }}
              onOpenTutorial={() => setShowPlayableTutorial(true)}
              onOpenReplay={() => handleOpenMatchReplay()}
              onOpenMultiplayerLobby={() => setShowMultiplayerLobby(true)}
              onBackToMenu={() => setActiveTab('MENU')}
            />
          </div>
        )}

        {/* TCG_MENU TAB: Unified ELEMENTA TCG Lobby */}
        {activeTab === 'TCG_MENU' && (
          <div className="w-full flex-1 flex flex-col">
            <TcgMainMenu
              profile={profile}
              onSelectSection={(sec) => {
                if (sec === 'SHOP') setActiveTab('SHOP');
                else if (sec === 'LIBRARY') setActiveTab('LIBRARY');
                else if (sec === 'COLLECTION') setActiveTab('COLLECTION');
                else if (sec === 'DECK') setActiveTab('DECK');
                else if (sec === 'CAMPAIGN') setActiveTab('CAMPAIGN');
                else if (sec === 'RANKED') setActiveTab('RANKED');
                else if (sec === 'QUESTS') handleOpenMissionsSection('QUESTS');
                else if (sec === 'SETTINGS') setShowSettings(true);
                else if (sec === 'HOME') {
                  setSystemMode('HOME');
                  setActiveTab('MENU');
                }
              }}
              onLaunchCasualBot={(diff) => {
                setTcgAiLevel(diff || 'ADEPT');
                setDuelMatchKey((k) => k + 1);
                setActiveTab('DUEL');
              }}
              onLaunchRankedAi={() => {
                setTcgAiLevel('RANKED_AI');
                setDuelMatchKey((k) => k + 1);
                setActiveTab('DUEL');
              }}
              onLaunchCampaign={() => setActiveTab('CAMPAIGN')}
              onOpenMultiplayerLobby={() => setShowMultiplayerLobby(true)}
              onReturnHome={() => {
                setSystemMode('HOME');
                setActiveTab('MENU');
              }}
              onOpenSettings={() => setShowSettings(true)}
            />
          </div>
        )}

        {/* MOBA_MENU TAB: Unified ELEMENTA MOBA Lobby */}
        {activeTab === 'MOBA_MENU' && (
          <div className="w-full flex-1 flex flex-col">
            <MobaMainMenu
              profile={profile}
              onSelectSection={(sec) => {
                if (sec === 'HERO_SHOP' || sec === 'ROSTER' || sec === 'SKILLS')
                  setShowHeroShop(true);
                else if (sec === 'RANKED') setActiveTab('RANKED');
                else if (sec === 'QUESTS') handleOpenMissionsSection('QUESTS');
                else if (sec === 'SETTINGS') setShowSettings(true);
                else if (sec === 'HOME') {
                  setSystemMode('HOME');
                  setActiveTab('MENU');
                }
              }}
              onLaunchCasualBot={() => {
                setMobaGameMode('CASUAL_AI');
                setMobaMatchKey((k) => k + 1);
                setActiveTab('BATTLE');
              }}
              onLaunchRankedAi={() => {
                setMobaGameMode('RANKED_AI');
                setMobaMatchKey((k) => k + 1);
                setActiveTab('BATTLE');
              }}
              onLaunchPvpQueue={() => {
                setMobaGameMode('RANKED_PVP');
                setShowMultiplayerLobby(true);
              }}
              onOpenHeroShop={() => setShowHeroShop(true)}
              onReturnHome={() => {
                setSystemMode('HOME');
                setActiveTab('MENU');
              }}
              onOpenSettings={() => setShowSettings(true)}
            />
          </div>
        )}

        {/* BATTLE TAB: Unified 60 FPS MOBA Arena (Only mounted when active so Battle Guard never locks Lobby) */}
        {activeTab === 'BATTLE' && (
          <div className="w-full flex-1 flex flex-col">
            <MobaArenaTab
              key={`moba-arena-${mobaMatchKey}`}
              onMatchFinished={handleMobaMatchFinished}
              openTutorial={() => setShowPlayableTutorial(true)}
              settings={settings}
              onUpdateSettings={(newSettings) => {
                setSettings(newSettings);
                GameStorage.saveSettings(newSettings);
              }}
              onRestartMatch={() => {
                setResumingSnapshot(null);
                setMobaMatchKey((k) => k + 1);
              }}
              unlockedHeroIds={profile.unlockedHeroes}
              onOpenShop={() => setShowHeroShop(true)}
              initialMode={mobaFormat}
              initialDifficulty={mobaDifficulty}
              isActiveView={activeTab === 'BATTLE'}
              onMatchStateChange={(active) => setActiveMatchLocked(active)}
              resumeSnapshot={resumingSnapshot?.mode === 'MOBA' ? resumingSnapshot : null}
              onOpenControls={() => handleOpenControlsEditor()}
              onOpenReplay={(replayId) => handleOpenMatchReplay(replayId)}
            />
          </div>
        )}

        {/* DUEL TAB: Unified ELEMENTA TCG Arena (8000 LP, only mounted when active so Battle Guard never locks Lobby) */}
        {activeTab === 'DUEL' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalDuelArenaTab
              key={`tactical-duel-${duelMatchKey}`}
              playerMainDeckIds={duelDeckOverride?.mainDeck ?? profile.activeDuelDeck?.mainDeck ?? []}
              playerExtraDeckIds={duelDeckOverride?.extraDeck ?? profile.activeDuelDeck?.extraDeck ?? []}
              initialAiLevel={tcgAiLevel}
              campaignStage={currentCampaignStage}
              onCampaignStageWon={handleCampaignStageWon}
              onDuelFinished={handleDuelFinished}
              onExitCampaignDuel={() => {
                setActiveMatchLocked(false);
                clearActiveMatchSnapshot();
                setCurrentCampaignStage(null);
                setActiveTab('CAMPAIGN');
              }}
              openTutorial={() => setShowPlayableTutorial(true)}
              onOpenDeckBuilder={() => {
                setActiveMatchLocked(false);
                setActiveTab('DECK');
              }}
              onGoToSrs={() => handleOpenUnifiedResources('SRS')}
              onReturnToLobby={() => {
                setActiveMatchLocked(false);
                setResumingSnapshot(null);
                clearActiveMatchSnapshot();
                if (systemMode === 'TCG') setActiveTab('TCG_MENU');
                else setActiveTab('MENU');
              }}
              isActiveView={activeTab === 'DUEL'}
              onMatchStateChange={(active) => setActiveMatchLocked(active)}
              resumeSnapshot={resumingSnapshot?.mode === 'TCG' ? resumingSnapshot : null}
              onOpenControls={() => handleOpenControlsEditor()}
              onOpenReplay={(replayId) => handleOpenMatchReplay(replayId)}
            />
          </div>
        )}

        {/* LIBRARY TAB: All Playable Cards Catalog */}
        {activeTab === 'LIBRARY' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalCollectionTab
              profile={profile}
              initialViewMode="FULL_LIBRARY"
              onNavigateToShop={() => setActiveTab('SHOP')}
              onNavigateToDeck={() => setActiveTab('DECK')}
              onReturnToTcgMenu={() => setActiveTab('TCG_MENU')}
              onOpenControls={() => handleOpenControlsEditor()}
            />
          </div>
        )}

        {/* COLLECTION TAB: Standalone TCG Collection */}
        {activeTab === 'COLLECTION' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalCollectionTab
              profile={profile}
              initialViewMode="COLLECTION_OWNED"
              onNavigateToShop={() => setActiveTab('SHOP')}
              onNavigateToDeck={() => setActiveTab('DECK')}
              onReturnToTcgMenu={() => setActiveTab('TCG_MENU')}
              onOpenControls={() => handleOpenControlsEditor()}
            />
          </div>
        )}

        {/* RANKED TAB: TCG & MOBA Rankings */}
        {activeTab === 'RANKED' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1 space-y-6 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif font-black text-2xl text-white">
                  BẢNG XẾP HẠNG &amp; LỊCH SỬ THI ĐẤU
                </h2>
                <p className="text-xs text-slate-400">
                  Theo dõi thứ hạng TCG &amp; MOBA và xem lại các trận đấu đã lưu
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (systemMode === 'TCG') setActiveTab('TCG_MENU');
                  else if (systemMode === 'MOBA') setActiveTab('MOBA_MENU');
                  else setActiveTab('MENU');
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400/50 text-xs font-bold text-slate-200 transition"
              >
                ← Quay Lại
              </button>
            </div>
            <RankedDashboardSection
              onStartRankedDuel={() => {
                setTcgAiLevel('RANKED_AI');
                setDuelMatchKey((k) => k + 1);
                setActiveTab('DUEL');
              }}
              onOpenReplay={() => handleOpenMatchReplay()}
            />
          </div>
        )}

        {/* MISSIONS, SEASON PASS, CHECK-IN & EVENTS UNIFIED HUB */}
        {(activeTab === 'MISSIONS' || activeTab === 'QUESTS') && (
          <div className="w-full flex-1 flex flex-col">
            <MissionsTab
              profile={profile}
              updateProfile={updateProfile}
              initialView={missionsSubView}
              onNavigateTab={(tab) => setActiveTab(tab as ActiveTab)}
              onOpenDailyLogin={() => setShowDailyLogin(true)}
            />
          </div>
        )}

        {/* EVENTS TAB */}
        {activeTab === 'EVENTS' && (
          <div className="w-full flex-1 flex flex-col">
            <EventsTab
              profile={profile}
              updateProfile={updateProfile}
              onNavigateTab={(tab) => setActiveTab(tab as ActiveTab)}
              onOpenDailyLogin={() => setShowDailyLogin(true)}
            />
          </div>
        )}

        {/* DECK BUILDER TAB */}
        {activeTab === 'DECK' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalDeckBuilderTab profile={profile} onSaveDeck={handleSaveDuelDeck} />
          </div>
        )}

        {/* BOOSTER PACK SHOP TAB */}
        {activeTab === 'SHOP' && (
          <div className="w-full flex-1 flex flex-col">
            <BoosterShopTab profile={profile} onUpdateProfile={updateProfile} />
          </div>
        )}

        {/* INTERACTIVE 118-ELEMENT PERIODIC CODEX TAB */}
        {activeTab === 'CODEX' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <Suspense fallback={<ViewLoadingFallback />}>
              <PeriodicCodexTab
                profile={profile}
                onUpdateProfile={updateProfile}
                unlockedElementZ={rustUser?.unlocked_elements}
                onNavigateTab={handleNavigate}
              />
            </Suspense>
          </div>
        )}

        {/* TUTORIAL TAB */}
        {activeTab === 'TUTORIAL' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <TutorialLabTab
              onStartMobaMatch={() => setActiveTab('BATTLE')}
              onStartTcgDuel={() => setActiveTab('DUEL')}
              tutorialCompleted={profile.tutorialCompleted}
              onCompleteTutorial={handleCompleteTutorial}
            />
          </div>
        )}

        {/* CAMPAIGN TAB */}
        {activeTab === 'CAMPAIGN' && (
          <div className="w-full flex-1 flex flex-col">
            <CampaignStoryTab
              completedStageIds={profile.completedCampaignStages || ['stage_1_acid_rain']}
              onStartStageDuel={(stage) => {
                sound.playUiClick();
                setCurrentCampaignStage(stage);
                setActiveTab('DUEL');
              }}
            />
          </div>
        )}

        {/* TEACHER DASHBOARD TAB */}
        {activeTab === 'TEACHER' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <Suspense fallback={<ViewLoadingFallback />}>
              <TeacherDashboardTab profile={profile} />
            </Suspense>
          </div>
        )}

        {/* ECONOMY HUB TAB */}
        {activeTab === 'ECONOMY' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <EconomyHubTab
                user={rustUser}
                onUserChange={setRustUser}
                onNavigate={handleNavigate}
                onOpenShop={() => setActiveTab('COSMETIC_SHOP')}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            </Suspense>
          </div>
        )}

        {/* UNIFIED COSMETIC SHOP & UI CUSTOMIZATION TAB */}
        {activeTab === 'COSMETIC_SHOP' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <CosmeticShopV4Tab
                user={rustUser}
                onUserChange={setRustUser}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            </Suspense>
          </div>
        )}

        {/* PRODUCTION ADMIN MANAGEMENT SUITE (/admin) */}
        {activeTab === 'ADMIN' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <AdminConsoleTab
                user={rustUser}
                onUserChange={setRustUser}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            </Suspense>
          </div>
        )}

        {/* TACTICAL HANDBOOK TAB */}
        {activeTab === 'HANDBOOK' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <HandbookV4Tab
                onStartTutorial={() => setShowPlayableTutorial(true)}
                onNavigate={handleNavigate}
              />
            </Suspense>
          </div>
        )}

        {/* DECK & ATOM DUST CRAFTING TAB */}
        {activeTab === 'DECK_V4' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <DeckCraftV4Tab onNavigate={handleNavigate} />
            </Suspense>
          </div>
        )}
      </main>

      {/* Commercial 3-Column Footer + 4 Info Modals + Floating `Tiện ích` Drawer (Auto-hidden in match) */}
      <Footer
        hidden={isInActiveMatch}
        onOpenRookieGuide={() => setShowPlayableTutorial(true)}
        onOpenAudioVfx={() => setShowAudioVfxModal(true)}
        onOpenControlsEditor={() => handleOpenControlsEditor()}
        onNavigateCodex={() => setActiveTab('CODEX')}
      />

      {/* ======================== AUTO-RECONNECT MATCH SNAPSHOT MODAL ======================== */}
      {pendingSnapshot && !isInActiveMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Khôi phục trận đấu đang diễn ra"
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-400/45 bg-gradient-to-b from-[#162036] to-[#0B0F19] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                <RotateCcw className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-mono font-bold">
                  <AlertTriangle className="w-3 h-3" /> BẢO VỆ TRẬN ĐẤU
                </span>
                <h2 className="text-lg font-extrabold text-white">
                  Phát Hiện Trận {pendingSnapshot.mode} Chưa Kết Thúc
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Trạng thái trận đấu đã được lưu tự động để bảo vệ tiến trình của bạn.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0B0F19]/90 p-3.5 space-y-1.5 text-xs font-mono">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500">Chế độ:</span>
                <strong className="text-cyan-300">ELEMENTA {pendingSnapshot.mode}</strong>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500">Tiến trình:</span>
                <strong className="text-white">{pendingSnapshot.turnOrTime}</strong>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500">Bạn:</span>
                <strong className="text-emerald-300 truncate max-w-[190px]">
                  {pendingSnapshot.playerSummary}
                </strong>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500">Đối thủ:</span>
                <strong className="text-rose-300 truncate max-w-[190px]">
                  {pendingSnapshot.opponentSummary}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleResumeSnapshot}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg hover:brightness-110 transition"
              >
                <Play className="w-4 h-4" />
                <span>Kết Nối Lại Ngay</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardSnapshot}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-rose-200 hover:border-rose-500/40 font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>Bỏ Qua Trận Cũ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== MODALS & OVERLAYS ======================== */}
      {showSpotlightTour && !isInActiveMatch && !pendingSnapshot && (
        <SpotlightTour
          isOpen={showSpotlightTour}
          onClose={() => setShowSpotlightTour(false)}
          onComplete={handleCompleteTutorial}
        />
      )}

      {showUnifiedResources && (
        <Suspense fallback={null}>
          <UnifiedResourcesModal
            isOpen={showUnifiedResources}
            onClose={() => setShowUnifiedResources(false)}
            initialTab={unifiedResourceTab}
            profile={profile}
            onUpdateProfile={updateProfile}
          />
        </Suspense>
      )}

      {activeMobaDebrief && (
        <MobaDebriefModal
          debrief={activeMobaDebrief}
          onClose={() => setActiveMobaDebrief(null)}
          onRematch={() => {
            setActiveMobaDebrief(null);
            setMobaMatchKey((k) => k + 1);
            setActiveTab('BATTLE');
          }}
          onGoToSrs={() => {
            setActiveMobaDebrief(null);
            handleOpenUnifiedResources('SRS');
          }}
        />
      )}

      {activeDebrief && (
        <DebriefModal
          debrief={activeDebrief}
          onClose={() => setActiveDebrief(null)}
          onPlayAgain={() => {
            setActiveDebrief(null);
            setDuelMatchKey((k) => k + 1);
            setActiveTab('DUEL');
          }}
          onGoToSrs={() => {
            setActiveDebrief(null);
            handleOpenUnifiedResources('SRS');
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          profile={profile}
          onUpdateSettings={(s) => {
            setSettings(s);
            GameStorage.saveSettings(s);
          }}
          onUpdateProfile={(p) => {
            setProfile(p);
            GameStorage.saveProfile(p);
          }}
          onOpenControlsEditor={() => handleOpenControlsEditor()}
          onOpenAudioVfx={() => setShowAudioVfxModal(true)}
          onClose={() => setShowSettings(false)}
        />
      )}

      <ControlsEditorModal
        isOpen={showControlsModal}
        onClose={() => setShowControlsModal(false)}
        initialTab={controlsInitialTab}
      />

      <MatchReplayModal
        isOpen={showReplayModal}
        onClose={() => setShowReplayModal(false)}
        initialReplayId={initialReplayId}
      />

      {showMultiplayerLobby && (
        <OnlineMultiplayerLobbyModal
          isOpen={showMultiplayerLobby}
          onClose={() => setShowMultiplayerLobby(false)}
          onStartOnlineMatch={(room) => {
            setShowMultiplayerLobby(false);
            setActiveTab(room.mode === 'MOBA' ? 'BATTLE' : 'DUEL');
          }}
          mode="TCG"
        />
      )}

      <MobaHeroShopModal
        isOpen={showHeroShop}
        onClose={() => setShowHeroShop(false)}
        profile={profile}
        onUpdateProfile={updateProfile}
      />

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
            onAuthChange={handleRustAuthChange}
            onOpenShop={() => {
              setShowAuthModal(false);
              setActiveTab('COSMETIC_SHOP');
            }}
            onOpenAdmin={() => {
              setShowAuthModal(false);
              setActiveTab('ADMIN');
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
            onUserChange={setRustUser}
            onUnreadCountChange={setUnreadInboxCount}
          />
        </Suspense>
      )}

      {showPlayableTutorial && (
        <Suspense fallback={null}>
          <PlayableTutorialModal
            isOpen={showPlayableTutorial}
            onClose={() => setShowPlayableTutorial(false)}
            onComplete={handleCompletePlayableTutorial}
          />
        </Suspense>
      )}

      {/* Audio Mixer & 3D Graphics Quality Modal */}
      {showAudioVfxModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="audio-vfx-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 overflow-y-auto"
          onClick={() => setShowAudioVfxModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0D1424] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-fuchsia-400" />
                <h2
                  id="audio-vfx-modal-title"
                  className="text-sm font-black uppercase tracking-wide text-white"
                >
                  Âm Thanh &amp; Đồ Họa 3D
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAudioVfxModal(false)}
                aria-label="Đóng cài đặt âm thanh và đồ họa"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4 max-h-[80vh] overflow-y-auto">
              <Suspense fallback={<ViewLoadingFallback />}>
                <AudioVfxSettingsPanel compact ownedItems={rustUser?.owned_items} />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
