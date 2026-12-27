import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess';
import type { Game } from '../engine/Game.ts';
import type { QualitySettings } from '../engine/quality.ts';
import { SunShadow } from './shadow/SunShadow.ts';
import type { WorldMaterials } from './worldMaterials.ts';

/** Bildeffekte nach Qualitätsstufe: Kantenglättung und Sonnenschatten. */
export class ViewEffects {
  private fxaa: FxaaPostProcess | null = null;
  private shadows: SunShadow | null = null;
  private shadowKey = '';

  constructor(
    private readonly game: Game,
    private readonly materials: WorldMaterials,
  ) {}

  apply(q: QualitySettings): void {
    const cam = this.game.camera;
    if (q.fxaa && !this.fxaa) this.fxaa = new FxaaPostProcess('fxaa', 1.0, cam);
    if (!q.fxaa && this.fxaa) {
      this.fxaa.dispose(cam);
      this.fxaa = null;
    }
    this.materials.setAnisotropy(q.anisotropy);
    const key = q.shadows ? `${q.shadowSize}/${q.shadowRadius}/${q.shadowEvery}` : '';
    if (key === this.shadowKey) return;
    this.shadowKey = key;
    this.shadows?.dispose();
    this.shadows = key
      ? new SunShadow(this.game.scene, this.game.sun, q.shadowSize, q.shadowRadius, q.shadowEvery)
      : null;
    this.materials.setShadow(this.shadows);
  }

  update(x: number, y: number, z: number): void {
    this.shadows?.update(x, y, z);
  }

  dispose(): void {
    this.fxaa?.dispose(this.game.camera);
    this.shadows?.dispose();
  }
}
