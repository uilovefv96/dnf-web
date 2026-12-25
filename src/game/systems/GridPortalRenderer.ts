import Phaser from 'phaser';
import {
  getCurrentGridCell,
  getNeighborCell,
  type DungeonGridMap,
  type GridCell,
  type GridDir,
} from '../../core/dungeonMap';

interface PortalVisualSlot {
  dir: GridDir;
  gateSprite: Phaser.GameObjects.Image | null;
  nebulaCore: Phaser.GameObjects.Image | null;
  label: Phaser.GameObjects.Text;
}

const ROOM_STYLE: Record<
  GridCell['kind'],
  { colorHex: number; textColor: string; shortZh: string; isBoss?: boolean }
> = {
  boss: { colorHex: 0xef4444, textColor: '#fca5a5', shortZh: '👑 领主房', isBoss: true },
  treasure: { colorHex: 0xfacc15, textColor: '#fde047', shortZh: '🪙 宝箱密室' },
  fountain: { colorHex: 0x22c55e, textColor: '#86efac', shortZh: '💚 恢复圣泉' },
  abyss: { colorHex: 0xa855f7, textColor: '#e879f9', shortZh: '🟣 深渊祭坛' },
  combat: { colorHex: 0x38bdf8, textColor: '#bae6fd', shortZh: '⚔ 战斗房' },
  start: { colorHex: 0x38bdf8, textColor: '#cbd5e1', shortZh: '✦ 入口房' },
};

const DIR_ARROW: Record<GridDir, string> = {
  N: '▲',
  S: '▼',
  W: '◀',
  E: '▶',
};

/**
 * DNF-style Hand-Painted Runic Stone Archway Portal Renderer for 3x3 Grid Dungeons.
 * - Unopened room: sealed dark-iron stone archway with glowing diagonal seal chains.
 * - Cleared room: illuminated archway with swirling dimensional nebula curtain inside
 *   the doorway, color-coded by target room kind, plus a floating directional nameplate.
 * - Boss doorway uses the dedicated Crimson Demon-Horned Boss Archway (`portal_gate_boss`).
 */
export class GridPortalRenderer {
  private scene: Phaser.Scene;
  private slots: Map<GridDir, PortalVisualSlot> = new Map();
  private chainGfx: Phaser.GameObjects.Graphics | null = null;
  private activeCellKey = '';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  clear(): void {
    for (const slot of this.slots.values()) {
      slot.gateSprite?.destroy();
      slot.nebulaCore?.destroy();
      slot.label.destroy();
    }
    this.slots.clear();
    this.chainGfx?.destroy();
    this.chainGfx = null;
    this.activeCellKey = '';
  }

  private ensureBuilt(
    map: DungeonGridMap,
    simXToScreen: (x: number) => number,
    simYToScreen: (y: number) => number,
  ): void {
    const curCell = getCurrentGridCell(map);
    const key = `${map.theme}_${curCell.col}_${curCell.row}`;
    if (this.activeCellKey === key && this.slots.size > 0) return;

    this.clear();
    this.activeCellKey = key;
    this.chainGfx = this.scene.add.graphics().setDepth(585);

    const anchors: Record<
      GridDir,
      {
        sx: number;
        sy: number;
        scaleX: number;
        scaleY: number;
        depth: number;
        labelY: number;
        hasArch: boolean;
      }
    > = {
      N: {
        sx: simXToScreen(510),
        sy: simYToScreen(208) + 6,
        scaleX: 0.78,
        scaleY: 0.72,
        depth: 560,
        labelY: simYToScreen(208) - 218,
        hasArch: true,
      },
      W: {
        sx: simXToScreen(34),
        sy: simYToScreen(266) + 28,
        scaleX: 0.56,
        scaleY: 0.86,
        depth: 740,
        labelY: simYToScreen(266) - 224,
        hasArch: true,
      },
      E: {
        sx: simXToScreen(986),
        sy: simYToScreen(266) + 28,
        scaleX: 0.56,
        scaleY: 0.86,
        depth: 740,
        labelY: simYToScreen(266) - 224,
        hasArch: true,
      },
      // South exit sits on the foreground corridor floor edge so it never blocks the HUD or hero
      S: {
        sx: simXToScreen(510),
        sy: simYToScreen(322),
        scaleX: 1,
        scaleY: 1,
        depth: 940,
        labelY: simYToScreen(322) - 34,
        hasArch: false,
      },
    };

    for (const dir of ['N', 'S', 'W', 'E'] as GridDir[]) {
      if (!curCell.exits[dir]) continue;
      const nb = getNeighborCell(map, curCell.col, curCell.row, dir);
      const kind: GridCell['kind'] = nb?.kind ?? 'combat';
      const style = ROOM_STYLE[kind];
      const pos = anchors[dir];

      let gateSprite: Phaser.GameObjects.Image | null = null;
      let nebulaCore: Phaser.GameObjects.Image | null = null;
      if (pos.hasArch) {
        const texKey =
          style.isBoss && this.scene.textures.exists('portal_gate_boss')
            ? 'portal_gate_boss'
            : this.scene.textures.exists('portal_gate_rune')
              ? 'portal_gate_rune'
              : null;

        // Soft glowing dimensional curtain centered inside the hollow archway opening
        if (this.scene.textures.exists('vfx_soft_glow')) {
          nebulaCore = this.scene.add
            .image(pos.sx, pos.sy - Math.round(112 * pos.scaleY), 'vfx_soft_glow')
            .setTint(style.colorHex)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(pos.depth - 2)
            .setScale(1.15 * pos.scaleX, 1.85 * pos.scaleY)
            .setAlpha(0);
        }
        if (texKey) {
          gateSprite = this.scene.add
            .image(pos.sx, pos.sy, texKey)
            .setOrigin(0.5, 0.96)
            .setScale(pos.scaleX, pos.scaleY)
            .setDepth(pos.depth);
        }
      }

      const tagText = nb?.cleared
        ? `${DIR_ARROW[dir]} ${style.shortZh} (已通)`
        : `${DIR_ARROW[dir]} ${style.shortZh}`;
      const label = this.scene.add
        .text(pos.sx, pos.labelY, tagText, {
          fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: style.textColor,
          backgroundColor: '#120d1ae6',
          padding: { x: 10, y: 4 },
          stroke: '#09070f',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(955);

      this.slots.set(dir, { dir, gateSprite, nebulaCore, label });
    }
  }

  render(
    map: DungeonGridMap,
    portalOpen: boolean,
    animClock: number,
    groundFx: Phaser.GameObjects.Graphics,
    simXToScreen: (x: number) => number,
    simYToScreen: (y: number) => number,
  ): void {
    this.ensureBuilt(map, simXToScreen, simYToScreen);
    const curCell = getCurrentGridCell(map);
    const cg = this.chainGfx;
    cg?.clear();

    const pulse = 0.85 + Math.sin(animClock * 5.2) * 0.15;
    const bob = Math.sin(animClock * 4.5) * 4;

    for (const [dir, slot] of this.slots.entries()) {
      const nb = getNeighborCell(map, curCell.col, curCell.row, dir);
      const style = ROOM_STYLE[nb?.kind ?? 'combat'];
      const basePos =
        dir === 'N'
          ? { sx: simXToScreen(510), sy: simYToScreen(208) + 6, w: 94, h: 158, labelY: simYToScreen(208) - 218 }
          : dir === 'W'
            ? { sx: simXToScreen(34), sy: simYToScreen(266) + 28, w: 64, h: 184, labelY: simYToScreen(266) - 224 }
            : dir === 'E'
              ? { sx: simXToScreen(986), sy: simYToScreen(266) + 28, w: 64, h: 184, labelY: simYToScreen(266) - 224 }
              : { sx: simXToScreen(510), sy: simYToScreen(322), w: 120, h: 36, labelY: simYToScreen(322) - 34 };

      if (dir === 'S') {
        // Refined carved gold-stone floor threshold chevron for South foreground exit
        if (portalOpen) {
          groundFx.fillStyle(0x140f1e, 0.65);
          groundFx.fillRoundedRect(basePos.sx - 68, basePos.sy - 16, 136, 26, 8);
          groundFx.lineStyle(2.5, style.colorHex, 0.92 * pulse);
          groundFx.strokeRoundedRect(basePos.sx - 68, basePos.sy - 16, 136, 26, 8);
          // Animated downward glowing chevron arrows
          const cy = basePos.sy - 4 + bob * 0.45;
          groundFx.lineStyle(4, style.colorHex, 0.95);
          groundFx.beginPath();
          groundFx.moveTo(basePos.sx - 24, cy - 6);
          groundFx.lineTo(basePos.sx, cy + 7);
          groundFx.lineTo(basePos.sx + 24, cy - 6);
          groundFx.strokePath();
          groundFx.lineStyle(2, 0xffffff, 0.9);
          groundFx.beginPath();
          groundFx.moveTo(basePos.sx - 14, cy - 11);
          groundFx.lineTo(basePos.sx, cy - 2);
          groundFx.lineTo(basePos.sx + 14, cy - 11);
          groundFx.strokePath();
        } else {
          groundFx.fillStyle(0x181420, 0.52);
          groundFx.fillRoundedRect(basePos.sx - 56, basePos.sy - 12, 112, 20, 6);
          groundFx.lineStyle(1.8, 0x64748b, 0.65);
          groundFx.strokeRoundedRect(basePos.sx - 56, basePos.sy - 12, 112, 20, 6);
        }
        slot.label.setVisible(portalOpen);
        slot.label.setPosition(basePos.sx, basePos.labelY + bob * 0.6);
        continue;
      }

      // North / West / East Runic Stone Archways
      const doorCenterY = basePos.sy - basePos.h * 0.52;
      if (portalOpen) {
        if (slot.gateSprite) {
          if (style.isBoss) slot.gateSprite.clearTint();
          else if (nb?.kind === 'treasure') slot.gateSprite.setTint(0xfef3c7);
          else if (nb?.kind === 'fountain') slot.gateSprite.setTint(0xdcfce7);
          else if (nb?.kind === 'abyss') slot.gateSprite.setTint(0xf3e8ff);
          else slot.gateSprite.clearTint();
          slot.gateSprite.setAlpha(1);
        }
        if (slot.nebulaCore) {
          slot.nebulaCore.setAlpha(0.72 * pulse);
          slot.nebulaCore.setAngle(animClock * 24);
        }
        // Subtle dimensional curtain glow & vertical energy shimmer inside the stone arch opening
        if (cg) {
          cg.setDepth((slot.gateSprite?.depth ?? 560) - 1);
          cg.fillStyle(style.colorHex, 0.24 * pulse);
          cg.fillEllipse(basePos.sx, doorCenterY + 6, basePos.w * 0.92, basePos.h * 0.86);
          cg.fillStyle(0xffffff, 0.2 * pulse);
          cg.fillEllipse(basePos.sx, doorCenterY + 8, basePos.w * 0.44, basePos.h * 0.64);
          // Vertical shimmering portal veil lines
          for (let i = -1; i <= 1; i++) {
            const lx = basePos.sx + i * (basePos.w * 0.2);
            const shimmer = Math.sin(animClock * 6 + i * 2) * 8;
            cg.lineStyle(2, 0xffffff, 0.45 * pulse);
            cg.beginPath();
            cg.moveTo(lx, doorCenterY - basePos.h * 0.28 + shimmer);
            cg.lineTo(lx, doorCenterY + basePos.h * 0.34 + shimmer);
            cg.strokePath();
          }
        }
        // Subtle stone doorstep floor light spill (replaces giant ugly ellipse!)
        groundFx.fillStyle(style.colorHex, 0.22 * pulse);
        groundFx.fillEllipse(basePos.sx, basePos.sy - 2, basePos.w * 1.15, 22);
        slot.label.setVisible(true);
        slot.label.setPosition(basePos.sx, basePos.labelY + bob);
      } else {
        // Sealed state before room clear: darkened stone arch + crossed iron-gold seal chains
        slot.gateSprite?.setTint(0x64748b).setAlpha(0.92);
        slot.nebulaCore?.setAlpha(0);
        if (cg) {
          cg.setDepth((slot.gateSprite?.depth ?? 560) + 1);
          const halfW = basePos.w * 0.48;
          const topY = doorCenterY - basePos.h * 0.3;
          const botY = doorCenterY + basePos.h * 0.34;
          // Dark iron barrier veil
          cg.fillStyle(0x09070f, 0.56);
          cg.fillRect(basePos.sx - halfW, topY, halfW * 2, botY - topY);
          // Crossed glowing seal chains
          cg.lineStyle(4, 0x94a3b8, 0.85);
          cg.beginPath();
          cg.moveTo(basePos.sx - halfW, topY + 12);
          cg.lineTo(basePos.sx + halfW, botY - 12);
          cg.moveTo(basePos.sx + halfW, topY + 12);
          cg.lineTo(basePos.sx - halfW, botY - 12);
          cg.strokePath();
          cg.lineStyle(2, 0xfbbf24, 0.72);
          cg.strokeCircle(basePos.sx, doorCenterY + 4, 12);
          cg.fillStyle(0x1e1b2e, 0.95);
          cg.fillCircle(basePos.sx, doorCenterY + 4, 9);
        }
        slot.label.setVisible(false);
      }
    }
  }
}
