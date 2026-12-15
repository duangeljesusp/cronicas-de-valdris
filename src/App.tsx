import { useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { MobileTouchControls } from './components/MobileTouchControls';
import { PerformanceMonitorOverlay } from './components/PerformanceMonitorOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useGameStore } from './game/gameStore';
import { GameViewport3D } from './scenes/GameViewport3D';
import { WorldActionBridge } from './scenes/WorldSceneManager';
import { CharacterCreation } from './ui/CharacterCreation';
import { CharacterPanel } from './ui/CharacterPanel';
import { GameHUD } from './ui/GameHUD';
import { DefeatModal, PauseAndSettingsModal } from './ui/GameModals';
import { InventoryPanel } from './ui/InventoryPanel';
import { NpcDialogModal } from './ui/NpcDialogModal';
import { QuestsPanel } from './ui/QuestsPanel';
import { calculateCombatPower } from './combat/combatMath';
import { multiplayerClient } from './multiplayer/multiplayerClient';
import { SkillsPanel } from './ui/SkillsPanel';
import { SocialGuildMarketModal } from './ui/SocialGuildMarketModal';
import { BestiaryModal } from './ui/BestiaryModal';
import { TitleScreen } from './ui/TitleScreen';
import { WorldMapModal } from './ui/WorldMapModal';

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const activePanel = useGameStore((s) => s.activePanel);
  const activeNpcId = useGameStore((s) => s.activeNpcId);
  const touchControlsEnabled = useGameStore((s) => s.touchControlsEnabled);
  const playerName = useGameStore((s) => s.name);
  const classId = useGameStore((s) => s.classId);
  const level = useGameStore((s) => s.level);
  const currentZone = useGameStore((s) => s.currentZone);
  const playerPos = useGameStore((s) => s.playerPos);
  const derived = useGameStore((s) => s.derived);
  const killsCount = useGameStore((s) => s.killsCount);

  const bridgeRef = useRef<WorldActionBridge | null>(null);
  const [, setBridgeReady] = useState(false);

  // Support ?autostart=1 query param to jump straight into playable world
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const store = useGameStore.getState();
      if (!store.loadSavedCharacter()) {
        store.createNewCharacter('Valen', 'knight');
      }
    }
  }, []);

  // Automatically enable touch controls when viewport resizes to mobile width
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 820) {
        useGameStore.getState().setTouchControlsEnabled(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Suspend/resume procedural Web Audio when backgrounded/hidden
  useEffect(() => {
    soundEngine.bindLifecycleListeners();
    return () => soundEngine.unbindLifecycleListeners();
  }, []);

  // Live WebSocket multiplayer connection & presence sync (strictly real players, zero bots)
  useEffect(() => {
    if (screen !== 'playing') return;
    multiplayerClient.connect({
      name: playerName,
      classId,
      level,
      zoneId: currentZone,
      x: playerPos.x,
      z: playerPos.z,
    });
    void multiplayerClient.syncRanking({
      name: playerName,
      classId,
      level,
      combatPower: calculateCombatPower(derived, level),
      killsCount,
    });
  }, [screen, playerName, classId, level]);

  useEffect(() => {
    if (screen !== 'playing') return;
    multiplayerClient.updatePresence({
      name: playerName,
      classId,
      level,
      zoneId: currentZone,
      x: playerPos.x,
      z: playerPos.z,
    });
  }, [screen, playerName, classId, level, currentZone, playerPos.x, playerPos.z]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0e14]">
      {/* Persistent 3D Medieval World Viewport */}
      <GameViewport3D
        onBridgeReady={(b) => {
          bridgeRef.current = b;
          setBridgeReady(true);
        }}
      />

      <OfflineIndicator />

      {/* Title & Character Creation Flows */}
      {screen === 'title' && <TitleScreen />}
      {screen === 'character_creation' && <CharacterCreation />}

      {/* Active Playing HUD & Mobile Controls */}
      {screen === 'playing' && (
        <>
          <GameHUD
            onBasicAttack={() => bridgeRef.current?.triggerBasicAttack()}
            onCastSkill={(id) => bridgeRef.current?.triggerSkill(id)}
            onDodge={() => bridgeRef.current?.triggerDodge()}
            onBlock={() => bridgeRef.current?.triggerBlock()}
            onJump={() => bridgeRef.current?.triggerJump()}
            onQuickTravel={(z) => bridgeRef.current?.teleportToZone(z)}
            onTeleportPoint={(x, z, label) => bridgeRef.current?.teleportToPoint(x, z, label)}
            onNavigateNpc={(npcId) => bridgeRef.current?.interactWithNpcById(npcId)}
          />

          {touchControlsEnabled && activePanel === 'none' && !activeNpcId && (
            <MobileTouchControls
              onMoveVector={(x, y) => bridgeRef.current?.setJoystickVector(x, y)}
              onBasicAttack={() => bridgeRef.current?.triggerBasicAttack()}
              onCastSkill={(id) => bridgeRef.current?.triggerSkill(id)}
              onDodge={() => bridgeRef.current?.triggerDodge()}
              onBlock={() => bridgeRef.current?.triggerBlock()}
              onJump={() => bridgeRef.current?.triggerJump()}
              onSelectTarget={() => bridgeRef.current?.selectNearestMonster()}
              onInteractNearest={() => bridgeRef.current?.interactNearestContext()}
            />
          )}

          <PerformanceMonitorOverlay />
        </>
      )}

      {/* Interactive MMORPG Panels & NPC Windows */}
      {screen === 'playing' && activePanel === 'inventory' && <InventoryPanel />}
      {screen === 'playing' && activePanel === 'character' && <CharacterPanel />}
      {screen === 'playing' && activePanel === 'skills' && (
        <SkillsPanel onCastSkill={(id) => bridgeRef.current?.triggerSkill(id)} />
      )}
      {screen === 'playing' && activePanel === 'quests' && (
        <QuestsPanel onNavigateNpc={(npcId) => bridgeRef.current?.interactWithNpcById(npcId)} />
      )}
      {screen === 'playing' && activePanel === 'world_map' && (
        <WorldMapModal
          onTeleportPoint={(x, z, label) => bridgeRef.current?.teleportToPoint(x, z, label)}
          onNavigateNpc={(npcId) => bridgeRef.current?.interactWithNpcById(npcId)}
        />
      )}
      {screen === 'playing' && activePanel === 'bestiary' && <BestiaryModal />}
      {screen === 'playing' && activePanel === 'social' && (
        <SocialGuildMarketModal
          onQuickTravel={(z) => bridgeRef.current?.teleportToZone(z)}
        />
      )}
      {screen === 'playing' && activeNpcId && (
        <NpcDialogModal onQuickTravel={(z) => bridgeRef.current?.teleportToZone(z)} />
      )}

      {/* Status Modals */}
      <PauseAndSettingsModal />
      <DefeatModal />
    </main>
  );
}
