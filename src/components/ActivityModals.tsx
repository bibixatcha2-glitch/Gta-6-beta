import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Eye,
  HeartHandshake,
  LockOpen,
  Package,
  Radio,
  Scissors,
  ShieldAlert,
  Shirt,
  Tv,
  Utensils,
  X,
} from 'lucide-react';
import type {
  BuildingInfo,
  CharacterStats,
  HeistApproach,
  HeistEscape,
  HeistMask,
  HeistPlan,
  HudSnapshot,
  VehicleSpec,
  WeaponId,
  WeaponSpec,
} from '../game/types';
import { FRIDGE_ITEMS, OUTFITS, REGION_META } from '../game/worldData';

export type ActiveActivityModal =
  | null
  | { type: 'fridge' }
  | { type: 'tuning'; vehicle: VehicleSpec }
  | { type: 'gym' }
  | { type: 'fishing' }
  | { type: 'heist'; plan: HeistPlan }
  | { type: 'shop'; weapons: WeaponSpec[]; cash: number }
  | { type: 'club' }
  | { type: 'interior'; building: BuildingInfo; player: CharacterStats; weapons: WeaponSpec[] }
  | { type: 'trunk'; vehicle: VehicleSpec; weapons: WeaponSpec[] };

interface ActivityModalsProps {
  modal: ActiveActivityModal;
  hud: HudSnapshot | null;
  onClose: () => void;
  onConsumeFridge: (id: string) => void;
  onTuneVehicle: (
    id: string,
    colorHex: number,
    turbo: boolean,
    armor: boolean,
    disableTracker: boolean
  ) => void;
  onFinishGym: (reps: number) => void;
  onCatchFish: (cash: number) => void;
  onLaunchHeist: (plan: HeistPlan) => void;
  onBuyWeapon: (id: WeaponId, cost: number) => void;
  onVisitClub: () => void;
  onChangeOutfit: (outfitId: string) => void;
  onSleepAndSave: () => void;
  onWatchTv: () => void;
  onTalkToPartner: () => void;
  onLootSafe: (buildingId: string) => void;
  onScoutBackDoor: (buildingId: string) => void;
  onCustomizeAppearance: (mode: 'tattoo' | 'barber', label: string, cost: number) => void;
  onStashWeapon: (vehicleId: string, weaponId: WeaponId) => void;
  onTakeWeapon: (vehicleId: string, weaponId: WeaponId) => void;
}

export const ActivityModals: React.FC<ActivityModalsProps> = ({
  modal,
  hud,
  onClose,
  onConsumeFridge,
  onTuneVehicle,
  onFinishGym,
  onCatchFish,
  onLaunchHeist,
  onBuyWeapon,
  onVisitClub,
  onChangeOutfit,
  onSleepAndSave,
  onWatchTv,
  onTalkToPartner,
  onLootSafe,
  onScoutBackDoor,
  onCustomizeAppearance,
  onStashWeapon,
  onTakeWeapon,
}) => {
  const [selectedColor, setSelectedColor] = useState(0xff3b7f);
  const [turbo, setTurbo] = useState(true);
  const [armor, setArmor] = useState(false);
  const [disableTracker, setDisableTracker] = useState(true);

  const [gaugePos, setGaugePos] = useState(50);
  const [reps, setReps] = useState(0);
  const [fishMsg, setFishMsg] = useState("Yashil zonada 'Tortish' tugmasini bosing!");

  const [mask, setMask] = useState<HeistMask>('tactical');
  const [approach, setApproach] = useState<HeistApproach>('stealth');
  const [escape, setEscape] = useState<HeistEscape>('car');

  useEffect(() => {
    if (!modal || (modal.type !== 'gym' && modal.type !== 'fishing')) return;
    let dir = 1;
    let val = 10;
    const id = window.setInterval(() => {
      val += dir * 4;
      if (val >= 95) dir = -1;
      if (val <= 5) dir = 1;
      setGaugePos(val);
    }, 35);
    return () => window.clearInterval(id);
  }, [modal]);

  if (!modal) return null;

  const livePlayer = hud
    ? hud.activeChar === 'jason'
      ? hud.jason
      : hud.lucia
    : modal.type === 'interior'
      ? modal.player
      : null;

  const liveWeapons = hud?.weapons ?? (modal.type === 'trunk' || modal.type === 'interior' || modal.type === 'shop' ? modal.weapons : []);

  const liveBuilding =
    modal.type === 'interior'
      ? hud?.buildings.find((b) => b.id === modal.building.id) ?? modal.building
      : null;

  const liveVehicle =
    modal.type === 'trunk'
      ? (hud?.inVehicle?.id === modal.vehicle.id
          ? hud.inVehicle
          : hud?.nearbyVehicle?.id === modal.vehicle.id
            ? hud.nearbyVehicle
            : modal.vehicle)
      : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#141826] border border-white/15 rounded-lg p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-lg font-display font-bold text-white">
            {modal.type === 'fridge' && 'Flamingo Muzlatkich'}
            {modal.type === 'tuning' && `Vice Customs: ${modal.vehicle.brand} ${modal.vehicle.model}`}
            {modal.type === 'gym' && 'Vice Beach Sport Zali'}
            {modal.type === 'fishing' && 'Leonida Keys Baliq Ovlash'}
            {modal.type === 'heist' && 'Bank of Leonida: Heist Rejasi'}
            {modal.type === 'shop' && 'Ammu-Nation Vice City'}
            {modal.type === 'club' && "Boobie Ike's Club"}
            {modal.type === 'interior' && liveBuilding?.name}
            {modal.type === 'trunk' &&
              `Bagaj: ${liveVehicle?.brand} ${liveVehicle?.model} (${liveVehicle?.plate})`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-1.5 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* FRIDGE */}
        {modal.type === 'fridge' && (
          <div className="space-y-2.5">
            {FRIDGE_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onConsumeFridge(item.id);
                  onClose();
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded bg-[#1d2236] hover:bg-[#272e47] border border-white/10 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: item.barColor }}
                  />
                  <span className="font-display font-semibold text-white">{item.name}</span>
                </div>
                <span className="text-xs font-mono-tabular text-teal-300">
                  {item.effectLabel}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* VEHICLE TUNING */}
        {modal.type === 'tuning' && (
          <div className="space-y-4">
            <div>
              <div className="text-xs text-slate-300 mb-2">Kuzov rangi:</div>
              <div className="flex gap-2.5">
                {[0xff3b7f, 0x38bdf8, 0xfacc15, 0x111827, 0x2dd4bf, 0xf8fafc].map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setSelectedColor(col)}
                    className={`w-9 h-9 rounded-full border-2 cursor-pointer ${
                      selectedColor === col ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: `#${col.toString(16).padStart(6, '0')}` }}
                  />
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between p-3 rounded bg-[#1d2236] cursor-pointer">
              <span className="text-sm text-white">Turbo Dvigatel (+Tezlik) · $2,500</span>
              <input
                type="checkbox"
                checked={turbo}
                onChange={(e) => setTurbo(e.target.checked)}
                className="w-4 h-4 accent-[#ff4d8d]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded bg-[#1d2236] cursor-pointer">
              <span className="text-sm text-white">Kuchaytirilgan Bronya (+35) · $2,000</span>
              <input
                type="checkbox"
                checked={armor}
                onChange={(e) => setArmor(e.target.checked)}
                className="w-4 h-4 accent-[#ff4d8d]"
              />
            </label>
            {modal.vehicle.hasGpsTracker && (
              <label className="flex items-center justify-between p-3 rounded bg-[#271822] border border-rose-500/40 cursor-pointer">
                <span className="text-sm text-rose-200 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-rose-400" />
                  GPS-trekerni o‘chirish (Politsiyadan yashirish) · $800
                </span>
                <input
                  type="checkbox"
                  checked={disableTracker}
                  onChange={(e) => setDisableTracker(e.target.checked)}
                  className="w-4 h-4 accent-[#2dd4bf]"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                onTuneVehicle(
                  modal.vehicle.id,
                  selectedColor,
                  turbo,
                  armor,
                  modal.vehicle.hasGpsTracker ? disableTracker : false
                );
                onClose();
              }}
              className="w-full py-3 rounded bg-[#ff4d8d] hover:bg-[#ff337b] font-display font-bold text-white cursor-pointer"
            >
              O‘rnatish ($
              {(
                600 +
                (turbo ? 2500 : 0) +
                (armor ? 2000 : 0) +
                (modal.vehicle.hasGpsTracker && disableTracker ? 800 : 0)
              ).toLocaleString()}
              )
            </button>
          </div>
        )}

        {/* GYM */}
        {modal.type === 'gym' && (
          <div className="space-y-4">
            <div className="text-xs text-slate-300">
              Ko‘rsatkich markazga kelganda bosing! Bajarilgan mashqlar:{' '}
              <strong className="text-teal-300">{reps}</strong>
            </div>
            <div className="relative h-6 bg-[#0b0e17] rounded overflow-hidden border border-white/15">
              <div className="absolute left-[38%] right-[38%] inset-y-0 bg-emerald-500/35" />
              <div
                className="absolute top-0 bottom-0 w-2 bg-[#ff4d8d]"
                style={{ left: `${gaugePos}%` }}
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  if (gaugePos >= 36 && gaugePos <= 64) {
                    setReps((r) => r + 1);
                  }
                }}
                className="flex-1 py-2.5 rounded bg-[#2dd4bf] text-[#09121a] font-display font-bold cursor-pointer"
              >
                Ko‘tarish!
              </button>
              <button
                type="button"
                onClick={() => {
                  onFinishGym(Math.max(1, reps));
                  onClose();
                }}
                className="px-4 py-2.5 rounded bg-white/10 hover:bg-white/20 text-white font-display font-semibold cursor-pointer"
              >
                Tugatish
              </button>
            </div>
          </div>
        )}

        {/* FISHING */}
        {modal.type === 'fishing' && (
          <div className="space-y-4">
            <div className="text-sm text-teal-200">{fishMsg}</div>
            <div className="relative h-6 bg-[#0b0e17] rounded overflow-hidden border border-white/15">
              <div className="absolute left-[40%] right-[40%] inset-y-0 bg-teal-400/35" />
              <div
                className="absolute top-0 bottom-0 w-2 bg-amber-400"
                style={{ left: `${gaugePos}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (gaugePos >= 38 && gaugePos <= 62) {
                  const cash = 450 + Math.round(Math.random() * 350);
                  onCatchFish(cash);
                  setFishMsg(`Ajoyib! Marjen balig'i tutildi (+$${cash})`);
                } else {
                  setFishMsg("Qarmoq bo'sh chiqdi, yana urinib ko'ring!");
                }
              }}
              className="w-full py-2.5 rounded bg-[#2dd4bf] text-[#09121a] font-display font-bold cursor-pointer"
            >
              Qarmoqni tortish
            </button>
          </div>
        )}

        {/* HEIST PLANNER */}
        {modal.type === 'heist' && (
          <div className="space-y-4 text-xs">
            <div>
              <div className="text-slate-300 mb-1.5 font-semibold">1. Niqobni tanlang:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'balaclava', label: 'Qora Balaklava' },
                  { id: 'flamingo', label: 'Flamingo Niqob' },
                  { id: 'tactical', label: 'Taktik Shlem' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMask(m.id as HeistMask)}
                    className={`py-2 px-2 rounded border cursor-pointer ${
                      mask === m.id
                        ? 'bg-[#ff4d8d]/25 border-[#ff4d8d] text-white'
                        : 'bg-[#1d2236] border-white/10 text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-slate-300 mb-1.5 font-semibold">2. Reja va yondashuv:</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setApproach('stealth')}
                  className={`py-2.5 px-3 rounded border cursor-pointer ${
                    approach === 'stealth'
                      ? 'bg-[#2dd4bf]/20 border-[#2dd4bf] text-white'
                      : 'bg-[#1d2236] border-white/10 text-slate-300'
                  }`}
                >
                  Yashirin (+15% ulush)
                </button>
                <button
                  type="button"
                  onClick={() => setApproach('aggressive')}
                  className={`py-2.5 px-3 rounded border cursor-pointer ${
                    approach === 'aggressive'
                      ? 'bg-[#ff4d8d]/25 border-[#ff4d8d] text-white'
                      : 'bg-[#1d2236] border-white/10 text-slate-300'
                  }`}
                >
                  Ochiq hujum (6 yulduz)
                </button>
              </div>
            </div>

            <div>
              <div className="text-slate-300 mb-1.5 font-semibold">3. Qochish yo‘li:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'car', label: 'Sportkar' },
                  { id: 'boat', label: 'Tezkor Qayiq' },
                  { id: 'heli', label: 'Vertolyot' },
                ].map((esc) => (
                  <button
                    key={esc.id}
                    type="button"
                    onClick={() => setEscape(esc.id as HeistEscape)}
                    className={`py-2 px-2 rounded border cursor-pointer ${
                      escape === esc.id
                        ? 'bg-[#a855f7]/25 border-[#a855f7] text-white'
                        : 'bg-[#1d2236] border-white/10 text-slate-300'
                    }`}
                  >
                    {esc.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onLaunchHeist({ mask, approach, escape });
                onClose();
              }}
              className="w-full py-3 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white font-display font-bold text-sm cursor-pointer"
            >
              Heistni boshlash ($48,000+ o‘lja)
            </button>
          </div>
        )}

        {/* AMMU-NATION */}
        {modal.type === 'shop' && (
          <div className="space-y-2.5">
            <div className="text-xs text-emerald-400 font-mono-tabular">
              Sizning naqd pulingiz: ${(livePlayer?.cash ?? modal.cash).toLocaleString()}
            </div>
            {[
              { id: 'shotgun' as WeaponId, name: 'Pump Shotgun + 24 patron', cost: 2800 },
              { id: 'rifle' as WeaponId, name: 'Carbine Miltiq + 90 patron', cost: 4500 },
              { id: 'smg' as WeaponId, name: 'Taktik SMG Patronlar', cost: 650 },
            ].map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-3 rounded bg-[#1d2236] border border-white/10"
              >
                <span className="text-sm font-display text-white">{item.name}</span>
                <button
                  type="button"
                  onClick={() => onBuyWeapon(item.id, item.cost)}
                  className="px-3 py-1.5 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white text-xs font-display font-bold cursor-pointer"
                >
                  ${item.cost.toLocaleString()}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* BOOBIE IKE'S CLUB */}
        {modal.type === 'club' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-200 leading-relaxed">
              Boobie Ike, Dre’Quan va Real Dimez sizni VIP lojada kutib olishdi. Klub atmosferasi chidamlilik va maxsus diqqatingizni to‘liq tiklaydi!
            </p>
            <button
              type="button"
              onClick={() => {
                onVisitClub();
                onClose();
              }}
              className="w-full py-3 rounded bg-[#c084fc] hover:bg-[#a855f7] text-[#0b0d14] font-display font-bold cursor-pointer"
            >
              VIP Ziyofat (To‘liq tiklanish)
            </button>
          </div>
        )}

        {/* SEAMLESS DARK-BLUE BUILDING INTERIOR */}
        {modal.type === 'interior' && liveBuilding && livePlayer && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs bg-[#1d2236] px-3 py-2 rounded border border-blue-500/30">
              <span className="text-sky-300 font-display font-semibold">
                {REGION_META[liveBuilding.region].name} · To‘q ko‘k kiriladigan bino
              </span>
              <span className="text-slate-300">
                {livePlayer.name} (${livePlayer.cash.toLocaleString()})
              </span>
            </div>

            {/* Safehouse Actions */}
            {liveBuilding.buildingType === 'safehouse' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-display font-bold text-slate-200 mb-2 flex items-center gap-1.5">
                    <Shirt className="w-4 h-4 text-[#ff4d8d]" />
                    Kiyim almashtirish (Politsiya xotirasini tozalaydi)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFITS.map((opt) => {
                      const active = livePlayer.outfitId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeOutfit(opt.id)}
                          className={`px-3 py-2 rounded border text-xs font-display flex items-center justify-between cursor-pointer ${
                            active
                              ? 'bg-[#ff4d8d]/25 border-[#ff4d8d] text-white font-bold'
                              : 'bg-[#1d2236] border-white/10 text-slate-200 hover:border-white/30'
                          }`}
                        >
                          <span>{opt.name}</span>
                          <span
                            className="w-3 h-3 rounded-full border border-white/40"
                            style={{
                              backgroundColor: `#${opt.shirtHex.toString(16).padStart(6, '0')}`,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSleepAndSave();
                      onClose();
                    }}
                    className="p-3 rounded bg-[#1d2236] hover:bg-[#272f4a] border border-white/10 text-xs font-display font-semibold text-white flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <BedDouble className="w-4 h-4 text-[#2dd4bf]" />
                    Uxlab saqlash (+8h)
                  </button>
                  <button
                    type="button"
                    onClick={onWatchTv}
                    className="p-3 rounded bg-[#1d2236] hover:bg-[#272f4a] border border-white/10 text-xs font-display font-semibold text-white flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-sky-400" />
                    Televizor ko‘rish
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTalkToPartner();
                      onClose();
                    }}
                    className="p-3 rounded bg-[#1d2236] hover:bg-[#272f4a] border border-white/10 text-xs font-display font-semibold text-white flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-[#ff4d8d]" />
                    Sherik bilan suhbat
                  </button>
                </div>

                <div>
                  <div className="text-xs font-display font-bold text-slate-200 mb-2 flex items-center gap-1.5">
                    <Utensils className="w-4 h-4 text-teal-300" />
                    Flamingo Muzlatkich (Ovqatlanish)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {FRIDGE_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onConsumeFridge(item.id)}
                        className="p-2.5 rounded bg-[#1d2236] hover:bg-[#272f4a] border border-white/10 text-left cursor-pointer"
                      >
                        <div className="text-xs font-display font-bold text-white">{item.name}</div>
                        <div className="text-[11px] text-teal-300 mt-0.5">{item.effectLabel}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tattoo & Barber */}
            {(liveBuilding.buildingType === 'barber' || liveBuilding.buildingType === 'tattoo') && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-display font-bold text-slate-200 mb-2 flex items-center gap-1.5">
                    <Scissors className="w-4 h-4 text-sky-400" />
                    Sartaroshxona — Soch turmagi ($250 · Yuz tanilishini tozalaydi)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['Qisqa harbiy', 'Vice Fade', "Uzun to'lqin"].map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => onCustomizeAppearance('barber', style, 250)}
                        className={`p-2.5 rounded border text-xs font-display cursor-pointer ${
                          livePlayer.hairstyle === style
                            ? 'bg-sky-500/25 border-sky-400 text-white font-bold'
                            : 'bg-[#1d2236] border-white/10 text-slate-200 hover:border-white/30'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-display font-bold text-slate-200 mb-2">
                    Tattoo Salon ($400)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['Leonida Flamingo', 'Vice Kobra', 'Key Kompas'].map((tat) => (
                      <button
                        key={tat}
                        type="button"
                        onClick={() => onCustomizeAppearance('tattoo', tat, 400)}
                        className="p-2.5 rounded bg-[#1d2236] hover:bg-[#272f4a] border border-white/10 text-xs font-display text-white cursor-pointer"
                      >
                        {tat}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Robbery / Reconnaissance / Airport / Hotel / Lombard / 24-7 / House */}
            {liveBuilding.hasSafe && (
              <div className="space-y-3 bg-[#1a2033] border border-white/10 p-4 rounded-lg">
                {liveBuilding.buildingType === 'airport' && (
                  <p className="text-xs text-sky-200">
                    Vice City Xalqaro Aeroporti — 131,000 m² o‘yin ichidagi eng katta kiriladigan bino. VIP bagaj bo‘limida maxfiy seyf mavjud.
                  </p>
                )}
                {liveBuilding.hasOwnerNpc && (
                  <div className="flex items-center gap-2 text-xs text-amber-300">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Diqqat: Bino egasi ichkarida — seyf ochilsa politsiyaga qo‘ng‘iroq qilishi mumkin!</span>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => onScoutBackDoor(liveBuilding.id)}
                    disabled={Boolean(liveBuilding.backDoorScouted)}
                    className={`flex-1 py-2.5 px-3 rounded border text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      liveBuilding.backDoorScouted
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 cursor-default'
                        : 'bg-[#111624] hover:bg-[#222944] border-white/20 text-white'
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    {liveBuilding.backDoorScouted
                      ? 'Orqa eshik razvedka qilindi'
                      : 'Orqa eshikni razvedka qilish'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onLootSafe(liveBuilding.id)}
                    disabled={Boolean(liveBuilding.safeLooted)}
                    className={`flex-1 py-2.5 px-3 rounded text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      liveBuilding.safeLooted
                        ? 'bg-slate-700 text-slate-400 cursor-default'
                        : 'bg-[#ff4d8d] hover:bg-[#ff337b] text-white'
                    }`}
                  >
                    <LockOpen className="w-4 h-4" />
                    {liveBuilding.safeLooted
                      ? 'Seyf bo‘shatilgan'
                      : `Seyfni ochish (+$${(liveBuilding.safeAmount ?? 3500).toLocaleString()})`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VEHICLE TRUNK STORAGE */}
        {modal.type === 'trunk' && liveVehicle && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300">
              Politsiya tintuvidan qochish uchun qurollarni mashina bagajiga yashiring yoki kerak paytda qayta oling.
            </p>

            <div>
              <div className="text-xs font-display font-bold text-slate-200 mb-2 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#2dd4bf]" />
                Sizdagi qurollar (Bagajga yashirish)
              </div>
              <div className="space-y-2">
                {liveWeapons
                  .filter((w) => w.unlocked && w.id !== 'fists')
                  .map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between p-2.5 rounded bg-[#1d2236] border border-white/10"
                    >
                      <span className="text-xs font-display font-semibold text-white">{w.name}</span>
                      <button
                        type="button"
                        onClick={() => onStashWeapon(liveVehicle.id, w.id)}
                        className="px-3 py-1 rounded bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#09121a] text-xs font-display font-bold cursor-pointer"
                      >
                        Bagajga solish
                      </button>
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-display font-bold text-slate-200 mb-2">
                Bagajdagi qurollar ({liveVehicle.trunkWeapons.length})
              </div>
              {liveVehicle.trunkWeapons.length === 0 ? (
                <div className="text-xs text-slate-400 bg-[#1d2236]/50 p-3 rounded">
                  Bagaj hozircha bo‘sh.
                </div>
              ) : (
                <div className="space-y-2">
                  {liveVehicle.trunkWeapons.map((wId) => {
                    const spec = liveWeapons.find((w) => w.id === wId);
                    return (
                      <div
                        key={wId}
                        className="flex items-center justify-between p-2.5 rounded bg-[#1d2236] border border-amber-400/30"
                      >
                        <span className="text-xs font-display font-semibold text-amber-200">
                          {spec?.name ?? wId.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => onTakeWeapon(liveVehicle.id, wId)}
                          className="px-3 py-1 rounded bg-[#ff4d8d] hover:bg-[#ff337b] text-white text-xs font-display font-bold cursor-pointer"
                        >
                          Olish
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
