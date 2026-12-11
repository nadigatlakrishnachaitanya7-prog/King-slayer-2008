import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SAVE,
  GravityPreset,
  HudSnapshot,
  MissionDefinition,
  PlayerSaveData,
  RpgUpgradeLevels,
  TimeOfDay,
  VehicleTypeId,
} from './types/game';
import { SolaraGameEngine } from './game/GameEngine';
import { BuildingColliderBox } from './game/cityBuilder';
import { HudOverlay } from './components/HudOverlay';
import { RpgModal, RpgModalTab } from './components/RpgModal';
import { Map3DModal } from './components/Map3DModal';
import { VirtualButtonAction } from './components/TouchActionPad';

const SAVE_STORAGE_KEY = 'solara_2084_save_v1';

function loadSavedProgress(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades || {}) },
      unlockedVehicles:
        Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length > 0
          ? parsed.unlockedVehicles
          : ['valkyrie'],
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolaraGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [buildings, setBuildings] = useState<BuildingColliderBox[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dockOpen, setDockOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [joystickEnabled, setJoystickEnabled] = useState(true);
  const [modalTab, setModalTab] = useState<RpgModalTab | null>(null);
  const [map3DOpen, setMap3DOpen] = useState(false);
  const [introDismissed, setIntroDismissed] = useState(false);

  const handleSaveUpdate = useCallback((nextSave: PlayerSaveData) => {
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(nextSave));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const initialSave = loadSavedProgress();
      const engine = new SolaraGameEngine(
        mount,
        initialSave,
        (snapshot) => setHud(snapshot),
        handleSaveUpdate
      );
      engineRef.current = engine;
      setBuildings(engine.getMapBuildings());
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL viewport.');
    }
  }, [handleSaveUpdate]);

  useEffect(() => {
    engineRef.current?.setPaused(modalTab !== null || map3DOpen);
  }, [modalTab, map3DOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setModalTab(null);
        setMap3DOpen(false);
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        setIntroDismissed(true);
        setModalTab(null);
        setMap3DOpen((prev) => !prev);
      } else if (e.code === 'KeyU') {
        setIntroDismissed(true);
        setMap3DOpen(false);
        setModalTab((prev) => (prev === 'upgrades' ? null : 'upgrades'));
      } else if (e.code === 'KeyM') {
        setIntroDismissed(true);
        setMap3DOpen(false);
        setModalTab((prev) => (prev === 'missions' ? null : 'missions'));
      } else if (e.code === 'KeyH' && modalTab === null && !map3DOpen) {
        setDockOpen((prev) => !prev);
      } else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'KeyE'].includes(e.code)) {
        setIntroDismissed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalTab, map3DOpen]);

  const handleCycleCamera = useCallback(() => engineRef.current?.cycleCameraMode(), []);
  const handleSelectTime = useCallback((t: TimeOfDay) => engineRef.current?.setTimeOfDay(t), []);
  const handleSelectGravity = useCallback((g: GravityPreset) => engineRef.current?.setGravityPreset(g), []);
  const handleToggleSlowMo = useCallback(() => engineRef.current?.toggleSlowMo(), []);
  const handleToggleAudio = useCallback(() => engineRef.current?.toggleAudioMute(), []);
  const handleResetVehicle = useCallback(() => engineRef.current?.resetActiveVehicle(), []);
  const handleClearWanted = useCallback(() => engineRef.current?.clearWantedLevel(), []);
  const handleBuyUpgrade = useCallback((k: keyof RpgUpgradeLevels) => engineRef.current?.purchaseUpgrade(k), []);
  const handleSelectVehicle = useCallback((id: VehicleTypeId) => engineRef.current?.unlockOrDeliverVehicle(id), []);
  const handleStartMission = useCallback((m: MissionDefinition) => engineRef.current?.startMission(m), []);
  const handleAbandonMission = useCallback(() => engineRef.current?.abandonMission(), []);
  const handleFastTravel = useCallback(
    (x: number, z: number, label: string) => engineRef.current?.fastTravelTo(x, z, label),
    []
  );
  const handleSetWaypoint = useCallback(
    (x: number, z: number, label: string) => engineRef.current?.setCustomWaypoint(x, z, label),
    []
  );

  const handleJoystickMove = useCallback((x: number, y: number) => {
    if (Math.abs(x) > 0.1 || Math.abs(y) > 0.1) {
      setIntroDismissed(true);
    }
    engineRef.current?.setVirtualJoystick(x, y);
  }, []);

  const handleVirtualButton = useCallback((action: VirtualButtonAction, pressed: boolean) => {
    if (pressed) setIntroDismissed(true);
    engineRef.current?.setVirtualButton(action, pressed);
  }, []);

  const handleVirtualTrigger = useCallback((action: VirtualButtonAction) => {
    setIntroDismissed(true);
    engineRef.current?.triggerVirtualAction(action);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0f18]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Graceful WebGL Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b101c] p-6">
          <div className="max-w-md bg-[#141d31] border border-white/15 rounded-xl p-6 text-center">
            <h1 className="font-display text-xl font-bold text-white">Solara 2084</h1>
            <p className="text-sm text-slate-300 mt-2">
              3D WebGL rendering is currently unavailable in this browser session.
            </p>
            <p className="text-xs text-slate-400 mt-2 font-mono-num">{webglError}</p>
          </div>
        </div>
      )}

      {/* Live Semantic DOM HUD with 3D Isometric Minimap & Movable Joystick */}
      {hud && !webglError && (
        <HudOverlay
          hud={hud}
          buildings={buildings}
          dockOpen={dockOpen}
          joystickEnabled={joystickEnabled}
          onToggleDock={() => setDockOpen((v) => !v)}
          onToggleJoystick={() => setJoystickEnabled((v) => !v)}
          onCycleCamera={handleCycleCamera}
          onSelectTime={handleSelectTime}
          onSelectGravity={handleSelectGravity}
          onToggleSlowMo={handleToggleSlowMo}
          onToggleAudio={handleToggleAudio}
          onResetVehicle={handleResetVehicle}
          onClearWanted={handleClearWanted}
          onOpenModal={(tab) => {
            setIntroDismissed(true);
            setMap3DOpen(false);
            setModalTab(tab);
          }}
          onOpen3DMap={() => {
            setIntroDismissed(true);
            setModalTab(null);
            setMap3DOpen(true);
          }}
          onJoystickMove={handleJoystickMove}
          onVirtualButton={handleVirtualButton}
          onVirtualTrigger={handleVirtualTrigger}
        />
      )}

      {/* Non-Blocking Welcome Prompt */}
      {hud && !introDismissed && !modalTab && !map3DOpen && (
        <div className="pointer-events-auto fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-[#0b101c]/92 border border-cyan-400/40 rounded-lg px-4 py-3 shadow-2xl flex items-center gap-3 max-w-[90vw]">
          <div className="text-xs text-slate-200 leading-relaxed">
            <span className="font-display font-semibold text-white">Solara 2084 3D World.</span>{' '}
            Move your character with the left joystick, tap <span className="text-amber-300 font-semibold">CAR</span> beside your Valkyrie GT to drive, or tap the top-right <span className="text-cyan-300 font-semibold">3D MAP</span> to orbit the skyline & Fast Travel.
          </div>
          <button
            type="button"
            onClick={() => setIntroDismissed(true)}
            className="px-3.5 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Play
          </button>
        </div>
      )}

      {/* Interactive Fullscreen 3D Map Modal */}
      {hud && map3DOpen && (
        <Map3DModal
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          entities={hud.minimapEntities}
          buildings={buildings}
          onClose={() => setMap3DOpen(false)}
          onFastTravel={handleFastTravel}
          onSetWaypoint={handleSetWaypoint}
        />
      )}

      {/* RPG Command Terminal Modal */}
      {hud && modalTab && (
        <RpgModal
          tab={modalTab}
          save={hud.save}
          activeMission={hud.activeMission}
          onChangeTab={setModalTab}
          onClose={() => setModalTab(null)}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectVehicle={handleSelectVehicle}
          onStartMission={handleStartMission}
          onAbandonMission={handleAbandonMission}
        />
      )}
    </main>
  );
}
