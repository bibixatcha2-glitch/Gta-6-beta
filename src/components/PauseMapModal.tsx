import React, { useState } from 'react';
import {
  Building2,
  Compass,
  Crosshair,
  DollarSign,
  Dumbbell,
  Home,
  MapPin,
  Search,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import type { BuildingInfo, CharacterId, HudSnapshot, MapFilter } from '../game/types';
import { MISSIONS, REGION_META, WORLD_HALF_SIZE, WORLD_LOCATIONS } from '../game/worldData';

interface PauseMapModalProps {
  hud: HudSnapshot;
  initialTab?: 'characters' | 'map' | 'journal' | 'progress';
  onClose: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onSwitchChar: (id: CharacterId) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onSelectMission: (id: string) => void;
  onBuyProperty: (id: string) => void;
}

export const PauseMapModal: React.FC<PauseMapModalProps> = ({
  hud,
  initialTab = 'map',
  onClose,
  onRestart,
  onTitle,
  onSwitchChar,
  onSetWaypoint,
  onSelectMission,
  onBuyProperty,
}) => {
  const [tab, setTab] = useState<'characters' | 'map' | 'journal' | 'progress'>(initialTab);
  const [filter, setFilter] = useState<MapFilter>('all');
  const [selectedLocId, setSelectedLocId] = useState<string | null>(null);
  const [selectedBldId, setSelectedBldId] = useState<string | null>(null);

  const activeStats = hud.activeChar === 'jason' ? hud.jason : hud.lucia;
  const filteredLocations = WORLD_LOCATIONS.filter(
    (l) => filter === 'all' || l.category === filter
  );
  const selectedBld: BuildingInfo | null =
    selectedBldId ? hud.buildings.find((b) => b.id === selectedBldId) ?? null : null;
  const selectedLoc =
    !selectedBld
      ? WORLD_LOCATIONS.find((l) => l.id === selectedLocId) ?? filteredLocations[0] ?? null
      : null;

  const toMapPct = (val: number) => ((val + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100;
  const enterableCount = hud.buildings.filter((b) => b.enterable).length;

  return (
    <div className="fixed inset-0 z-40 bg-[#141726]/98 text-slate-100 flex flex-col">
      {/* Top Navigation Header */}
      <div className="flex items-center justify-between px-6 py-3.5 border-b border-white/10 bg-[#1a1f33]">
        <div className="text-sm font-mono-tabular text-slate-300">{hud.gameTimeStr}</div>

        <nav className="flex items-center gap-2 md:gap-5">
          {[
            { id: 'characters', label: 'JEYSON VA LUSIYA' },
            { id: 'map', label: 'XARITA' },
            { id: 'journal', label: 'JURNAL' },
            { id: 'progress', label: 'JARAYON' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs md:text-sm font-display font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'text-[#ff4d8d] border-b-2 border-[#ff4d8d]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-sm font-mono-tabular font-bold text-white">
              ${activeStats.cash.toLocaleString()}
            </div>
            <div className="text-[11px] font-mono-tabular text-emerald-400">
              ${activeStats.bank.toLocaleString()}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="O'yinga qaytish"
            className="px-3 py-1.5 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span>Davom etish</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* BODY */}
      <div className="flex-1 overflow-hidden flex">
        {tab === 'map' && (
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Left Vertical Filter Rail */}
            <div className="w-full md:w-14 bg-[#252a3d] border-r border-white/10 flex md:flex-col items-center justify-around md:justify-start py-2 md:py-4 gap-2 shrink-0">
              {[
                { id: 'all', label: 'Barcha hududlar', icon: Compass },
                { id: 'enterable', label: "Kirsa bo'ladigan uylar (To'q ko'k)", icon: Building2 },
                { id: 'missions', label: 'Missiyalar', icon: MapPin },
                { id: 'heists', label: 'Heist va Talash', icon: DollarSign },
                { id: 'activities', label: 'Sport / Baliq / Klub', icon: Dumbbell },
                { id: 'garages', label: 'Tuning va Garaj', icon: Wrench },
                { id: 'shops', label: "Qurol do'koni", icon: ShoppingBag },
                { id: 'properties', label: "Ko'chmas mulk", icon: Home },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    title={btn.label}
                    aria-label={btn.label}
                    onClick={() => setFilter(btn.id as MapFilter)}
                    className={`p-2.5 rounded transition-colors cursor-pointer ${
                      filter === btn.id
                        ? 'bg-white text-[#141726]'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            {/* Interactive Map Viewport of All 6 Leonida Regions */}
            <div className="relative flex-1 bg-[#294052] overflow-hidden p-4 flex items-center justify-center">
              <div className="relative w-full max-w-4xl aspect-[16/10] bg-[#5cb7cc] rounded-lg overflow-hidden border border-white/20 shadow-2xl">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
                  <rect x="0" y="0" width="100" height="72" fill="#cfd6dd" />
                  <path d="M62 0 L100 0 L100 44 L62 44 Z" fill="#89a882" />
                  <rect x="24" y="0" width="38" height="28" fill="#c9c2a3" />
                  <rect x="0" y="25" width="38" height="32" fill="#aab4be" />
                  <rect x="0" y="57" width="44" height="21" fill="#7c9c6b" />
                  <rect x="61" y="38" width="7" height="34" fill="#5cb7cc" />
                  <rect x="68" y="39" width="16" height="29" fill="#e6dec3" />
                  <rect x="84" y="42" width="16" height="58" fill="#46a3ba" />
                  <rect x="0" y="76" width="100" height="24" fill="#52b3ca" />
                  <rect x="0" y="57" width="44" height="21" fill="#7c9c6b" />
                  <circle cx="50" cy="83" r="5.5" fill="#e6dec3" />
                  <circle cx="57" cy="91" r="6.5" fill="#e6dec3" />
                  <circle cx="40" cy="88" r="4.8" fill="#e6dec3" />

                  <line x1="50" y1="5" x2="50" y2="91" stroke="#f8fafc" strokeWidth="1.2" />
                  <line x1="15" y1="52" x2="77" y2="52" stroke="#f8fafc" strokeWidth="1.2" />
                  <line x1="60" y1="65" x2="76" y2="65" stroke="#f8fafc" strokeWidth="1.0" />
                  <line x1="22" y1="71" x2="50" y2="71" stroke="#f8fafc" strokeWidth="1.0" />
                  <line x1="25" y1="30" x2="25" y2="72" stroke="#f8fafc" strokeWidth="1.0" />
                  <line x1="28" y1="16" x2="62" y2="16" stroke="#f8fafc" strokeWidth="1.0" />

                  {/* Dark-Blue (Enterable) & Light-Blue (Decor) Building Footprints */}
                  {hud.buildings.map((b) => {
                    if (filter === 'enterable' && !b.enterable) return null;
                    const cx = toMapPct(b.x);
                    const cy = toMapPct(b.z);
                    const bw = Math.max(1.8, (b.w / (WORLD_HALF_SIZE * 2)) * 100);
                    const bd = Math.max(1.8, (b.d / (WORLD_HALF_SIZE * 2)) * 100);
                    return (
                      <rect
                        key={b.id}
                        x={cx - bw / 2}
                        y={cy - bd / 2}
                        width={bw}
                        height={bd}
                        fill={b.enterable ? '#1d4ed8' : '#93c5fd'}
                        stroke={b.enterable ? '#ffffff' : '#60a5fa'}
                        strokeWidth={b.enterable ? '0.35' : '0.2'}
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedBldId(b.id);
                          setSelectedLocId(null);
                        }}
                      />
                    );
                  })}

                  {/* Active GPS Route */}
                  {hud.waypoint && (
                    <line
                      x1={toMapPct(hud.playerX)}
                      y1={toMapPct(hud.playerZ)}
                      x2={toMapPct(hud.waypoint.x)}
                      y2={toMapPct(hud.waypoint.z)}
                      stroke="#2dd4bf"
                      strokeWidth="1.1"
                      strokeDasharray="2 1.5"
                    />
                  )}
                </svg>

                {/* Region Typography Watermarks */}
                <div className="absolute top-[7%] left-[37%] text-xs md:text-sm font-display font-bold text-slate-800 pointer-events-none">
                  AMBROSIA
                </div>
                <div className="absolute top-[9%] right-[12%] text-xs md:text-sm font-display font-bold text-emerald-950 pointer-events-none">
                  MOUNT KALAGA
                </div>
                <div className="absolute top-[33%] left-[9%] text-xs md:text-sm font-display font-bold text-slate-800 pointer-events-none">
                  PORT GELLHORN
                </div>
                <div className="absolute top-[40%] left-[44%] text-sm md:text-base font-display font-bold text-slate-900 pointer-events-none">
                  VICE CITY
                </div>
                <div className="absolute top-[55%] right-[17%] text-xs md:text-sm font-display font-bold text-slate-900 pointer-events-none">
                  VICE BEACH
                </div>
                <div className="absolute bottom-[25%] left-[12%] text-xs md:text-sm font-display font-bold text-emerald-950 pointer-events-none">
                  GRASSRIVERS
                </div>
                <div className="absolute bottom-[6%] left-[25%] text-xs md:text-sm font-display font-bold text-white hud-text-shadow pointer-events-none">
                  LEONIDA KEYS
                </div>

                {/* Dark-Blue / Light-Blue Building Map Legend */}
                <div
                  data-testid="map-building-legend"
                  className="absolute bottom-2 right-2 bg-[#0c0f19]/90 border border-white/20 rounded px-2.5 py-1.5 flex items-center gap-3 text-[11px] font-display text-slate-100"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#1d4ed8] border border-white inline-block" />
                    To‘q ko‘k: Kiriladigan ({enterableCount})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#93c5fd] inline-block" />
                    Och ko‘k: Dekoratsiya
                  </span>
                </div>

                {/* Location Pins */}
                {filter !== 'enterable' &&
                  filteredLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        setSelectedLocId(loc.id);
                        setSelectedBldId(null);
                      }}
                      style={{
                        left: `${toMapPct(loc.x)}%`,
                        top: `${toMapPct(loc.z)}%`,
                        backgroundColor: loc.color,
                      }}
                      title={loc.name}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-white text-[#0f172a] font-display font-bold text-[10px] flex items-center justify-center shadow-md hover:scale-115 transition-transform cursor-pointer"
                    >
                      {loc.name[0]}
                    </button>
                  ))}

                {/* Player Live Pin */}
                <div
                  style={{
                    left: `${toMapPct(hud.playerX)}%`,
                    top: `${toMapPct(hud.playerZ)}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#ff4d8d] shadow-lg pointer-events-none"
                  title="Sizning joylashuvingiz"
                />
              </div>

              {/* Right Details Card */}
              <div className="hidden lg:flex flex-col justify-between w-72 ml-4 bg-[#1a1f33] border border-white/10 rounded-lg p-4 h-full max-h-[520px]">
                {selectedBld ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-display text-[#ff4d8d] uppercase">
                        {REGION_META[selectedBld.region].name}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-display font-bold ${
                          selectedBld.enterable
                            ? 'bg-[#1d4ed8] text-white'
                            : 'bg-[#93c5fd] text-slate-900'
                        }`}
                      >
                        {selectedBld.enterable ? 'KIRSA BO‘LADI' : 'DEKORATSIYA'}
                      </span>
                    </div>
                    <h3 className="text-lg font-display font-bold text-white">
                      {selectedBld.name}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {selectedBld.enterable
                        ? selectedBld.buildingType === 'safehouse'
                          ? 'Shaxsiy uy: kiyim almashtirish, uxlab saqlash, televizor va muzlatkich.'
                          : selectedBld.hasSafe
                            ? `Ichida seyf bor ($${(selectedBld.safeAmount ?? 0).toLocaleString()}). Razvedka qilib o‘g‘irlash mumkin.`
                            : 'Eshigi ochiq bino — [F] tugmasi orqali ichkariga kirish mumkin.'
                        : 'Shunchaki shahar dekoratsiyasi — ichiga kirib bo‘lmaydi.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onSetWaypoint(selectedBld.x, selectedBld.z, selectedBld.name);
                        onClose();
                      }}
                      className="w-full py-2.5 rounded bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#09121a] font-display font-bold text-xs cursor-pointer"
                    >
                      Marshrut belgilash (GPS)
                    </button>
                  </div>
                ) : selectedLoc ? (
                  <div className="space-y-3">
                    <div className="text-xs font-display text-[#ff4d8d] uppercase">
                      {REGION_META[selectedLoc.region].name}
                    </div>
                    <h3 className="text-lg font-display font-bold text-white">
                      {selectedLoc.name}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {selectedLoc.description}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onSetWaypoint(selectedLoc.x, selectedLoc.z, selectedLoc.name);
                        onClose();
                      }}
                      className="w-full py-2.5 rounded bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#09121a] font-display font-bold text-xs cursor-pointer"
                    >
                      Marshrut belgilash (GPS)
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">Nuqtani tanlang</div>
                )}

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={onRestart}
                    className="w-full py-2 rounded bg-white/10 hover:bg-white/15 text-xs font-display font-semibold cursor-pointer"
                  >
                    O‘yinni qayta boshlash
                  </button>
                  <button
                    type="button"
                    onClick={onTitle}
                    className="w-full py-2 rounded bg-white/5 hover:bg-white/10 text-xs font-display text-slate-300 cursor-pointer"
                  >
                    Bosh menyuga chiqish
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'characters' && (
          <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full space-y-6">
            <h2 className="text-2xl font-display font-bold">
              Bosh Qahramonlar — Bonnie va Clyde Juftligi
            </h2>
            <div className="grid md:grid-cols-2 gap-6">
              {[hud.jason, hud.lucia].map((ch) => {
                const isActive = hud.activeChar === ch.id;
                return (
                  <div
                    key={ch.id}
                    className={`p-6 rounded-lg border ${
                      isActive
                        ? 'bg-[#1f263d] border-[#ff4d8d]'
                        : 'bg-[#1a1f33] border-white/10'
                    } space-y-4`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-xl font-display font-bold text-white">{ch.name}</h3>
                        <div className="text-xs text-slate-300 mt-0.5">{ch.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSwitchChar(ch.id)}
                        className={`px-3.5 py-1.5 rounded text-xs font-display font-bold cursor-pointer ${
                          isActive
                            ? 'bg-[#ff4d8d] text-white'
                            : 'bg-white/10 hover:bg-white/20 text-slate-200'
                        }`}
                      >
                        {isActive ? 'Faol qahramon' : 'Tanlash'}
                      </button>
                    </div>
                    <div className="text-xs text-purple-300 bg-purple-950/40 border border-purple-500/20 p-3 rounded">
                      <span className="font-bold">Maxsus qobiliyat [E]: {ch.specialName}</span>
                      <div className="text-slate-300 mt-1">{ch.specialDesc}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-center text-xs">
                      <div className="bg-black/25 p-2.5 rounded">
                        <div className="text-slate-400">Salomatlik</div>
                        <div className="font-mono-tabular font-bold text-pink-400 text-base">
                          {Math.round(ch.hp)}
                        </div>
                      </div>
                      <div className="bg-black/25 p-2.5 rounded">
                        <div className="text-slate-400">Chidamlilik</div>
                        <div className="font-mono-tabular font-bold text-teal-400 text-base">
                          {Math.round(ch.maxStamina)}
                        </div>
                      </div>
                      <div className="bg-black/25 p-2.5 rounded">
                        <div className="text-slate-400">Kuch / Tashqi ko‘rinish</div>
                        <div className="font-mono-tabular font-bold text-amber-400 text-sm">
                          Lv.{ch.strengthLevel} · {ch.hairstyle}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'journal' && (
          <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full grid lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h2 className="text-xl font-display font-bold">Missiyalar va Heistlar</h2>
              {MISSIONS.map((m) => {
                const done = hud.completedMissionIds.includes(m.id);
                const active = hud.activeMission?.id === m.id;
                return (
                  <div
                    key={m.id}
                    className={`p-4 rounded-lg border ${
                      active
                        ? 'bg-[#222842] border-[#ff4d8d]'
                        : 'bg-[#1a1f33] border-white/10'
                    } space-y-2`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-display font-bold text-white">
                        {m.title} <span className="text-xs text-slate-400">· {m.giver}</span>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                        +${m.rewardCash.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{m.summary}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400">
                        {REGION_META[m.region].name}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectMission(m.id)}
                        className="px-3 py-1 rounded bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#09121a] text-xs font-display font-bold cursor-pointer"
                      >
                        {done ? 'Qayta o‘ynash' : active ? 'Davom ettirish' : 'Boshlash'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-display font-bold">
                LeonidaGram — Jonli Ijtimoiy Tarmoq
              </h2>
              <div className="space-y-3">
                {hud.socialFeed.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 rounded-lg bg-[#1a1f33] border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-white">{post.author}</span>{' '}
                        <span className="text-slate-400">{post.handle}</span>
                      </div>
                      <span className="text-slate-400">{post.time}</span>
                    </div>
                    <div className="text-xs text-pink-300">{post.location}</div>
                    <p className="text-sm text-slate-100">{post.text}</p>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">
                      ♥ {post.likes.toLocaleString()} · {post.tag}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'progress' && (
          <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full space-y-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Bajarilgan missiyalar', val: `${hud.completedMissionIds.length} / ${MISSIONS.length}` },
                { label: 'Yashirin bo‘g‘ishlar', val: String(hud.stealthedCount) },
                { label: 'Yashirilgan jasadlar', val: String(hud.bodiesHidden) },
                { label: 'Ovlash / Mashq', val: `${hud.fishCaught} baliq · ${hud.gymReps} mashq` },
              ].map((st) => (
                <div key={st.label} className="bg-[#1a1f33] border border-white/10 p-4 rounded-lg">
                  <div className="text-xs text-slate-400">{st.label}</div>
                  <div className="text-xl font-display font-bold font-mono-tabular text-white mt-1">
                    {st.val}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-display font-bold">Ko‘chmas Mulk (Kunlik Daromad)</h2>
              <div className="grid md:grid-cols-2 gap-4">
                {hud.properties.map((prop) => (
                  <div
                    key={prop.id}
                    className="p-4 rounded-lg bg-[#1a1f33] border border-white/10 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-display font-bold text-white">{prop.name}</div>
                      <div className="text-xs text-slate-300 mt-0.5">{prop.description}</div>
                      <div className="text-xs text-emerald-400 font-mono-tabular mt-1">
                        Kunlik daromad: +${prop.incomePerDay.toLocaleString()}
                      </div>
                    </div>
                    {prop.owned ? (
                      <span className="text-xs font-display font-bold text-teal-300 shrink-0">
                        Sizniki
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onBuyProperty(prop.id)}
                        className="px-3.5 py-2 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white text-xs font-display font-bold shrink-0 cursor-pointer"
                      >
                        ${prop.price.toLocaleString()}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden">
              <Crosshair />
              <Search />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
