import { ArrowUp, Car, Crosshair, Flame, Radio, Wind, Zap } from 'lucide-react';
import { ControlMode } from '../types/game';

export type VirtualButtonAction =
  | 'boost'
  | 'drift'
  | 'jump'
  | 'sprint'
  | 'interact'
  | 'fireImpulse'
  | 'fireRepulsor';

interface TouchActionPadProps {
  mode: ControlMode;
  canEnterVehicle: boolean;
  onButtonState: (action: VirtualButtonAction, pressed: boolean) => void;
  onTrigger: (action: VirtualButtonAction) => void;
}

export function TouchActionPad({
  mode,
  canEnterVehicle,
  onButtonState,
  onTrigger,
}: TouchActionPadProps) {
  const holdHandlers = (action: VirtualButtonAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      onButtonState(action, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onButtonState(action, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onButtonState(action, false);
    },
  });

  const tapHandler = (action: VirtualButtonAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onTrigger(action);
    },
  });

  return (
    <div
      style={{ touchAction: 'none' }}
      className="pointer-events-auto flex items-end justify-end gap-2.5 select-none"
    >
      {mode === 'vehicle' ? (
        <div className="grid grid-cols-3 gap-2 items-center">
          <button
            type="button"
            {...tapHandler('interact')}
            className="w-12 h-12 rounded-full bg-[#0b101c]/88 active:bg-slate-700 border border-white/25 text-slate-100 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <Car className="w-4 h-4 text-slate-200" />
            <span className="text-[9px] font-semibold leading-none">EXIT</span>
          </button>

          <button
            type="button"
            {...holdHandlers('drift')}
            className="w-14 h-14 rounded-full bg-[#0b101c]/90 active:bg-amber-500/30 border-2 border-amber-400/70 text-amber-200 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <Wind className="w-4 h-4 text-amber-400" />
            <span className="text-[10px] font-bold leading-none">DRIFT</span>
          </button>

          <button
            type="button"
            {...holdHandlers('boost')}
            className="w-16 h-16 rounded-full bg-[#0b101c]/92 active:bg-cyan-500/35 border-2 border-cyan-400 text-cyan-200 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <Flame className="w-5 h-5 text-cyan-300" />
            <span className="text-[10px] font-bold leading-none">NITRO</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 items-center">
          <button
            type="button"
            {...tapHandler('interact')}
            className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform ${
              canEnterVehicle
                ? 'bg-amber-400 text-slate-950 border-white font-bold'
                : 'bg-[#0b101c]/85 text-slate-400 border-white/15'
            }`}
          >
            <Car className="w-4 h-4" />
            <span className="text-[9px] font-bold leading-none">CAR</span>
          </button>

          <button
            type="button"
            {...tapHandler('fireRepulsor')}
            className="w-12 h-12 rounded-full bg-[#0b101c]/90 active:bg-amber-500/30 border border-amber-400/75 text-amber-200 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <Radio className="w-4 h-4 text-amber-400" />
            <span className="text-[9px] font-bold leading-none">WAVE</span>
          </button>

          <button
            type="button"
            {...holdHandlers('jump')}
            className="w-14 h-14 rounded-full bg-[#0b101c]/90 active:bg-emerald-500/30 border-2 border-emerald-400/70 text-emerald-200 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <ArrowUp className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] font-bold leading-none">JUMP</span>
          </button>

          <button
            type="button"
            {...tapHandler('fireImpulse')}
            className="w-16 h-16 rounded-full bg-[#0b101c]/92 active:bg-cyan-500/35 border-2 border-cyan-400 text-cyan-200 flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform"
          >
            <Crosshair className="w-5 h-5 text-cyan-300" />
            <span className="text-[10px] font-bold leading-none">PULSE</span>
          </button>

          <button
            type="button"
            {...holdHandlers('sprint')}
            className="col-span-2 h-9 rounded-full bg-[#0b101c]/88 active:bg-cyan-500/30 border border-white/20 text-slate-200 flex items-center justify-center gap-1.5 text-[10px] font-semibold shadow active:scale-95 transition-transform"
          >
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            <span>HOLD TO SPRINT</span>
          </button>
        </div>
      )}
    </div>
  );
}
