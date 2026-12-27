import { useEffect, useState } from 'react';
import { getGame } from '../engine/gameInstance.ts';
import { World } from '../world/World.ts';
import { getWorld, setWorld } from '../world/worldInstance.ts';
import { attachKeyboard, input } from '../player/input.ts';
import { hideStressScene } from '../engine/devTools.ts';
import { Controls } from './controls/index.tsx';
import { DebugBar } from './DebugBar.tsx';
import { Minimap } from './hud/Minimap.tsx';
import { HealthBar } from './hud/HealthBar.tsx';
import { RegionEdgeHint } from './hud/RegionEdgeHint.tsx';
import { useGameStore } from '../state/store.ts';
import { disposeNpcPreview } from '../npc/preview/NpcPreview.ts';
import { loadSave, newSave, startAutosave } from '../save/saveStore.ts';

/** Messfahrten und Schalter nur mit `?debug` in der Adresse. */
const DEBUG = new URLSearchParams(location.search).has('debug');

/** Spielansicht: Welt laden, Figur steuern, Anzeigen. */
export function PlayingScreen() {
  const setScreen = useGameStore((s) => s.setScreen);
  const [status, setStatus] = useState('Welt wird geladen …');

  useEffect(() => {
    let cancelled = false;
    const game = getGame();
    if (!game) return;
    hideStressScene();
    const detachKeys = attachKeyboard();
    let stopAutosave: (() => void) | null = null;
    loadSave()
      .then((save) => {
        if (save) useGameStore.getState().setFigureVariant(save.figure.variant);
        return World.create(game, {
          save: save ? { x: save.player.x, z: save.player.z, worldVersion: save.worldVersion } : undefined,
        });
      })
      .then((w) => {
        if (cancelled) {
          w.dispose();
          return;
        }
        setWorld(w);
        // ?autosave=<ms> nur für Tests (Standard 30 s)
        const autosaveMs = Number(new URLSearchParams(location.search).get('autosave')) || 30_000;
        stopAutosave = startAutosave(
          {
            snapshot: () => {
              const ww = getWorld();
              if (!ww || ww.player.isFrozen) return null;
              const p = ww.player.position;
              return newSave(
                { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, yaw: ww.player.heading },
                game.quality.level,
                ww.index.buildVersion,
                {},
                useGameStore.getState().figureVariant,
              );
            },
          },
          autosaveMs,
        );
        setStatus(w.physics ? '' : 'Physik nicht verfügbar – Bewegung ohne Kollision');
      })
      .catch((e) => setStatus(`Fehler: ${(e as Error).message}`));
    const t = window.setInterval(() => {
      const w = getWorld();
      if (!w) return;
      if (w.player.isFrozen && !w.routeActive) setStatus('Kachel wird geladen …');
      else setStatus((s) => (s === 'Kachel wird geladen …' || s === 'Welt wird geladen …' ? '' : s));
    }, 300);
    return () => {
      cancelled = true;
      window.clearInterval(t);
      detachKeys();
      stopAutosave?.();
      disposeNpcPreview();
      input.fast = false;
      getWorld()?.dispose();
      setWorld(null);
    };
  }, []);

  return (
    <>
      <Controls />
      <HealthBar />
      <RegionEdgeHint />
      <Minimap />
      <div className="hud">
        <button className="secondary" onClick={() => setScreen('menu')}>
          Menü
        </button>
        {DEBUG && <DebugBar setStatus={setStatus} />}
      </div>
      {status && <div className="toast panel">{status}</div>}
    </>
  );
}
