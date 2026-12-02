import React from 'react';
import type { CharacterId } from '../game/types';

interface TitleScreenProps {
  selectedChar: CharacterId;
  onSelectChar: (c: CharacterId) => void;
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedChar,
  onSelectChar,
  onStart,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
      {/* Measured contrast scrim on left third over 3D world flyover */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(10,12,22,0.88) 0%, rgba(10,12,22,0.55) 44%, rgba(10,12,22,0.12) 100%)',
        }}
      />

      {/* Top minimal crest */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="text-xs font-display tracking-[0.22em] uppercase text-pink-300/90">
          Leonida Shtati · Vice City
        </div>
        <div className="text-xs font-mono-tabular text-slate-300/80">
          6 Hudud · Ochiq Dunyo
        </div>
      </div>

      {/* Main Left-Third Lockup & Primary CTA */}
      <div className="relative z-10 max-w-xl space-y-6 pointer-events-auto">
        {/* Custom Inline SVG Emblem Lockup */}
        <svg
          viewBox="0 0 500 130"
          className="w-full max-w-[460px] h-auto drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
          aria-label="LEONIDA VI: VICE CITY"
        >
          <defs>
            <linearGradient id="viceSun" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff4d8d" />
              <stop offset="55%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#fde047" />
            </linearGradient>
          </defs>
          {/* Rising Vice Sun & Palm Silhouette */}
          <circle cx="52" cy="64" r="38" fill="url(#viceSun)" opacity="0.92" />
          <rect x="14" y="74" width="76" height="4" fill="#0d0f18" opacity="0.7" />
          <rect x="18" y="84" width="68" height="4" fill="#0d0f18" opacity="0.7" />
          <path
            d="M44 96 Q46 66 56 44 M56 44 Q42 36 30 44 M56 44 Q68 33 79 42 M56 44 Q48 28 58 21"
            stroke="#0d0f18"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          <text
            x="104"
            y="62"
            fill="#ffffff"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="3"
          >
            LEONIDA VI
          </text>
          <text
            x="106"
            y="94"
            fill="#2dd4bf"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="17"
            letterSpacing="3.5"
          >
            VICE CITY · BONNIE &amp; CLYDE
          </text>
        </svg>

        <p className="text-sm md:text-base text-slate-200/90 leading-relaxed max-w-md">
          Vice City neon ko‘chalaridan Leonida Keys orollari, Grassrivers botqoqliklari va Mount Kalaga tog‘larigacha yuklash ekranisiz sayohat qiling.
        </p>

        {/* Character Selector Buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectChar('jason')}
            className={`px-4 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
              selectedChar === 'jason'
                ? 'bg-[#2dd4bf]/20 border-[#2dd4bf] text-white'
                : 'bg-[#121624]/85 border-white/15 text-slate-300 hover:border-white/40'
            }`}
          >
            <div className="font-display font-bold text-sm">Jason Duval</div>
            <div className="text-[11px] text-slate-300/80">Sobiq harbiy · Razvedka</div>
          </button>

          <button
            type="button"
            onClick={() => onSelectChar('lucia')}
            className={`px-4 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
              selectedChar === 'lucia'
                ? 'bg-[#ff4d8d]/25 border-[#ff4d8d] text-white'
                : 'bg-[#121624]/85 border-white/15 text-slate-300 hover:border-white/40'
            }`}
          >
            <div className="font-display font-bold text-sm">Lucia Caminos</div>
            <div className="text-[11px] text-slate-300/80">Taktik usta · Sekinlashtirish</div>
          </button>
        </div>

        {/* Primary Start CTA */}
        <div className="flex items-center gap-4 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-7 py-3.5 rounded-md bg-[#ff4d8d] hover:bg-[#ff337b] text-white font-display font-bold text-base tracking-wide shadow-[0_10px_28px_rgba(255,77,141,0.4)] transition-transform active:scale-95 cursor-pointer"
          >
            O‘yinni boshlash
          </button>
        </div>
      </div>

      {/* Bottom flat single-line control hint */}
      <div className="relative z-10 text-xs text-slate-300/85 tracking-wide hud-text-shadow">
        WASD Harakat · Sichqoncha Nishon/Otish · F Mashina/O‘zaro ta’sir · C Egilish/Emaklash · G Yashirin bo‘g‘ish · Q Qahramon · M Xarita
      </div>
    </div>
  );
};
