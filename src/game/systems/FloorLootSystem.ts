import Phaser from 'phaser';
import {
  MATERIAL_META,
  RARITY_META,
  type EquipItem,
  type MaterialKey,
  type RpgInventoryState,
} from '../../core/rpg';
import { arcadeSound } from '../audio';

export interface FloorLoot {
  uid: number;
  kind: 'equip' | 'material';
  x: number;
  y: number;
  equip?: EquipItem;
  material?: { key: MaterialKey; count: number };
  colorHex: number;
  beamHeight: number;
  labelObj: Phaser.GameObjects.Text;
  age: number;
}

export interface FloorLootHost {
  getInventory(): RpgInventoryState;
  spawnFloatText(x: number, y: number, text: string, color: string, large: boolean): void;
  persistProgress(): void;
}

/**
 * Manages DNF/Diablo-style sky-pillar equipment & material drops on the dungeon floor,
 * including auto-magnet pickup, vacuuming on room exit, and animated pillar rendering.
 */
export class FloorLootSystem {
  private loots: FloorLoot[] = [];
  private seq = 1;

  constructor(
    private scene: Phaser.Scene,
    private host: FloorLootHost,
  ) {}

  spawnEquip(x: number, y: number, item: EquipItem): void {
    const colorHex =
      item.rarity === 'mythic'
        ? 0xfb7185
        : item.rarity === 'starlight'
          ? 0x38bdf8
          : item.rarity === 'legendary'
            ? 0xf59e0b
            : 0xc084fc;
    const beamHeight =
      item.rarity === 'mythic' ? 370 : item.rarity === 'starlight' ? 320 : item.rarity === 'legendary' ? 275 : 220;
    const rar = RARITY_META[item.rarity];
    const labelObj = this.scene.add
      .text(Math.round(x), Math.round(y - 34), `${item.name} +${item.enhance}`, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: rar.color,
        backgroundColor: '#110d1ce6',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(955);

    this.loots.push({
      uid: this.seq++,
      kind: 'equip',
      x,
      y,
      equip: item,
      colorHex,
      beamHeight,
      labelObj,
      age: 0,
    });
  }

  spawnMaterial(x: number, y: number, key: MaterialKey, count: number): void {
    const meta = MATERIAL_META[key];
    const colorHex =
      key === 'sunstone' ? 0xfb923c : key === 'soulCrystal' ? 0xc084fc : key === 'chaosCore' ? 0xf472b6 : 0x34d399;
    const labelObj = this.scene.add
      .text(Math.round(x), Math.round(y - 26), `${meta.label} ×${count}`, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: meta.color,
        backgroundColor: '#110d1cd8',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(950);

    this.loots.push({
      uid: this.seq++,
      kind: 'material',
      x,
      y,
      material: { key, count },
      colorHex,
      beamHeight: 135,
      labelObj,
      age: 0,
    });
  }

  private collect(fl: FloorLoot): void {
    fl.labelObj.destroy();
    const inv = this.host.getInventory();
    if (fl.kind === 'equip' && fl.equip) {
      const it = fl.equip;
      if (inv.backpack.length < 24) {
        inv.backpack.push(it);
      } else if (inv.stash.length < 64) {
        inv.stash.push(it);
      }
      arcadeSound.playPickup(true);
      this.host.spawnFloatText(
        fl.x,
        fl.y - 52,
        `拾取【${it.name} +${it.enhance}】`,
        RARITY_META[it.rarity].color,
        true,
      );
    } else if (fl.kind === 'material' && fl.material) {
      const m = fl.material;
      inv.materials[m.key] += m.count;
      arcadeSound.playPickup(false);
      this.host.spawnFloatText(
        fl.x,
        fl.y - 44,
        `+${MATERIAL_META[m.key].label} ×${m.count}`,
        MATERIAL_META[m.key].color,
        false,
      );
    }
    this.host.persistProgress();
  }

  vacuumAll(): void {
    for (const fl of this.loots) {
      this.collect(fl);
    }
    this.loots = [];
  }

  clearAll(): void {
    for (const fl of this.loots) fl.labelObj.destroy();
    this.loots = [];
  }

  updateAndRender(dt: number, animClock: number, px: number, py: number, g: Phaser.GameObjects.Graphics): void {
    const remaining: FloorLoot[] = [];
    for (const fl of this.loots) {
      fl.age += dt;
      const dist = Math.hypot(px - fl.x, py - fl.y);
      // Wait 0.45s so the player sees the dramatic sky pillar burst before auto-magnet scoop!
      if (fl.age > 0.45 && dist < 115) {
        this.collect(fl);
        continue;
      }
      const pulse = 0.72 + Math.sin(animClock * 7 + fl.uid) * 0.25;
      g.fillStyle(fl.colorHex, 0.26 * pulse);
      g.fillEllipse(fl.x, fl.y, fl.kind === 'equip' ? 68 : 42, fl.kind === 'equip' ? 22 : 14);
      g.lineStyle(2.5, fl.colorHex, 0.9 * pulse);
      g.strokeEllipse(fl.x, fl.y, fl.kind === 'equip' ? 68 : 42, fl.kind === 'equip' ? 22 : 14);
      const bw = fl.kind === 'equip' ? 26 : 14;
      g.fillStyle(fl.colorHex, 0.24 * pulse);
      g.fillRect(fl.x - bw / 2, fl.y - fl.beamHeight, bw, fl.beamHeight);
      g.fillStyle(0xffffff, 0.72 * pulse);
      g.fillRect(fl.x - (fl.kind === 'equip' ? 4 : 2), fl.y - fl.beamHeight, fl.kind === 'equip' ? 8 : 4, fl.beamHeight);
      g.fillStyle(fl.colorHex, 1);
      g.fillCircle(fl.x, fl.y - 10 + Math.sin(animClock * 5 + fl.uid) * 3, fl.kind === 'equip' ? 9 : 6);
      remaining.push(fl);
    }
    this.loots = remaining;
  }
}
