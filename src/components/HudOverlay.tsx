import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Gamepad2,
  Gauge,
  Globe,
  RotateCcw,
  Star,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { BuildingColliderBox } from '../game/cityBuilder';
import { CameraMode, GravityPreset, HudSnapshot, TimeOfDay } from '../types/game';
import { MinimapCanvas } from './MinimapCanvas';
import { VirtualJoystick } from './VirtualJoystick';
import { TouchActionPad, VirtualButtonAction } from './TouchActionPad';

interface HudOverlayProps {
  hud: HudSnapshot;
  buildings: BuildingColliderBox[];
  dockOpen: boolean;
  joystickEnabled: boolean;
  onToggleDock: () => void;
  onToggleJoystick: () => void;
  onCycleCamera: () => void;
  onSelectTime: (t: TimeOfDay) => void;
  onSelectGravity: (g: GravityPreset) => void;
  onToggleSlowMo: () => void;
  onToggleAudio: () => void;
  onResetVehicle: () => void;
  onClearWanted: () => void;
  onOpenModal: (tab: 'upgrades' | 'garage' | 'missions' | 'controls') => void;
  onOpen3DMap: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onVirtualButton: (action: VirtualButtonAction, pressed: boolean) => void;
  onVirtualTrigger: (action: VirtualButtonAction) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  hood: 'Hood',
  orbit: 'Orbit',
};

const TIME_LABELS: Record<TimeOfDay, string> = {
  sunset: 'Sunset',
  night: 'Night',
  day: 'Day',
};

const GRAVITY_LABELS: Record<GravityPreset, string> = {
  earth: 'Earth G',
  lunar: 'Low-G',
  heavy: 'High-G',
};

export function HudOverlay({
  hud,
  buildings,
  dockOpen,
  joystickEnabled,
  onToggleDock,
  onToggleJoystick,
  onCycleCamera,
  onSelectTime,
  onSelectGravity,
  onToggleSlowMo,
  onToggleAudio,
  onResetVehicle,
  onClearWanted,
  onOpenModal,
  onOpen3DMap,
  onJoystickMove,
  onVirtualButton,
  onVirtualTrigger,
}: HudOverlayProps) {
  const nextLevelXp = hud.save.level * 500;
  const xpPct = Math.min(100, Math.round((hud.save.xp / nextLevelXp) * 100));
  const healthPct = Math.min(100, Math.round((hud.health / hud.maxHealth) * 100));
  const shieldPct = Math.min(100, Math.round((hud.shield / hud.maxShield) * 100));

  const cycleTime = () => {
    const order: TimeOfDay[] = ['sunset', 'night', 'day'];
    onSelectTime(order[(order.indexOf(hud.timeOfDay) + 1) % order.length]);
  };

  const cycleGravity = () => {
    const order: GravityPreset[] = ['earth', 'lunar', 'heavy'];
    onSelectGravity(order[(order.indexOf(hud.gravityPreset) + 1) % order.length]);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Row: Compact RPG Vitals (Left), Active Mission/Toast (Center), Actions + Radar (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left Compact RPG Vitals */}
        <div className="pointer-events-auto bg-[#0b101c]/88 border border-white/15 rounded-lg px-2.5 py-2 sm:px-3.5 sm:py-2.5 w-[176px] sm:w-[258px] shadow-lg shrink-0">
          <div className="flex items-baseline justify-between gap-1.5">
            <h1 className="font-display text-xs sm:text-sm font-bold tracking-wide text-white whitespace-nowrap">
              SOLARA 2084
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-mono-num">
              <span className="text-amber-400 font-semibold">₵{hud.save.credits.toLocaleString()}</span>
              <span className="text-slate-500">·</span>
              <span className="text-cyan-300 font-semibold">L{hud.save.level}</span>
            </div>
          </div>

          <div className="mt-1.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px]">
              <span className="w-8 sm:w-10 text-slate-400">HP</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${healthPct}%` }}
                />
              </div>
              <span className="w-7 text-right font-mono-num text-slate-200">{hud.health}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px]">
              <span className="w-8 sm:w-10 text-slate-400">SHD</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${shieldPct}%` }}
                />
              </div>
              <span className="w-7 text-right font-mono-num text-slate-200">{hud.shield}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px]">
              <span className="w-8 sm:w-10 text-slate-400">REP</span>
              <div className="flex-1 h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <span className="w-7 text-right font-mono-num text-slate-400">{xpPct}%</span>
            </div>
          </div>

          {hud.wantedLevel > 0 && (
            <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-0.5" aria-label={`Wanted level ${hud.wantedLevel} of 5`}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                      star <= hud.wantedLevel ? 'text-red-500 fill-red-500' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={onClearWanted}
                className="text-[10px] sm:text-[11px] font-medium text-amber-300 hover:text-amber-200 whitespace-nowrap"
              >
                Clear (₵{hud.wantedLevel * 200})
              </button>
            </div>
          )}
        </div>

        {/* Top-Center Active Mission & Transient Notifications (Desktop/Tablet inline, Mobile compact) */}
        <div className="hidden md:flex flex-col items-center gap-2 max-w-[360px]">
          {hud.activeMission && (
            <button
              type="button"
              onClick={() => onOpenModal('missions')}
              className="pointer-events-auto bg-[#0b101c]/88 border border-cyan-400/35 hover:border-cyan-300/60 rounded-lg px-3.5 py-2 text-left transition-colors shadow-lg"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-xs font-semibold text-cyan-300 tracking-wide">
                  {hud.activeMission.definition.title}
                </span>
                {hud.activeMission.timeRemainingSec !== null && (
                  <span className="font-mono-num text-xs font-semibold text-amber-300">
                    {hud.activeMission.timeRemainingSec}s
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-slate-200 flex items-center gap-2">
                <span>{hud.activeMission.progressText}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono-num text-slate-400">
                  ₵{hud.activeMission.definition.rewardCredits}
                </span>
              </div>
            </button>
          )}

          {hud.notification && (
            <div
              key={hud.notification.id}
              className={`bg-[#0b101c]/92 border rounded-lg px-3.5 py-1.5 text-center shadow-lg ${
                hud.notification.tone === 'warning'
                  ? 'border-red-400/50 text-red-100'
                  : hud.notification.tone === 'success'
                    ? 'border-emerald-400/50 text-emerald-100'
                    : 'border-cyan-400/40 text-slate-100'
              }`}
            >
              <div className="font-display text-xs font-semibold tracking-wide">
                {hud.notification.title}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">{hud.notification.detail}</div>
            </div>
          )}
        </div>

        {/* Top-Right: Rig & Contracts Buttons + Live Radar Minimap (Keeps Bottom-Left 100% Free for Joystick!) */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenModal('upgrades')}
              className="min-h-[38px] sm:min-h-[36px] bg-[#0b101c]/88 hover:bg-[#141d31] border border-white/15 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span>Garage</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenModal('missions')}
              className="min-h-[38px] sm:min-h-[36px] bg-[#0b101c]/88 hover:bg-[#141d31] border border-white/15 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>Missions</span>
            </button>
          </div>

          <div className="pointer-events-auto">
            <MinimapCanvas
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              playerYaw={hud.playerYaw}
              entities={hud.minimapEntities}
              buildings={buildings}
              district={hud.district}
              onExpand3DMap={onOpen3DMap}
            />
          </div>
        </div>
      </div>

      {/* Mobile Compact Mission/Toast Strip */}
      {(hud.notification || hud.activeMission) && (
        <div className="md:hidden fixed top-[122px] left-2.5 max-w-[54vw] pointer-events-none flex flex-col gap-1">
          {hud.activeMission && (
            <button
              type="button"
              onClick={() => onOpenModal('missions')}
              className="pointer-events-auto bg-[#0b101c]/85 border border-cyan-400/35 rounded-md px-2.5 py-1 text-left"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-display font-semibold text-cyan-300">
                <span className="truncate">{hud.activeMission.definition.title}</span>
                {hud.activeMission.timeRemainingSec !== null && (
                  <span className="font-mono-num text-amber-300 shrink-0">
                    {hud.activeMission.timeRemainingSec}s
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-200 truncate">{hud.activeMission.progressText}</div>
            </button>
          )}
          {hud.notification && (
            <div className="bg-[#0b101c]/90 border border-white/20 rounded-md px-2.5 py-1 text-[10px] text-slate-100">
              <span className="font-semibold text-cyan-300">{hud.notification.title}: </span>
              <span className="text-slate-300">{hud.notification.detail}</span>
            </div>
          )}
        </div>
      )}

      {/* Center Reticle (Only when On-Foot) */}
      {hud.controlMode === 'foot' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="w-5 h-5 rounded-full border border-cyan-300/75 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-cyan-300" />
          </div>
        </div>
      )}

      {/* Bottom Row: Movable Virtual Joystick (Left), Collapsible Dock (Center), Action Pad & Speedometer (Right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Bottom-Left Movable Analog Virtual Joystick */}
        <div className="shrink-0">
          {joystickEnabled ? (
            <VirtualJoystick mode={hud.controlMode} onChange={onJoystickMove} />
          ) : (
            <div className="w-[140px]" />
          )}
        </div>

        {/* Bottom-Center Collapsible Control Dock */}
        <div className="pointer-events-auto flex flex-col items-center mb-1">
          {hud.nearbyInteractPrompt && (
            <button
              type="button"
              onClick={() => onVirtualTrigger('interact')}
              className="mb-1.5 bg-[#0b101c]/92 border border-amber-400/60 rounded-md px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg"
            >
              {hud.nearbyInteractPrompt}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDock}
            className="mb-1 bg-[#0b101c]/88 hover:bg-[#141d31] border border-white/15 rounded-md px-3 py-1.5 text-[11px] font-medium text-slate-300 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Hide Dock' : 'Controls'}</span>
          </button>

          {dockOpen && (
            <div className="bg-[#0b101c]/92 border border-white/15 rounded-lg px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 shadow-xl max-w-[min(680px,92vw)]">
              <button
                type="button"
                onClick={onToggleJoystick}
                className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  joystickEnabled
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-800/80 hover:bg-slate-700 text-slate-200'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Joystick</span>
              </button>

              <button
                type="button"
                onClick={onCycleCamera}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5 text-cyan-400" />
                <span>{CAMERA_LABELS[hud.cameraMode]}</span>
              </button>

              <button
                type="button"
                onClick={cycleTime}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>{TIME_LABELS[hud.timeOfDay]}</span>
              </button>

              <button
                type="button"
                onClick={cycleGravity}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                <span>{GRAVITY_LABELS[hud.gravityPreset]}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSlowMo}
                className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  hud.slowMoActive
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-800/80 hover:bg-slate-700 text-slate-100'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Slow-Mo</span>
              </button>

              <button
                type="button"
                onClick={onResetVehicle}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                <span>Upright</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={hud.audioMuted ? 'Unmute audio' : 'Mute audio'}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {hud.audioMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Tactile Action Buttons + Compact Speedometer */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          {joystickEnabled && (
            <TouchActionPad
              mode={hud.controlMode}
              canEnterVehicle={Boolean(hud.nearbyInteractPrompt)}
              onButtonState={onVirtualButton}
              onTrigger={onVirtualTrigger}
            />
          )}

          <div className="pointer-events-auto bg-[#0b101c]/90 border border-white/15 rounded-lg px-3 py-2 w-[156px] sm:w-[208px] shadow-lg">
            {hud.controlMode === 'vehicle' ? (
              <>
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-white font-mono-num">
                      {hud.speedKmh}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate max-w-[100px] sm:max-w-[130px]">
                      KM/H · {hud.vehicleName}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-lg sm:text-xl font-bold text-amber-400 leading-none">
                      G{hud.gear}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {hud.isAirborne
                        ? `Air ${hud.airtimeSec}s`
                        : hud.isDrifting
                          ? 'Drift'
                          : 'Grip'}
                    </div>
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <Zap className="w-3 h-3 text-cyan-400 shrink-0" />
                    <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-100"
                        style={{ width: `${hud.boost}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <Gauge className="w-3 h-3 text-amber-400 shrink-0" />
                    <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-75"
                        style={{ width: `${Math.round(hud.suspensionCompression * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-semibold text-white">Kinetic Core</span>
                  <span className="font-mono-num text-[10px] text-cyan-300">
                    {Math.round((1 - hud.weaponCooldownRatio) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-75"
                    style={{ width: `${Math.round((1 - hud.weaponCooldownRatio) * 100)}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">Swipe screen to aim camera</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
