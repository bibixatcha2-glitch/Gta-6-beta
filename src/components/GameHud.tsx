import React, { useEffect, useRef } from 'react';
import {
  Car,
  CloudRain,
  Crosshair,
  Eye,
  EyeOff,
  Fuel,
  Map as MapIcon,
  Pause,
  Shield,
  Shirt,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { isWaterAt } from '../game/worldData';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onPause: () => void;
  onSwitchChar: () => void;
  onSelectWeapon: (id: HudSnapshot['activeWeapon']['id']) => void;
  onToggleMask: () => void;
  onCycleWeather: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onOpenMap,
  onPause,
  onSwitchChar,
  onSelectWeapon,
  onToggleMask,
  onCycleWeather,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const activeStats = hud.activeChar === 'jason' ? hud.jason : hud.lucia;

  // Draw live Minimap with dark-blue (enterable) & light-blue (decor) buildings
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#7b8794';
    ctx.fillRect(0, 0, w, h);

    const scale = 1.25;
    const cx = w / 2;
    const cy = h / 2;

    const step = 6;
    for (let py = 0; py < h; py += step) {
      for (let px = 0; px < w; px += step) {
        const wx = hud.playerX + (px - cx) * scale;
        const wz = hud.playerZ + (py - cy) * scale;
        if (isWaterAt(wx, wz)) {
          ctx.fillStyle = '#5bb3c7';
          ctx.fillRect(px, py, step, step);
        } else if (wx > 92 && wz > -50 && wz < 120) {
          ctx.fillStyle = '#cbd5c0';
          ctx.fillRect(px, py, step, step);
        } else {
          ctx.fillStyle = '#9ea6b0';
          ctx.fillRect(px, py, step, step);
        }
      }
    }

    const toMini = (wx: number, wz: number) => ({
      x: cx + (wx - hud.playerX) / scale,
      y: cy + (wz - hud.playerZ) / scale,
    });

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    const drawRoad = (x1: number, z1: number, x2: number, z2: number) => {
      const p1 = toMini(x1, z1);
      const p2 = toMini(x2, z2);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    };
    drawRoad(0, -210, 0, 224);
    drawRoad(-190, 10, 145, 10);
    drawRoad(106, -45, 106, 110);
    drawRoad(-45, 80, 110, 80);
    drawRoad(-140, -90, -140, 120);
    drawRoad(-160, 115, 0, 115);

    // Building footprints: Dark Blue = Enterable, Light Blue = Decor
    hud.buildings.forEach((b) => {
      const p = toMini(b.x, b.z);
      const bw = Math.max(4, b.w / scale);
      const bd = Math.max(4, b.d / scale);
      if (p.x + bw < 0 || p.x - bw > w || p.y + bd < 0 || p.y - bd > h) return;
      ctx.fillStyle = b.enterable ? '#1d4ed8' : '#93c5fd';
      ctx.fillRect(p.x - bw / 2, p.y - bd / 2, bw, bd);
      if (b.enterable) {
        ctx.strokeStyle = '#eff6ff';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - bw / 2, p.y - bd / 2, bw, bd);
      }
    });

    // GPS Cyan Route Line to Waypoint
    if (hud.waypoint) {
      const wp = toMini(hud.waypoint.x, hud.waypoint.z);
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(wp.x, wp.y);
      ctx.stroke();

      ctx.fillStyle = '#ff4d8d';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimap entities
    hud.minimapEntities.forEach((ent) => {
      const p = toMini(ent.x, ent.z);
      if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) return;
      ctx.fillStyle = ent.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ent.kind === 'drone' || ent.kind === 'heli' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player Arrow at Center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.waypoint, hud.minimapEntities, hud.buildings]);

  const hpPct = Math.max(0, Math.min(100, (activeStats.hp / activeStats.maxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (activeStats.stamina / activeStats.maxStamina) * 100));
  const specPct = Math.max(0, Math.min(100, (activeStats.special / activeStats.maxSpecial) * 100));

  const faceAlert = hud.policeMemory.faceKnown && !activeStats.wearingMask;
  const outfitAlert = hud.policeMemory.outfitKnown;
  const vehicleAlert = Boolean(hud.policeMemory.knownVehicleId);
  const weaponAlert = Boolean(hud.policeMemory.knownWeaponId);

  const weatherLabel =
    hud.weather === 'sunny' ? 'Quyoshli' : hud.weather === 'sunset' ? 'Shafaq' : 'Neon Yomg‘ir';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {hpPct < 30 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.55)',
          }}
        />
      )}

      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT: Vitals + 6-Star Wanted + Witness 911 Alert + Toast */}
        <div className="flex flex-col gap-2 w-60">
          <div className="space-y-1.5 bg-[#0c0f19]/75 px-2.5 py-2 rounded border border-white/10">
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0 fill-[#ff5c93]">
                <path d="M12 21s-7-4.5-9.5-8.7C.5 8.8 2.8 4.5 6.8 4.5c2.1 0 4 1.1 5.2 2.9 1.2-1.8 3.1-2.9 5.2-2.9 4 0 6.3 4.3 4.3 7.8C19 16.5 12 21 12 21z" />
              </svg>
              <div className="flex-1 h-2 bg-black/55 rounded-xs overflow-hidden flex gap-0.5">
                <div
                  className="h-full bg-[#ff5c93] transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-pink-200 w-7 text-right">
                {Math.round(activeStats.hp)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0 fill-[#2dd4bf]">
                <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
              </svg>
              <div className="flex-1 h-2 bg-black/55 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#2dd4bf] transition-all duration-100"
                  style={{ width: `${stamPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-teal-200 w-7 text-right">
                {Math.round(activeStats.stamina)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0 fill-[#a855f7]">
                <path d="M12 5C6.5 5 2 12 2 12s4.5 7 10 7 10-7 10-7-4.5-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z" />
              </svg>
              <div className="flex-1 h-2 bg-black/55 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#a855f7] transition-all duration-100"
                  style={{ width: `${specPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-purple-200 w-7 text-right">
                {Math.round(activeStats.special)}
              </span>
            </div>

            {activeStats.armor > 0 && (
              <div className="flex items-center gap-2 pt-0.5">
                <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <div className="flex-1 h-1.5 bg-black/55 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${Math.min(100, activeStats.armor)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-tabular text-sky-200 w-7 text-right">
                  {Math.round(activeStats.armor)}
                </span>
              </div>
            )}
          </div>

          {/* Witness 911 Call Countdown */}
          {hud.witnessAlert?.active && (
            <div className="bg-[#231018]/95 border border-amber-400/70 px-3 py-2 rounded shadow-lg">
              <div className="flex items-center justify-between text-xs font-display font-bold text-amber-300">
                <span>GUVOH: 911 QO‘NG‘IROQ!</span>
                <span className="font-mono-tabular text-white">
                  {hud.witnessAlert.timeRemaining.toFixed(1)}s
                </span>
              </div>
              <div className="text-[11px] text-slate-200 mt-0.5">
                {hud.witnessAlert.witnessName} politsiyaga xabar bermoqda — to‘xtating [G] yoki niqob taqing [N]!
              </div>
            </div>
          )}

          {/* 6-Star Police Wanted Level */}
          {hud.wantedStars > 0 && (
            <div className="bg-[#0c0f19]/88 border border-red-500/45 px-2.5 py-1.5 rounded">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5, 6].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= hud.wantedStars
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
              <div className="text-[11px] font-display text-red-300 mt-1">
                {hud.policeAlertLabel}
                {hud.activeDrones > 0 ? ` · ${hud.activeDrones} Dron` : ''}
                {hud.activeHelis > 0 ? ` · ${hud.activeHelis} Vertolyot` : ''}
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {hud.toastText && (
            <div className="bg-[#0e1320]/94 border border-white/15 px-3 py-2.5 rounded shadow-lg">
              {hud.toastTitle && (
                <div className="text-xs font-display font-bold text-[#ff4d8d]">
                  {hud.toastTitle}
                </div>
              )}
              <div className="text-xs text-slate-200 leading-snug mt-0.5">
                {hud.toastText}
              </div>
            </div>
          )}
        </div>

        {/* TOP-CENTER: Horizontal Compass Ribbon */}
        <div className="hidden md:flex flex-col items-center">
          <div className="relative w-80 h-8 bg-[#0c0f19]/65 border-b border-white/25 rounded-sm overflow-hidden flex items-center justify-center">
            <div className="w-0.5 h-3 bg-white absolute top-0 left-1/2 -translate-x-1/2" />
            <div className="flex items-center justify-between w-full px-5 text-[11px] font-display tracking-widest text-slate-300">
              <span>W</span>
              <span>N</span>
              <span>E</span>
              <span>S</span>
            </div>
            {hud.compassMarkers.slice(0, 3).map((m) => {
              const clampedOffset = Math.max(-135, Math.min(135, (m.bearingDeg / 90) * 120));
              return (
                <div
                  key={m.id}
                  className="absolute top-1 flex flex-col items-center -translate-x-1/2"
                  style={{ left: `calc(50% + ${clampedOffset}px)` }}
                >
                  <span
                    className="px-1.5 py-0.5 rounded-sm text-[10px] font-display font-bold text-white leading-none"
                    style={{ backgroundColor: m.color }}
                  >
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
          {hud.compassMarkers[0] && (
            <div className="text-[11px] font-mono-tabular text-white hud-text-shadow mt-0.5">
              {hud.compassMarkers[0].distanceMiles} · {hud.waypoint?.label}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Active Character, Mask, Weather, Map, Cash */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onSwitchChar}
              title="Qahramonni almashtirish [Q]"
              className="px-2.5 py-1.5 rounded bg-[#0c0f19]/85 border border-white/15 hover:border-[#ff4d8d] text-xs font-display font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              {activeStats.name} <span className="text-slate-400">[Q]</span>
            </button>
            <button
              type="button"
              onClick={onToggleMask}
              title="Niqob taqish / yechish [N]"
              className={`px-2 py-1.5 rounded border text-xs font-display font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                activeStats.wearingMask
                  ? 'bg-[#2dd4bf]/90 border-[#2dd4bf] text-[#081318]'
                  : 'bg-[#0c0f19]/85 border-white/15 hover:border-white/40 text-slate-100'
              }`}
            >
              {activeStats.wearingMask ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>[N]</span>
            </button>
            <button
              type="button"
              onClick={onCycleWeather}
              title={`Ob-havo: ${weatherLabel}`}
              className="px-2 py-1.5 rounded bg-[#0c0f19]/85 border border-white/15 hover:border-[#38bdf8] text-slate-100 text-xs font-display flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {hud.weather === 'sunny' && <Sun className="w-3.5 h-3.5 text-amber-300" />}
              {hud.weather === 'sunset' && <Sunset className="w-3.5 h-3.5 text-orange-400" />}
              {hud.weather === 'neon_rain' && <CloudRain className="w-3.5 h-3.5 text-cyan-300" />}
              <span className="hidden sm:inline">{weatherLabel}</span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Xaritani ochish"
              title="Xarita [M]"
              className="p-2 rounded bg-[#0c0f19]/85 border border-white/15 hover:border-white/40 text-slate-100 cursor-pointer"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
              className="p-2 rounded bg-[#0c0f19]/85 border border-white/15 hover:border-white/40 text-slate-100 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pauza"
              title="Pauza [P]"
              className="p-2 rounded bg-[#0c0f19]/85 border border-white/15 hover:border-white/40 text-slate-100 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="text-right hud-text-shadow">
            <div className="text-lg font-display font-bold font-mono-tabular text-emerald-400 leading-tight">
              ${activeStats.cash.toLocaleString()}
            </div>
            <div className="text-xs font-display text-slate-200">
              {hud.regionName} · {hud.gameTimeStr}
            </div>
          </div>

          {!hud.inVehicle && (
            <div className="flex items-center gap-1 pointer-events-auto">
              {hud.weapons
                .filter((w) => w.unlocked)
                .map((w, idx) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeapon(w.id)}
                    className={`px-2 py-1 rounded text-[11px] font-display border cursor-pointer transition-colors ${
                      hud.activeWeapon.id === w.id
                        ? 'bg-[#ff4d8d]/90 border-[#ff4d8d] text-white'
                        : 'bg-[#0c0f19]/80 border-white/15 text-slate-300 hover:border-white/40'
                    }`}
                  >
                    {idx + 1}. {w.id.toUpperCase()}
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* CENTER CROSSHAIR */}
      {!hud.inVehicle && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-white/90 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
        </div>
      )}

      {/* BOTTOM ROW */}
      <div className="flex items-end justify-between gap-4">
        {/* BOTTOM-LEFT: Minimap + Mission */}
        <div className="flex flex-col gap-1.5">
          <div className="relative w-fit rounded-md overflow-hidden border-2 border-white/25 shadow-xl bg-[#0c0f19]">
            <canvas ref={minimapRef} width={196} height={132} className="block" />
            <div className="absolute top-1.5 left-2 text-[10px] font-display font-bold text-white hud-text-shadow">
              {hud.regionName}
            </div>
            <div className="absolute bottom-1 right-2 text-[10px] font-mono-tabular text-teal-200 hud-text-shadow">
              {hud.inVehicle
                ? `${Math.round(Math.abs(hud.inVehicle.speed) * 3.2)} km/soat`
                : hud.stance === 'crawling'
                  ? 'Emaklash [C]'
                  : hud.stance === 'crouching'
                    ? 'Egilgan [C]'
                    : hud.inCover
                      ? 'Devor panasi [V]'
                      : 'Tik [C]'}
            </div>
          </div>

          {hud.activeMission && (
            <div className="max-w-xs bg-[#0c0f19]/85 border border-white/15 px-3 py-1.5 rounded text-xs text-slate-100">
              <span className="font-display font-bold text-[#ff4d8d]">
                {hud.activeMission.title}:{' '}
              </span>
              <span className="text-slate-200">{hud.activeMission.objectiveText}</span>
            </div>
          )}
        </div>

        {/* BOTTOM-CENTER: Action Prompts + Subtitles + Police Memory 4-Icon Strip */}
        <div className="flex flex-col items-center gap-2 max-w-xl text-center">
          {(hud.nearbyStealthPrompt ||
            hud.nearbyBodyHidePrompt ||
            hud.nearbyGasStation ||
            hud.nearbyBuilding ||
            hud.nearbyLocation) && (
            <div className="bg-[#0c0f19]/92 border border-[#2dd4bf]/60 px-4 py-1.5 rounded text-xs font-display font-semibold text-teal-200">
              {hud.nearbyStealthPrompt ??
                (hud.nearbyBodyHidePrompt
                  ? '[H] Jasadni butalar orasiga yashirish'
                  : hud.nearbyGasStation
                    ? "[F] RON Yoqilg'i quyish ($80 · 100%)"
                    : hud.nearbyBuilding
                      ? `[F] ${hud.nearbyBuilding.name} — ichiga kirish`
                      : hud.nearbyLocation?.actionLabel)}
            </div>
          )}

          {hud.activeCall && (
            <div className="bg-black/75 px-4 py-2 rounded text-sm text-white hud-text-shadow">
              {hud.activeCall.subtitle}
            </div>
          )}

          {/* Bottom Police Memory Icons (Yuz · Kiyim · Mashina · Qurol) */}
          <div
            data-testid="police-memory-bar"
            className="bg-[#0c0f19]/90 border border-white/15 rounded px-3 py-1.5 flex items-center gap-3 text-[11px] font-display"
          >
            <span className="text-slate-400 uppercase tracking-wider text-[10px] hidden sm:inline">
              Politsiya xotirasi:
            </span>
            <div
              className={`flex items-center gap-1 ${
                activeStats.wearingMask
                  ? 'text-teal-300'
                  : faceAlert
                    ? 'text-rose-400 font-bold'
                    : 'text-slate-300'
              }`}
              title="Yuz tanilishi"
            >
              {activeStats.wearingMask ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>
                Yuz: {activeStats.wearingMask ? 'Niqobda' : faceAlert ? 'Tanildi!' : "Noma'lum"}
              </span>
            </div>

            <div
              className={`flex items-center gap-1 ${
                outfitAlert ? 'text-amber-300 font-bold' : 'text-slate-300'
              }`}
              title="Kiyim xotirasi"
            >
              <Shirt className="w-3.5 h-3.5" />
              <span>Kiyim: {outfitAlert ? 'Ma’lum' : "Toza"}</span>
            </div>

            <div
              className={`flex items-center gap-1 ${
                vehicleAlert ? 'text-rose-400 font-bold' : 'text-slate-300'
              }`}
              title="Mashina raqami xotirasi"
            >
              <Car className="w-3.5 h-3.5" />
              <span>
                Mashina:{' '}
                {vehicleAlert ? hud.policeMemory.knownVehiclePlate ?? 'Qidiruvda' : 'Toza'}
              </span>
            </div>

            <div
              className={`flex items-center gap-1 ${
                weaponAlert ? 'text-amber-300 font-bold' : 'text-slate-300'
              }`}
              title="Qurol xotirasi"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>
                Qurol:{' '}
                {weaponAlert ? hud.policeMemory.knownWeaponId?.toUpperCase() : 'Toza'}
              </span>
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT: Driving Telemetry OR Vehicle Inspection Card OR Incoming Call */}
        <div className="flex flex-col items-end gap-2 w-72">
          {hud.inVehicle && (
            <div className="w-full bg-[#101420]/92 border border-white/15 rounded px-3 py-2.5 shadow-2xl space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-display tracking-widest text-slate-400">
                    {hud.inVehicle.brand} · {hud.inVehicle.plate}
                  </div>
                  <div className="text-sm font-display font-bold text-white leading-tight">
                    {hud.inVehicle.model}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-mono-tabular font-bold text-[#2dd4bf]">
                    {Math.round(Math.abs(hud.inVehicle.speed) * 3.2)} km/h
                  </div>
                  <div className="text-[10px] text-slate-400">{hud.inVehicle.massKg} kg</div>
                </div>
              </div>

              {/* Fuel Gauge */}
              <div className="flex items-center gap-2 text-[11px]">
                <Fuel
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.inVehicle.fuel < 20 ? 'text-rose-400' : 'text-amber-400'
                  }`}
                />
                <div className="flex-1 h-1.5 bg-black/60 rounded-xs overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      hud.inVehicle.fuel < 20 ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.inVehicle.fuel))}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-slate-200 w-9 text-right">
                  {Math.round(hud.inVehicle.fuel)}%
                </span>
              </div>

              {/* Engine / Body Health */}
              <div className="flex items-center gap-2 text-[11px]">
                <Shield
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.inVehicle.health < 35 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                />
                <div className="flex-1 h-1.5 bg-black/60 rounded-xs overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      hud.inVehicle.health < 35 ? 'bg-rose-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.inVehicle.health))}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-slate-200 w-9 text-right">
                  {Math.round(hud.inVehicle.health)}%
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-300 border-t border-white/10 pt-1">
                <span>[B] Bagaj ({hud.inVehicle.trunkWeapons.length} qurol)</span>
                {hud.inVehicle.hasGpsTracker ? (
                  <span className="text-rose-400 font-bold">GPS Treker Faol!</span>
                ) : (
                  <span className="text-teal-300">[F] Chiqish</span>
                )}
              </div>
            </div>
          )}

          {hud.nearbyVehicle && !hud.inVehicle && (
            <div className="w-full bg-[#101420]/92 border border-white/15 rounded overflow-hidden shadow-2xl">
              <div className="bg-[#2c3344] px-3 py-2 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-display tracking-widest text-slate-300">
                    {hud.nearbyVehicle.brand}
                  </div>
                  <div className="text-base font-display font-bold text-white leading-none">
                    {hud.nearbyVehicle.model}
                  </div>
                </div>
                <span className="text-[11px] font-display font-bold bg-[#ff4d8d] text-white px-2 py-0.5 rounded-xs">
                  [F] Haydash
                </span>
              </div>
              <div className="px-3 py-2 space-y-1 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>KIRISH / BAGAJ</span>
                  <span className="font-semibold text-white">
                    {hud.nearbyVehicle.accessLabel} · [B]
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>BENZIN / HOLAT</span>
                  <span className="font-mono-tabular text-amber-300">
                    {Math.round(hud.nearbyVehicle.fuel)}% · {Math.round(hud.nearbyVehicle.health)}%
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>TREKER</span>
                  <span
                    className={`font-semibold ${
                      hud.nearbyVehicle.hasGpsTracker ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {hud.nearbyVehicle.trackerLabel}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300 border-t border-white/10 pt-1">
                  <span>SOTISH NARXI</span>
                  <span className="font-mono-tabular font-bold text-emerald-400">
                    ${hud.nearbyVehicle.resaleValue.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {hud.activeCall && (
            <div className="w-60 bg-[#141824]/92 border border-white/15 rounded px-3 py-2.5 flex items-center gap-3 shadow-xl">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-sm text-white shrink-0"
                style={{ backgroundColor: hud.activeCall.avatarColor }}
              >
                {hud.activeCall.initials}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-display font-bold text-white truncate">
                  {hud.activeCall.caller}
                </div>
                <div className="text-[11px] font-mono-tabular text-emerald-400">
                  Qo‘ng‘iroq · {hud.activeCall.role}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
