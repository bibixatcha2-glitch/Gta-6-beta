import React from 'react';
import type { HudSnapshot } from '../game/types';
import { MISSIONS } from '../game/worldData';

interface GameOverModalProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  onRestart,
  onTitle,
}) => {
  const isWin = hud.gameoverReason === 'heist_complete';
  const stats = hud.activeChar === 'jason' ? hud.jason : hud.lucia;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#121624] border border-white/15 rounded-lg p-7 text-center space-y-5 shadow-2xl">
        <div
          className={`text-3xl font-display font-bold tracking-wider ${
            isWin ? 'text-emerald-400' : 'text-[#ff4d8d]'
          }`}
        >
          {isWin
            ? 'HEIST MUVAFFAQIYATLI!'
            : hud.gameoverReason === 'busted'
              ? 'POLITSIYA USHLADI'
              : 'YARALANDINGIZ'}
        </div>

        <p className="text-sm text-slate-300">
          {isWin
            ? 'Jason va Lucia Bank of Leonida o‘ljasini muvaffaqiyatli olib chiqishdi!'
            : 'Vice City shifoxonasi yoki politsiya bo‘limidan yana harakatni boshlashingiz mumkin.'}
        </p>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="bg-black/30 p-3 rounded border border-white/10">
            <div className="text-slate-400">Mablag‘</div>
            <div className="font-mono-tabular font-bold text-emerald-400 text-base mt-0.5">
              ${stats.cash.toLocaleString()}
            </div>
          </div>
          <div className="bg-black/30 p-3 rounded border border-white/10">
            <div className="text-slate-400">Missiyalar</div>
            <div className="font-mono-tabular font-bold text-white text-base mt-0.5">
              {hud.completedMissionIds.length}/{MISSIONS.length}
            </div>
          </div>
          <div className="bg-black/30 p-3 rounded border border-white/10">
            <div className="text-slate-400">Yashirin</div>
            <div className="font-mono-tabular font-bold text-teal-300 text-base mt-0.5">
              {hud.stealthedCount}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="w-full py-3 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white font-display font-bold cursor-pointer"
          >
            Qayta o‘ynash
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 rounded bg-white/10 hover:bg-white/15 text-slate-200 font-display text-sm cursor-pointer"
          >
            Bosh menyuga qaytish
          </button>
        </div>
      </div>
    </div>
  );
};
