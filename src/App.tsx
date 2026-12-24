// src/App.tsx
import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { MainMenuTab } from './components/MainMenuTab';
import { MobaArenaTab } from './components/moba/MobaArenaTab';
import { MobaDebriefModal } from './components/moba/MobaDebriefModal';
import { TutorialLabTab } from './components/TutorialLabTab';
import type { UnifiedResourceTab } from './components/resources/UnifiedResourcesModal';
import { SpotlightTour } from './components/onboarding/SpotlightTour';
import { DebriefModal } from './components/DebriefModal';
import { SettingsModal } from './components/SettingsModal';
import { OnlineMultiplayerLobbyModal } from './components/duel/OnlineMultiplayerLobbyModal';
import { JudgeDemoModal } from './components/JudgeDemoModal';
import { FirebaseAuthModal } from './components/auth/FirebaseAuthModal';

import { TacticalDuelArenaTab } from './components/duel/TacticalDuelArenaTab';
import { TacticalCollectionTab } from './components/collection/TacticalCollectionTab';
import { TacticalDeckBuilderTab } from './components/deck/TacticalDeckBuilderTab';
import { BoosterShopTab } from './components/shop/BoosterShopTab';
import { CampaignStoryTab, CampaignStage } from './components/campaign/CampaignStoryTab';
import { TcgMainMenu } from './components/tcg/TcgMainMenu';
import { MobaMainMenu } from './components/moba/MobaMainMenu';
import { MobaHeroShopModal } from './components/moba/MobaHeroShopModal';
import { RankedDashboardSection } from './components/ranked/RankedDashboardSection';
import { PlayHubTab } from './components/play/PlayHubTab';
import { MissionsTab } from './components/missions/MissionsTab';
import { EventsTab } from './components/events/EventsTab';
import { DailyLoginModal } from './components/rewards/DailyLoginModal';
import { rankedEngine } from './domain/rankedSystem';
import { AiLevel } from './domain/duelEngine';

import { SpacedRepetitionService } from './domain/spacedRepetition';
import { PlayerProfile, CreativeSkillSubmission, DuelDeckConfig } from './domain/types';
import { GameStorage, UserSettings } from './storage/localStore';
import { BattleDebriefData } from './domain/battleEngine';
import { MobaMatchDebrief } from './game/types';
import { sound } from './audio/soundEngine';
import { registerCustomCards, PLAYABLE_CARDS } from './data/playableCardsData';
import { convertSubmissionToPlayableCard } from './domain/aiGuardrails';

// ELEMENTA v4.0 / v4.5 Core Services, WASM & Living Theme/Audio
import { rustApiClient, type PublicUser } from './services/rustApiClient';
import { wsClient } from './services/wsClient';
import { initWasm } from './services/wasmBridge';
import { restorePersistedTheme } from './vfx/themeRegistry';
import { soundManagerV4 } from './vfx/soundManagerV4';

import {
  Settings,
  Calculator,
  HelpCircle,
  Globe2,
  BookMarked,
  Sliders,
  X,
  Wand2,
} from 'lucide-react';

// Code-split heavy visualizer, analytical, and v4.0/v4.5 tabs for fast startup
const PeriodicCodexTab = React.lazy(() =>
  import('./components/PeriodicCodexTab').then((m) => ({ default: m.PeriodicCodexTab })),
);
const CreativeWorkshopTab = React.lazy(() =>
  import('./components/CreativeWorkshopTab').then((m) => ({ default: m.CreativeWorkshopTab })),
);
const TeacherDashboardTab = React.lazy(() =>
  import('./components/TeacherDashboardTab').then((m) => ({ default: m.TeacherDashboardTab })),
);
const UnifiedResourcesModal = React.lazy(() =>
  import('./components/resources/UnifiedResourcesModal').then((m) => ({
    default: m.UnifiedResourcesModal,
  })),
);

// Lazy-loaded ELEMENTA v4.0 / v4.5 Tabs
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
const LabTowerV4Tab = React.lazy(() =>
  import('./components/v4/LabTowerV4Tab').then((m) => ({ default: m.LabTowerV4Tab })),
);
const DeckCraftV4Tab = React.lazy(() =>
  import('./components/v4/DeckCraftV4Tab').then((m) => ({ default: m.DeckCraftV4Tab })),
);
const YuGiOhDuelV4Tab = React.lazy(() =>
  import('./components/v4/YuGiOhDuelV4Tab').then((m) => ({ default: m.YuGiOhDuelV4Tab })),
);
const SkillForgeLoadoutTab = React.lazy(() =>
  import('./components/v4/SkillForgeLoadoutTab').then((m) => ({
    default: m.SkillForgeLoadoutTab,
  })),
);
const ProMobaV4Tab = React.lazy(() =>
  import('./components/v4/ProMobaV4Tab').then((m) => ({ default: m.ProMobaV4Tab })),
);

// Lazy-loaded ELEMENTA v4.0 / v4.5 Modals & Settings Panel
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
const HeroForgeAiModal = React.lazy(() =>
  import('./components/v4/HeroForgeAiModal').then((m) => ({ default: m.HeroForgeAiModal })),
);
const AudioVfxSettingsPanel = React.lazy(() =>
  import('./components/v4/AudioVfxSettingsPanel').then((m) => ({
    default: m.AudioVfxSettingsPanel,
  })),
);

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
  'WORKSHOP',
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
  'TOWER',
  'DECK_V4',
  'YUGIOH_DUEL',
  'SKILL_FORGE',
  'PRO_MOBA',
]);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    isAdminUrlPath() ? 'ADMIN' : 'MENU',
  );
  const [systemMode, setSystemMode] = useState<'HOME' | 'TCG' | 'MOBA'>('HOME');
  const [showHeroShop, setShowHeroShop] = useState<boolean>(false);
  const [tcgAiLevel, setTcgAiLevel] = useState<AiLevel>('ADEPT');
  const [mobaGameMode, setMobaGameMode] = useState<'CASUAL_AI' | 'RANKED_AI' | 'RANKED_PVP'>(
    'CASUAL_AI',
  );
  const [profile, setProfile] = useState<PlayerProfile>(() => GameStorage.loadProfile());
  const [savedSkills, setSavedSkills] = useState<CreativeSkillSubmission[]>(() =>
    GameStorage.loadSkills(),
  );
  const [settings, setSettings] = useState<UserSettings>(() => GameStorage.loadSettings());

  // ELEMENTA v4.0 / v4.5 Rust Auth & Realtime Inbox State
  const [rustUser, setRustUser] = useState<PublicUser | null>(() =>
    rustApiClient.getCachedUser(),
  );
  const [unreadInboxCount, setUnreadInboxCount] = useState<number>(0);

  // Unified & v4 Modals state
  const [showUnifiedResources, setShowUnifiedResources] = useState<boolean>(false);
  const [unifiedResourceTab, setUnifiedResourceTab] = useState<UnifiedResourceTab>('REACTIONS');
  const [showSpotlightTour, setShowSpotlightTour] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showAudioVfxModal, setShowAudioVfxModal] = useState<boolean>(false);
  const [showMultiplayerLobby, setShowMultiplayerLobby] = useState<boolean>(false);
  const [showJudgeDemo, setShowJudgeDemo] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showAuthV4, setShowAuthV4] = useState<boolean>(false);
  const [showInboxModal, setShowInboxModal] = useState<boolean>(false);
  const [inboxInitialTab, setInboxInitialTab] = useState<'inbox' | 'giftcode'>('inbox');
  const [showPlayableTutorial, setShowPlayableTutorial] = useState<boolean>(false);
  const [showHeroForge, setShowHeroForge] = useState<boolean>(false);
  const [showDailyLogin, setShowDailyLogin] = useState<boolean>(false);
  const [activeDebrief, setActiveDebrief] = useState<BattleDebriefData | null>(null);
  const [activeMobaDebrief, setActiveMobaDebrief] = useState<MobaMatchDebrief | null>(null);
  const [currentCampaignStage, setCurrentCampaignStage] = useState<CampaignStage | null>(null);
  const [mobaMatchKey, setMobaMatchKey] = useState<number>(0);
  const [duelMatchKey, setDuelMatchKey] = useState<number>(0);
  const [proMobaHeroId, setProMobaHeroId] = useState<string | undefined>(undefined);
  const [forgedMobaHero, setForgedMobaHero] = useState<unknown>(undefined);

  // v4.0/v4.5 Non-Blocking Boot Sequence: Theme, WASM, Healthz, JWT me(), WS & Inbox badge
  useEffect(() => {
    let alive = true;

    restorePersistedTheme();
    void initWasm().catch(() => {});
    void rustApiClient.checkHealth().catch(() => {});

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
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  // Scroll to top smoothly on every tab change
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  // Sync settings with both legacy Sound Engine and v4 SoundManager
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

  // Sync approved custom crafted cards with playable card registry
  useEffect(() => {
    const approved = savedSkills.filter(
      (s) => s.validation && s.validation.isScientificallyValid,
    );
    const customCards = approved.map(convertSubmissionToPlayableCard);
    registerCustomCards(customCards);
  }, [savedSkills]);

  // First-time visit auto-launch of Spotlight Tour (skip if directly opening /admin)
  useEffect(() => {
    const isFirstTime = !profile.tutorialCompleted && !isAdminUrlPath();
    if (isFirstTime) {
      const tourTimer = setTimeout(() => {
        setShowSpotlightTour(true);
      }, 700);
      return () => clearTimeout(tourTimer);
    }
  }, [profile.tutorialCompleted]);

  // Save profile to storage on change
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

  const handleV4Navigate = useCallback(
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
      if (upper === 'HERO_FORGE') {
        setShowHeroForge(true);
        return;
      }
      if (upper === 'PLAYABLE_TUTORIAL') {
        setShowPlayableTutorial(true);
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
    [handleOpenInbox],
  );

  const handleUnlockJudgeProfile = () => {
    updateProfile((prev) => {
      const judgeCollection: Record<string, number> = {};
      PLAYABLE_CARDS.forEach((card) => {
        judgeCollection[card.id] = 3;
      });
      return {
        ...prev,
        level: 50,
        xp: 99999,
        knowledgeTokens: 10000,
        elementalShards: 5000,
        unlockedElementZ: Array.from({ length: 118 }, (_, i) => i + 1),
        cardCollection: judgeCollection,
        battlesPlayed: 100,
        battlesWon: 95,
        reactionsTriggered: 250,
        tutorialCompleted: true,
      };
    });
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

      // Automatically synthesize CA-SRS flashcards from encountered cognitive traps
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

  const handleSaveCustomSkill = (submission: CreativeSkillSubmission) => {
    setSavedSkills((prev) => {
      const next = [...prev, submission];
      GameStorage.saveSkills(next);
      return next;
    });
    updateProfile((prev) => ({
      ...prev,
      knowledgeTokens: prev.knowledgeTokens + 50,
      xp: prev.xp + 25,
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

  const isInActiveMatch =
    activeTab === 'BATTLE' ||
    activeTab === 'DUEL' ||
    activeTab === 'YUGIOH_DUEL' ||
    activeTab === 'PRO_MOBA';

  return (
    <div
      className={`min-h-screen min-h-[100dvh] flex flex-col bg-obsidian text-ivory selection:bg-cyan-ion selection:text-obsidian overflow-x-clip ${
        isInActiveMatch ? 'safe-pb' : 'pb-16 md:pb-0'
      }`}
    >
      {/* Top Universal Navbar + Mobile Bottom Bar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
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
        openTutorial={() => setShowSpotlightTour(true)}
        openCompendium={() => handleOpenUnifiedResources('REACTIONS')}
        openCalculator={() => handleOpenUnifiedResources('CALCULATOR')}
        openBondingLab={() => handleOpenUnifiedResources('BONDING')}
        openUnifiedResources={handleOpenUnifiedResources}
        openMultiplayerLobby={() => setShowMultiplayerLobby(true)}
        openJudgeDemo={() => setShowJudgeDemo(true)}
        openAuthModal={() => setShowAuthModal(true)}
        openDailyLogin={() => setShowDailyLogin(true)}
        openInbox={handleOpenInbox}
        openAuthV4={() => setShowAuthV4(true)}
        openAudioVfx={() => setShowAudioVfxModal(true)}
        openHeroForge={() => setShowHeroForge(true)}
        openPlayableTutorial={() => setShowPlayableTutorial(true)}
      />

      {/* Main Screen Views */}
      <main className="flex-1 w-full flex flex-col">
        {/* HOME HUB */}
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
              onOpenJudgeDemo={() => setShowJudgeDemo(true)}
            />
          </div>
        )}

        {/* PLAY HUB TAB: All Game Modes Gateway */}
        {activeTab === 'PLAY' && (
          <div className="w-full flex-1 flex flex-col">
            <PlayHubTab
              profile={profile}
              onSelectMode={(mode, aiLevel) => {
                if (mode === 'TUTORIAL') setActiveTab('TUTORIAL');
                else if (mode === 'CAMPAIGN') setActiveTab('CAMPAIGN');
                else if (mode === 'CASUAL_TCG') {
                  setTcgAiLevel(aiLevel || 'ADEPT');
                  setDuelMatchKey((k) => k + 1);
                  setActiveTab('DUEL');
                } else if (mode === 'RANKED_TCG') {
                  setTcgAiLevel('RANKED_AI');
                  setDuelMatchKey((k) => k + 1);
                  setActiveTab('DUEL');
                } else if (mode === 'MOBA') {
                  setMobaGameMode('CASUAL_AI');
                  setMobaMatchKey((k) => k + 1);
                  setActiveTab('BATTLE');
                } else if (mode === 'WORKSHOP') {
                  setActiveTab('WORKSHOP');
                }
              }}
              onOpenMultiplayerLobby={() => setShowMultiplayerLobby(true)}
              onBackToMenu={() => setActiveTab('MENU')}
            />
          </div>
        )}

        {/* TCG_MENU TAB: Dedicated TCG Main Menu */}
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
                else if (sec === 'QUESTS') setActiveTab('QUESTS');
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

        {/* MOBA_MENU TAB: Dedicated MOBA Main Menu */}
        {activeTab === 'MOBA_MENU' && (
          <div className="w-full flex-1 flex flex-col">
            <MobaMainMenu
              profile={profile}
              onSelectSection={(sec) => {
                if (sec === 'HERO_SHOP' || sec === 'ROSTER' || sec === 'SKILLS')
                  setShowHeroShop(true);
                else if (sec === 'RANKED') setActiveTab('RANKED');
                else if (sec === 'QUESTS') setActiveTab('QUESTS');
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

        {/* BATTLE TAB: Pure Standalone 60 FPS MOBA Arena (Preserved in DOM to prevent match reset) */}
        <div className={activeTab === 'BATTLE' ? 'w-full flex-1 flex flex-col' : 'hidden'}>
          <MobaArenaTab
            key={`moba-arena-${mobaMatchKey}`}
            onMatchFinished={handleMobaMatchFinished}
            openTutorial={() => setActiveTab('TUTORIAL')}
            settings={settings}
            onUpdateSettings={(newSettings) => {
              setSettings(newSettings);
              GameStorage.saveSettings(newSettings);
            }}
            onRestartMatch={() => {
              setMobaMatchKey((k) => k + 1);
            }}
            unlockedHeroIds={profile.unlockedHeroes}
            onOpenShop={() => setShowHeroShop(true)}
          />
        </div>

        {/* DUEL TAB: Yu-Gi-Oh! Tactical Card Game Arena (Preserved in DOM to prevent match reset) */}
        <div className={activeTab === 'DUEL' ? 'w-full flex-1 flex flex-col' : 'hidden'}>
          <TacticalDuelArenaTab
            key={`tactical-duel-${duelMatchKey}`}
            playerMainDeckIds={profile.activeDuelDeck?.mainDeck || []}
            playerExtraDeckIds={profile.activeDuelDeck?.extraDeck || []}
            initialAiLevel={tcgAiLevel}
            campaignStage={currentCampaignStage}
            onCampaignStageWon={handleCampaignStageWon}
            onDuelFinished={handleDuelFinished}
            onExitCampaignDuel={() => {
              setCurrentCampaignStage(null);
              setActiveTab('CAMPAIGN');
            }}
            openTutorial={() => setActiveTab('TUTORIAL')}
            onOpenDeckBuilder={() => setActiveTab('DECK')}
            onGoToSrs={() => handleOpenUnifiedResources('SRS')}
            onReturnToLobby={() => {
              if (systemMode === 'TCG') setActiveTab('TCG_MENU');
              else setActiveTab('MENU');
            }}
          />
        </div>

        {/* LIBRARY TAB: All Playable Cards Catalog */}
        {activeTab === 'LIBRARY' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalCollectionTab
              profile={profile}
              initialViewMode="FULL_LIBRARY"
              onNavigateToShop={() => setActiveTab('SHOP')}
              onNavigateToDeck={() => setActiveTab('DECK')}
              onReturnToTcgMenu={() => setActiveTab('TCG_MENU')}
            />
          </div>
        )}

        {/* COLLECTION TAB: Standalone TCG Collection (Owned Only) */}
        {activeTab === 'COLLECTION' && (
          <div className="w-full flex-1 flex flex-col">
            <TacticalCollectionTab
              profile={profile}
              initialViewMode="COLLECTION_OWNED"
              onNavigateToShop={() => setActiveTab('SHOP')}
              onNavigateToDeck={() => setActiveTab('DECK')}
              onReturnToTcgMenu={() => setActiveTab('TCG_MENU')}
            />
          </div>
        )}

        {/* RANKED TAB: Segregated 4-Pillar Ranking */}
        {activeTab === 'RANKED' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1 space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif font-black text-2xl text-ivory">
                  BẢNG XẾP HẠNG &amp; LỊCH SỬ THI ĐẤU
                </h2>
                <p className="text-xs text-ivory-muted">
                  Hạng Bot &amp; PvP cho cả TCG và MOBA
                </p>
              </div>
              <button
                onClick={() => {
                  if (systemMode === 'TCG') setActiveTab('TCG_MENU');
                  else if (systemMode === 'MOBA') setActiveTab('MOBA_MENU');
                  else setActiveTab('MENU');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-navy-light/60 hover:bg-navy-light text-xs font-bold text-ivory transition-all"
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
            />
          </div>
        )}

        {/* MISSIONS & QUESTS TAB */}
        {(activeTab === 'MISSIONS' || activeTab === 'QUESTS') && (
          <div className="w-full flex-1 flex flex-col">
            <MissionsTab
              profile={profile}
              updateProfile={updateProfile}
              onNavigateTab={(tab) => setActiveTab(tab as ActiveTab)}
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

        {/* SHOP TAB */}
        {activeTab === 'SHOP' && (
          <div className="w-full flex-1 flex flex-col">
            <BoosterShopTab profile={profile} onUpdateProfile={updateProfile} />
          </div>
        )}

        {/* CODEX TAB */}
        {activeTab === 'CODEX' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <Suspense fallback={<ViewLoadingFallback />}>
              <PeriodicCodexTab />
            </Suspense>
          </div>
        )}

        {/* WORKSHOP TAB */}
        {activeTab === 'WORKSHOP' && (
          <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1">
            <Suspense fallback={<ViewLoadingFallback />}>
              <CreativeWorkshopTab
                profile={profile}
                onSaveSkill={handleSaveCustomSkill}
                savedSkills={savedSkills}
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

        {/* ======================== ELEMENTA v4.0 / v4.5 TABS ======================== */}

        {/* ECONOMY HUB TAB (10 Income Sources) */}
        {activeTab === 'ECONOMY' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <EconomyHubTab
                user={rustUser}
                onUserChange={setRustUser}
                onNavigate={handleV4Navigate}
                onOpenShop={() => setActiveTab('COSMETIC_SHOP')}
                onRequireAuth={() => setShowAuthV4(true)}
              />
            </Suspense>
          </div>
        )}

        {/* COSMETIC SHOP & BOOSTER OVERHAUL TAB */}
        {activeTab === 'COSMETIC_SHOP' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <CosmeticShopV4Tab
                user={rustUser}
                onUserChange={setRustUser}
                onRequireAuth={() => setShowAuthV4(true)}
              />
            </Suspense>
          </div>
        )}

        {/* ADMIN GOVERNANCE CONSOLE TAB (/admin) */}
        {activeTab === 'ADMIN' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <AdminConsoleTab
                user={rustUser}
                onUserChange={setRustUser}
                onRequireAuth={() => setShowAuthV4(true)}
              />
            </Suspense>
          </div>
        )}

        {/* INTERACTIVE HANDBOOK V4.5 TAB */}
        {activeTab === 'HANDBOOK' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <HandbookV4Tab
                onStartTutorial={() => setShowPlayableTutorial(true)}
                onNavigate={handleV4Navigate}
              />
            </Suspense>
          </div>
        )}

        {/* 15-FLOOR ROGUELIKE LAB TOWER TAB */}
        {activeTab === 'TOWER' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <LabTowerV4Tab onNavigate={handleV4Navigate} />
            </Suspense>
          </div>
        )}

        {/* DECK & ATOM DUST CRAFTING V4.5 TAB */}
        {activeTab === 'DECK_V4' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <DeckCraftV4Tab onNavigate={handleV4Navigate} />
            </Suspense>
          </div>
        )}

        {/* YU-GI-OH! OFFICIAL-LOGIC CHEMICAL DUEL v4.5 TAB */}
        {activeTab === 'YUGIOH_DUEL' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <YuGiOhDuelV4Tab user={rustUser} onNavigate={handleV4Navigate} />
            </Suspense>
          </div>
        )}

        {/* CROSS-MODE UNIFIED VAULT & CARD-TO-MOBA SKILL FORGE v4.5 TAB */}
        {activeTab === 'SKILL_FORGE' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <SkillForgeLoadoutTab
                user={rustUser}
                onNavigate={handleV4Navigate}
                onPlayMobaWithLoadout={(heroId) => {
                  setProMobaHeroId(heroId);
                  setForgedMobaHero(undefined);
                  setSystemMode('MOBA');
                  setActiveTab('PRO_MOBA');
                }}
              />
            </Suspense>
          </div>
        )}

        {/* PRO MOBA 2.5D v4.5 ARENA TAB */}
        {activeTab === 'PRO_MOBA' && (
          <div className="w-full flex-1 flex flex-col">
            <Suspense fallback={<ViewLoadingFallback />}>
              <ProMobaV4Tab
                user={rustUser}
                initialHeroId={proMobaHeroId}
                forgedHero={forgedMobaHero}
                onNavigate={handleV4Navigate}
              />
            </Suspense>
          </div>
        )}
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-navy-light/40 py-3 px-4 sm:px-6 text-xs font-mono text-ivory-muted/70 bg-obsidian/95 backdrop-blur-md select-none">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-center md:text-left">
            <span className="font-semibold text-ivory">ELEMENTA © 2026</span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <span className="text-slate-400 hidden sm:inline">TCG &amp; MOBA Hóa Học</span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <span className="text-cyan-400 font-semibold hidden sm:inline">IUPAC &amp; GDPT 2018</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => {
                sound.playUiClick();
                setShowSettings(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-cyan-ion border border-navy-light/40 transition-all text-xs"
              title="Cài đặt chung & dữ liệu"
            >
              <Settings className="w-3.5 h-3.5 text-cyan-ion" />
              <span>Cài Đặt</span>
            </button>

            <button
              onClick={() => {
                sound.playUiClick();
                setShowAudioVfxModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-fuchsia-300 border border-navy-light/40 transition-all text-xs"
              title="Cài đặt Âm thanh & VFX"
            >
              <Sliders className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>Âm Thanh &amp; VFX</span>
            </button>

            <button
              onClick={() => {
                sound.playUiClick();
                setShowHeroForge(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-amber-300 border border-navy-light/40 transition-all text-xs"
              title="Tạo Tướng AI"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Tạo Tướng AI</span>
            </button>

            <button
              onClick={() => handleOpenUnifiedResources('REACTIONS')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-amber-300 border border-navy-light/40 transition-all text-xs"
              title="Cẩm Nang & Tài Nguyên"
            >
              <BookMarked className="w-3.5 h-3.5 text-amber-400" />
              <span>Cẩm Nang</span>
            </button>

            <button
              onClick={() => handleOpenUnifiedResources('CALCULATOR')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-teal-300 border border-navy-light/40 transition-all text-xs"
              title="Máy Tính Hóa Học"
            >
              <Calculator className="w-3.5 h-3.5 text-teal-400" />
              <span>Máy Tính</span>
            </button>

            <button
              onClick={() => {
                sound.playUiClick();
                setShowSpotlightTour(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/60 hover:bg-navy text-slate-300 hover:text-cyan-ion border border-navy-light/40 transition-all text-xs"
              title="Hướng dẫn nhanh"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
              <span>Hướng Dẫn</span>
            </button>

            <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-ion/10 border border-cyan-ion/30 text-cyan-ion font-semibold text-[11px]">
              <Globe2 className="w-3 h-3" />
              <span>Đồng Bộ Trực Tuyến</span>
            </span>
          </div>
        </div>
      </footer>

      {/* ======================== LEGACY MODALS & OVERLAYS ======================== */}
      {showSpotlightTour && (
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
          onClose={() => setShowSettings(false)}
        />
      )}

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

      {showJudgeDemo && (
        <JudgeDemoModal
          onClose={() => setShowJudgeDemo(false)}
          onUnlockJudgeProfile={handleUnlockJudgeProfile}
          onOpenTeacherDashboard={() => {
            setShowJudgeDemo(false);
            setActiveTab('TEACHER');
          }}
        />
      )}

      {/* MOBA Champion Shop Modal */}
      <MobaHeroShopModal
        isOpen={showHeroShop}
        onClose={() => setShowHeroShop(false)}
        profile={profile}
        onUpdateProfile={updateProfile}
      />

      {/* Firebase Authentication & Cloud Sync Modal */}
      <FirebaseAuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        profile={profile}
        onProfileSynced={(updatedProfile) => {
          setProfile(updatedProfile);
          GameStorage.saveProfile(updatedProfile);
        }}
      />

      {/* 7-Day Daily Login Rewards Calendar Modal */}
      {showDailyLogin && (
        <DailyLoginModal
          isOpen={showDailyLogin}
          onClose={() => setShowDailyLogin(false)}
          profile={profile}
          updateProfile={updateProfile}
        />
      )}

      {/* ======================== ELEMENTA v4.0 / v4.5 MODALS ======================== */}
      {showAuthV4 && (
        <Suspense fallback={null}>
          <AuthV4Modal
            isOpen={showAuthV4}
            onClose={() => setShowAuthV4(false)}
            user={rustUser}
            onAuthChange={handleRustAuthChange}
            onOpenShop={() => {
              setShowAuthV4(false);
              setActiveTab('COSMETIC_SHOP');
            }}
            onOpenAdmin={() => {
              setShowAuthV4(false);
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

      {showHeroForge && (
        <Suspense fallback={null}>
          <HeroForgeAiModal
            isOpen={showHeroForge}
            onClose={() => setShowHeroForge(false)}
            onPlayForgedHero={(hero) => {
              setShowHeroForge(false);
              setForgedMobaHero(hero);
              setProMobaHeroId(undefined);
              setSystemMode('MOBA');
              setActiveTab('PRO_MOBA');
            }}
          />
        </Suspense>
      )}

      {/* Compact Modal Wrapper for AudioVfxSettingsPanel */}
      {showAudioVfxModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="audio-vfx-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 overflow-y-auto"
          onClick={() => setShowAudioVfxModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-obsidian shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-fuchsia-400" />
                <h2
                  id="audio-vfx-modal-title"
                  className="text-sm font-black uppercase tracking-wide text-white"
                >
                  Âm Thanh &amp; Đồ Họa VFX
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAudioVfxModal(false)}
                aria-label="Đóng cài đặt âm thanh và VFX"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4 max-h-[80vh] overflow-y-auto">
              <Suspense fallback={<ViewLoadingFallback />}>
                <AudioVfxSettingsPanel compact />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
