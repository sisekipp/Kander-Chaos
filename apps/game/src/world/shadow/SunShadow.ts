import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Matrix, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { snapToTexel } from './snap.ts';

/** Meshes, die nie Schatten werfen: Boden, Straßen, Wasser, Himmel, Fernsicht, Hilfskörper. */
const NO_CASTER = /^(terrain|roads|water|bridgecol|landmark-col|sky|panorama|far|debug)|shadow|preview-ground/;
/** Tiefe des Lichtraums je Meter Radius: deckt die schräge Bodenfläche samt Häusern ab. */
const DEPTH_PER_RADIUS = 2.9;

/**
 * Eine Schattenkarte der Sonne um die Spielfigur: orthografisch, an Texeln eingerastet (kein Flimmern beim
 * Laufen). Welt-Shader lesen sie selbst (`kcShadow`), Babylon-Materialien über `receiveShadows`.
 */
export class SunShadow {
  readonly generator: ShadowGenerator;
  readonly info: Vector4;
  /** Matrix der zuletzt gezeichneten Karte (bei Aktualisierung nur jedes n-te Bild wichtig). */
  readonly matrix = Matrix.Identity();
  private frame = 0;
  private readonly depth: number;

  constructor(
    private readonly scene: Scene,
    private readonly sun: DirectionalLight,
    private readonly size: number,
    private readonly radius: number,
    private readonly every: number,
  ) {
    sun.autoUpdateExtends = false;
    sun.autoCalcShadowZBounds = false;
    sun.orthoLeft = sun.orthoBottom = -radius;
    sun.orthoRight = sun.orthoTop = radius;
    sun.shadowMinZ = 1;
    this.depth = radius * DEPTH_PER_RADIUS;
    sun.shadowMaxZ = this.depth;
    this.generator = new ShadowGenerator(size, sun);
    this.generator.bias = 0.001;
    this.generator.normalBias = 0.02;
    this.generator.usePoissonSampling = true; // weiche Kanten auf Babylon-Materialien, Karte bleibt unverändert
    const map = this.generator.getShadowMap()!;
    map.refreshRate = 0; // Zeichnen wird unten gesteuert
    map.renderList = [];
    // Tiefe in der Karte wie im Schatten-Shader von Babylon: (z + minZ) / (minZ + maxZ), bei Richtungslicht (z + 1) / 2
    const minZ = sun.getDepthMinZ(scene.activeCamera),
      maxZ = sun.getDepthMaxZ(scene.activeCamera);
    this.info = new Vector4(minZ, minZ + maxZ, 1 / size, 1);
  }

  get map(): BaseTexture {
    return this.generator.getShadowMap()!;
  }

  /** Je Bild: Karte um (x, y, z) ausrichten und bei Bedarf neu zeichnen. */
  update(x: number, y: number, z: number): void {
    if (this.frame++ % this.every !== 0) return;
    const c = snapToTexel([x, y, z], this.sun.direction, (2 * this.radius) / this.size);
    const back = this.sun.direction.scale(-this.depth * 0.55);
    this.sun.position.copyFrom(new Vector3(c[0], c[1], c[2]).addInPlace(back));
    const map = this.generator.getShadowMap()!;
    const reach = this.radius * 1.5;
    map.renderList = this.scene.meshes.filter((m) => this.casts(m, x, z, reach));
    map.resetRefreshCounter();
    this.matrix.copyFrom(this.generator.getTransformMatrix());
  }

  private casts(m: AbstractMesh, x: number, z: number, reach: number): boolean {
    if (!m.isEnabled() || !m.isVisible || !m.material || NO_CASTER.test(m.name)) return false;
    if (m.alwaysSelectAsActiveMesh) return true; // Figuren: Skelett bzw. Animationstextur bewegt sie aus der Ruhe-Box
    const b = m.getBoundingInfo().boundingBox;
    return (
      b.minimumWorld.x < x + reach &&
      b.maximumWorld.x > x - reach &&
      b.minimumWorld.z < z + reach &&
      b.maximumWorld.z > z - reach
    );
  }

  dispose(): void {
    this.generator.dispose();
  }
}
