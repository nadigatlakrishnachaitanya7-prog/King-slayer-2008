import { Check, Compass, Cpu, KeyRound, Play, Truck, X } from 'lucide-react';
import {
  ActiveMissionState,
  MissionDefinition,
  PlayerSaveData,
  RpgUpgradeLevels,
  VEHICLE_SPECS,
  VehicleTypeId,
} from '../types/game';
import { createRadiantCourierMission, MISSION_CATALOG } from '../game/missions';

export type RpgModalTab = 'upgrades' | 'garage' | 'missions' | 'controls';

interface RpgModalProps {
  tab: RpgModalTab;
  save: PlayerSaveData;
  activeMission: ActiveMissionState | null;
  onChangeTab: (tab: RpgModalTab) => void;
  onClose: () => void;
  onBuyUpgrade: (key: keyof RpgUpgradeLevels) => void;
  onSelectVehicle: (id: VehicleTypeId) => void;
  onStartMission: (m: MissionDefinition) => void;
  onAbandonMission: () => void;
}

const UPGRADE_ITEMS: Array<{
  key: keyof RpgUpgradeLevels;
  title: string;
  effect: string;
}> = [
  {
    key: 'turbo',
    title: 'Electro-Turbine Overdrive',
    effect: '+14% engine torque, nitro thrust, and top speed per tier',
  },
  {
    key: 'suspension',
    title: 'Active Coilover Suspension',
    effect: '+12% spring damping stability and cornering tire grip per tier',
  },
  {
    key: 'kineticCore',
    title: 'Kinetic Impulse Core',
    effect: '+22% impulse launcher force, repulsor radius, and faster recharge',
  },
  {
    key: 'armor',
    title: 'Exo-Armor & Shield Matrix',
    effect: '+25 max Health and +20 rechargeable Shield capacity per tier',
  },
];

export function RpgModal({
  tab,
  save,
  activeMission,
  onChangeTab,
  onClose,
  onBuyUpgrade,
  onSelectVehicle,
  onStartMission,
  onAbandonMission,
}: RpgModalProps) {
  const vehicleList = Object.values(VEHICLE_SPECS);

  return (
    <div className="fixed inset-0 z-30 bg-[#050810]/78 flex items-center justify-center p-4">
      <div className="bg-[#0e1525] border border-white/15 rounded-xl w-full max-w-3xl max-h-[86vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              Solara 2084 Command Terminal
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
              Level {save.level} · ₵{save.credits.toLocaleString()} Credits · Best Jump {save.bestJumpMeters}m · Longest Drift {save.longestDriftMeters}m
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-white/10 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'upgrades', label: 'Cyber-Rig Upgrades', icon: Cpu },
              { id: 'garage', label: 'Vehicle Garage', icon: Truck },
              { id: 'missions', label: 'City Contracts', icon: Compass },
              { id: 'controls', label: 'Controls', icon: KeyRound },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-800/70 text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UPGRADE_ITEMS.map((u) => {
                const level = save.upgrades[u.key];
                const maxed = level >= 5;
                const cost = (level + 1) * 450;
                const canAfford = save.credits >= cost;

                return (
                  <div
                    key={u.key}
                    className="bg-[#141d31] border border-white/10 rounded-lg p-4 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-sm font-semibold text-white">{u.title}</h3>
                        <span className="font-mono-num text-xs text-cyan-300">Tier {level} / 5</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{u.effect}</p>
                      <div className="mt-3 flex gap-1.5">
                        {[1, 2, 3, 4, 5].map((tier) => (
                          <div
                            key={tier}
                            className={`h-1.5 flex-1 rounded-sm ${
                              tier <= level ? 'bg-cyan-400' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={maxed || !canAfford}
                      onClick={() => onBuyUpgrade(u.key)}
                      className={`w-full py-2 px-4 rounded-md text-xs font-semibold transition-colors ${
                        maxed
                          ? 'bg-slate-800 text-slate-500 cursor-default'
                          : canAfford
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {maxed ? 'Max Tier Reached' : `Upgrade · ₵${cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'garage' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {vehicleList.map((v) => {
                const unlocked = save.unlockedVehicles.includes(v.id);
                const canAfford = save.credits >= v.unlockCost;
                const hex = `#${v.primaryColor.toString(16).padStart(6, '0')}`;

                return (
                  <div
                    key={v.id}
                    className="bg-[#141d31] border border-white/10 rounded-lg p-4 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-white/30"
                            style={{ backgroundColor: hex }}
                          />
                          <h3 className="font-display text-sm font-semibold text-white">{v.name}</h3>
                        </div>
                        <span className="text-xs text-slate-400">{v.category}</span>
                      </div>

                      <p className="text-xs text-slate-300 mt-2 leading-relaxed">{v.description}</p>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-mono-num pt-3 border-t border-white/10">
                        <div>
                          <div className="text-[11px] text-slate-400">Top Speed</div>
                          <div className="text-white font-semibold">{v.topSpeedKmh} km/h</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">Mass</div>
                          <div className="text-white font-semibold">{v.mass} kg</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">Travel</div>
                          <div className="text-white font-semibold">
                            {Math.round(v.suspensionRestLength * 100)} cm
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => {
                        onSelectVehicle(v.id);
                        onClose();
                      }}
                      className={`w-full py-2 px-4 rounded-md text-xs font-semibold transition-colors ${
                        unlocked
                          ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                          : canAfford
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {unlocked ? 'Deliver to Street' : `Unlock & Deliver · ₵${v.unlockCost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'missions' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 pb-2 border-b border-white/10">
                <p className="text-xs text-slate-300">
                  Follow the cyan holographic sky-beacon and radar diamond to complete city contracts.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onStartMission(createRadiantCourierMission());
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  New Express Drop
                </button>
              </div>

              {MISSION_CATALOG.map((m) => {
                const isActive = activeMission?.definition.id === m.id;
                const done = save.completedMissions.includes(m.id);

                return (
                  <div
                    key={m.id}
                    className={`bg-[#141d31] border rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isActive ? 'border-cyan-400/60' : 'border-white/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="font-display text-sm font-semibold text-white">{m.title}</span>
                        <span>·</span>
                        <span>{m.district}</span>
                        {done && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-400 inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Completed
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 max-w-xl leading-relaxed">{m.summary}</p>
                      <div className="text-xs font-mono-num text-amber-300">
                        Reward: ₵{m.rewardCredits.toLocaleString()} · {m.rewardXp} XP
                        {m.timeLimitSec ? ` · ${m.timeLimitSec}s Limit` : ''}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isActive ? (
                        <button
                          type="button"
                          onClick={onAbandonMission}
                          className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
                        >
                          Cancel Contract
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onStartMission(m);
                            onClose();
                          }}
                          className="px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{done ? 'Replay' : 'Track'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-white">Vehicle & Physics</h3>
                <div className="space-y-2 text-slate-300">
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Drive & Steer</span>
                    <span className="font-mono-num text-cyan-300">W A S D / Arrows</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Nitro Overdrive Boost</span>
                    <span className="font-mono-num text-cyan-300">Shift</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Handbrake Drift</span>
                    <span className="font-mono-num text-cyan-300">Space</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Enter / Exit Vehicle</span>
                    <span className="font-mono-num text-cyan-300">E or F</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Upright / Recover Chassis</span>
                    <span className="font-mono-num text-cyan-300">R</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-white">On-Foot & World</h3>
                <div className="space-y-2 text-slate-300">
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Move / Sprint / Exo-Jump</span>
                    <span className="font-mono-num text-amber-300">WASD / Shift / Space</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Kinetic Impulse Bolt</span>
                    <span className="font-mono-num text-amber-300">Left Click or J</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Gravity Repulsor Shockwave</span>
                    <span className="font-mono-num text-amber-300">Right Click or G</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Camera / Sky / Slow-Mo</span>
                    <span className="font-mono-num text-amber-300">C / T / Q</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span>Look Around</span>
                    <span className="font-mono-num text-amber-300">Click & Drag Mouse</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
