import { useEffect, useRef, useState } from 'react';
import { ActivityModals, type ActiveActivityModal } from './components/ActivityModals';
import { GameHud } from './components/GameHud';
import { GameOverModal } from './components/GameOverModal';
import { PauseMapModal } from './components/PauseMapModal';
import { TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio';
import { LeonidaEngine } from './game/GameEngine';
import type { BuildingInfo, CharacterId, HudSnapshot, VehicleSpec } from './game/types';

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LeonidaEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [selectedTitleChar, setSelectedTitleChar] = useState<CharacterId>('jason');
  const [muted, setMuted] = useState(false);
  const [pauseTab, setPauseTab] = useState<'characters' | 'map' | 'journal' | 'progress'>('map');
  const [activityModal, setActivityModal] = useState<ActiveActivityModal>(null);

  const callbacksRef = useRef({
    onHudUpdate: (snap: HudSnapshot) => setHud(snap),
    onOpenFridge: () => {
      engineRef.current?.setPhase('paused');
      setActivityModal({ type: 'fridge' });
    },
    onOpenTuning: (vehicle: VehicleSpec) => {
      engineRef.current?.setPhase('paused');
      setActivityModal({ type: 'tuning', vehicle });
    },
    onOpenGym: () => {
      engineRef.current?.setPhase('paused');
      setActivityModal({ type: 'gym' });
    },
    onOpenFishing: () => {
      engineRef.current?.setPhase('paused');
      setActivityModal({ type: 'fishing' });
    },
    onOpenHeistPlan: () => {
      engineRef.current?.setPhase('paused');
      setActivityModal((prev) =>
        prev ?? { type: 'heist', plan: { mask: 'tactical', approach: 'stealth', escape: 'car' } }
      );
    },
    onOpenShop: () => {
      engineRef.current?.setPhase('paused');
      setHud((cur) => {
        if (cur) {
          const cash = cur.activeChar === 'jason' ? cur.jason.cash : cur.lucia.cash;
          setActivityModal({ type: 'shop', weapons: cur.weapons, cash });
        }
        return cur;
      });
    },
    onOpenClub: () => {
      engineRef.current?.setPhase('paused');
      setActivityModal({ type: 'club' });
    },
    onOpenBuildingInterior: (building: BuildingInfo) => {
      setHud((cur) => {
        if (cur) {
          const player = cur.activeChar === 'jason' ? cur.jason : cur.lucia;
          setActivityModal({
            type: 'interior',
            building,
            player,
            weapons: cur.weapons,
          });
        }
        return cur;
      });
    },
    onOpenTrunk: (vehicle: VehicleSpec) => {
      setHud((cur) => {
        if (cur) {
          setActivityModal({
            type: 'trunk',
            vehicle,
            weapons: cur.weapons,
          });
        }
        return cur;
      });
    },
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new LeonidaEngine(el, {
      onHudUpdate: (snap) => callbacksRef.current.onHudUpdate(snap),
      onOpenFridge: () => callbacksRef.current.onOpenFridge(),
      onOpenTuning: (v) => callbacksRef.current.onOpenTuning(v),
      onOpenGym: () => callbacksRef.current.onOpenGym(),
      onOpenFishing: () => callbacksRef.current.onOpenFishing(),
      onOpenHeistPlan: () => callbacksRef.current.onOpenHeistPlan(),
      onOpenShop: () => callbacksRef.current.onOpenShop(),
      onOpenClub: () => callbacksRef.current.onOpenClub(),
      onOpenBuildingInterior: (b) => callbacksRef.current.onOpenBuildingInterior(b),
      onOpenTrunk: (v) => callbacksRef.current.onOpenTrunk(v),
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    const onKeyM = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setHud((cur) => {
          if (!cur) return cur;
          if (cur.phase === 'playing') {
            setPauseTab('map');
            engine.setPhase('paused');
          } else if (cur.phase === 'paused') {
            setActivityModal(null);
            engine.setPhase('playing');
          }
          return cur;
        });
      }
    };
    window.addEventListener('keydown', onKeyM);

    return () => {
      window.removeEventListener('keydown', onKeyM);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.startGame();
    if (selectedTitleChar === 'lucia') {
      eng.switchCharacter('lucia');
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const closeActivity = () => {
    setActivityModal(null);
    engineRef.current?.setPhase('playing');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0d0f18]">
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="w-full h-full block"
      />

      {hud?.phase === 'title' && (
        <TitleScreen
          selectedChar={selectedTitleChar}
          onSelectChar={setSelectedTitleChar}
          onStart={handleStart}
        />
      )}

      {hud?.phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenMap={() => {
            setPauseTab('map');
            engineRef.current?.setPhase('paused');
          }}
          onPause={() => {
            setPauseTab('characters');
            engineRef.current?.setPhase('paused');
          }}
          onSwitchChar={() => engineRef.current?.switchCharacter()}
          onSelectWeapon={(wId) => engineRef.current?.selectWeapon(wId)}
          onToggleMask={() => engineRef.current?.toggleMask()}
          onCycleWeather={() => engineRef.current?.cycleWeather()}
        />
      )}

      {hud?.phase === 'paused' && !activityModal && (
        <PauseMapModal
          hud={hud}
          initialTab={pauseTab}
          onClose={() => engineRef.current?.setPhase('playing')}
          onRestart={() => engineRef.current?.resetWorldState('playing')}
          onTitle={() => engineRef.current?.resetWorldState('title')}
          onSwitchChar={(id) => engineRef.current?.switchCharacter(id)}
          onSetWaypoint={(x, z, label) => engineRef.current?.setWaypoint(x, z, label)}
          onSelectMission={(mId) => engineRef.current?.selectMission(mId)}
          onBuyProperty={(pId) => engineRef.current?.buyProperty(pId)}
        />
      )}

      <ActivityModals
        modal={activityModal}
        hud={hud}
        onClose={closeActivity}
        onConsumeFridge={(id) => engineRef.current?.consumeFridgeItem(id)}
        onTuneVehicle={(id, col, t, a, dt) =>
          engineRef.current?.tuneVehicle(id, col, t, a, dt)
        }
        onFinishGym={(reps) => engineRef.current?.recordGymSession(reps)}
        onCatchFish={(cash) => engineRef.current?.recordFishCatch(cash)}
        onLaunchHeist={(plan) => {
          engineRef.current?.setHeistPlan(plan);
          engineRef.current?.launchBankHeist();
        }}
        onBuyWeapon={(wId, cost) => engineRef.current?.buyWeapon(wId, cost)}
        onVisitClub={() => engineRef.current?.visitClub()}
        onChangeOutfit={(oId) => engineRef.current?.changeOutfit(oId)}
        onSleepAndSave={() => engineRef.current?.sleepAndSave()}
        onWatchTv={() => engineRef.current?.watchTv()}
        onTalkToPartner={() => engineRef.current?.talkToPartner()}
        onLootSafe={(bId) => engineRef.current?.lootBuildingSafe(bId)}
        onScoutBackDoor={(bId) => engineRef.current?.scoutBuildingBackDoor(bId)}
        onCustomizeAppearance={(mode, label, cost) =>
          engineRef.current?.customizeAppearance(mode, label, cost)
        }
        onStashWeapon={(vId, wId) => engineRef.current?.stashWeaponToTrunk(vId, wId)}
        onTakeWeapon={(vId, wId) => engineRef.current?.takeWeaponFromTrunk(vId, wId)}
      />

      {hud?.phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          onRestart={() => engineRef.current?.resetWorldState('playing')}
          onTitle={() => engineRef.current?.resetWorldState('title')}
        />
      )}
    </div>
  );
}

export default App;
