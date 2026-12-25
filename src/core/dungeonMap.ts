import type { EnemyTypeId, RoomDef } from './types';

export type GridDir = 'N' | 'S' | 'W' | 'E';

export type GridCellKind = 'start' | 'combat' | 'treasure' | 'fountain' | 'abyss' | 'boss';

export type GridThemeId = 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity';

export interface GridCell {
  col: number; // 0..2
  row: number; // 0..2
  kind: GridCellKind;
  nameZh: string;
  visited: boolean;
  discovered: boolean;
  cleared: boolean;
  /** Whether the fountain heal or treasure chest reward has been claimed */
  rewardClaimed: boolean;
  exits: Record<GridDir, boolean>;
}

export interface DungeonGridMap {
  theme: GridThemeId;
  cols: 3;
  rows: 3;
  cells: Array<Array<GridCell | null>>;
  currentCol: number;
  currentRow: number;
  bossCol: number;
  bossRow: number;
}

export interface GridMinimapCellView {
  col: number;
  row: number;
  kind: GridCellKind;
  isCurrent: boolean;
  visited: boolean;
  discovered: boolean;
  cleared: boolean;
  exits: Record<GridDir, boolean>;
}

const OPPOSITE: Record<GridDir, GridDir> = { N: 'S', S: 'N', W: 'E', E: 'W' };
const DELTA: Record<GridDir, { dc: number; dr: number }> = {
  N: { dc: 0, dr: -1 },
  S: { dc: 0, dr: 1 },
  W: { dc: -1, dr: 0 },
  E: { dc: 1, dr: 0 },
};

const CELL_LABELS_BY_THEME: Record<GridThemeId, Record<GridCellKind, string>> = {
  wilds: {
    start: '入口 · 晨风林地',
    combat: '血月巡逻长廊',
    treasure: '🪙 黄金宝箱密室',
    fountain: '💚 翡翠圣泉回廊',
    abyss: '🟣 隐藏深渊祭坛',
    boss: '👑 暗月领主王座',
  },
  crypt: {
    start: '古墓入口 · 紫藤石廊',
    combat: '亡灵墓室 · 骸骨方阵',
    treasure: '🪙 陪葬金棺密室',
    fountain: '💚 圣洁魂泉祭坛',
    abyss: '🟣 诅咒深渊碑林',
    boss: '👑 亡灵圣骑 · 瓦尔哈拉殿',
  },
  volcano: {
    start: '炽焰入口 · 熔岩矿道',
    combat: '黑曜石熔炉长廊',
    treasure: '🪙 熔金宝库矿室',
    fountain: '💚 寒冰晶泉洞窟',
    abyss: '🟣 炽焰深渊裂柱',
    boss: '👑 熔岩巨像 · 伊格尼斯核心',
  },
  trials: {
    start: '试炼前庭 · 暗月回廊',
    combat: '暗月守卫圣廊',
    treasure: '🪙 圣殿秘宝库',
    fountain: '💚 月华恢复圣泉',
    abyss: '🟣 暗月深渊神柱',
    boss: '👑 暗月领主 · 马拉科尔王座',
  },
  frost: {
    start: '冰川入口 · 霜月雪桥',
    combat: '极寒晶柱 · 冰霜方阵',
    treasure: '🪙 冰封王室宝库',
    fountain: '💚 极光翡翠圣泉',
    abyss: '🟣 冰渊血月裂柱',
    boss: '👑 冰霜女皇 · 弗蕾雅冰座',
  },
  skycity: {
    start: '浮空入口 · 圣光云桥',
    combat: '天界回廊 · 圣殿骑士团',
    treasure: '🪙 天界黄金密宝殿',
    fountain: '💚 云端圣羽治愈泉',
    abyss: '🟣 坠天使血月大教堂',
    boss: '👑 六翼堕天使 · 塞拉菲姆神坛',
  },
};

export function getGridThemeBgKey(theme: GridThemeId, cellKind: GridCellKind): string {
  // Special grid rooms switch to dedicated high-art interiors so every cell feels distinct!
  if (cellKind === 'treasure' || cellKind === 'fountain') return 'bg_treasury';
  if (cellKind === 'abyss') return 'bg_abyss_cathedral';
  if (theme === 'frost') return 'bg_frost';
  if (theme === 'skycity') return 'bg_skycity';
  if (theme === 'crypt') return 'bg_crypt';
  if (theme === 'volcano') return 'bg_volcano';
  if (theme === 'trials') return 'bg_sanctum';
  return cellKind === 'boss' ? 'bg_sanctum' : 'bg_wilds';
}

function makeCell(col: number, row: number, kind: GridCellKind, theme: GridThemeId = 'wilds'): GridCell {
  return {
    col,
    row,
    kind,
    nameZh: CELL_LABELS_BY_THEME[theme][kind],
    visited: false,
    discovered: false,
    cleared: false,
    rewardClaimed: false,
    exits: { N: false, S: false, W: false, E: false },
  };
}

function linkCells(map: DungeonGridMap, c1: number, r1: number, dir: GridDir): void {
  const { dc, dr } = DELTA[dir];
  const c2 = c1 + dc;
  const r2 = r1 + dr;
  const a = map.cells[r1]?.[c1];
  const b = map.cells[r2]?.[c2];
  if (!a || !b) return;
  a.exits[dir] = true;
  b.exits[OPPOSITE[dir]] = true;
}

/**
 * Generate a classic DNF 3x3 branching dungeon grid.
 * Always contains: start (0,1) -> center combat (1,1) -> boss (2,1),
 * plus 3-4 branching rooms guaranteeing 1 treasure, 1 fountain, 1 hidden abyss, and 1 extra combat!
 */
export function generateDungeonGrid(
  rng: () => number = Math.random,
  theme: GridThemeId = 'wilds',
): DungeonGridMap {
  const cells: Array<Array<GridCell | null>> = [
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ];

  // Spine: (0,1) start -> (1,1) combat -> (2,1) boss
  cells[1][0] = makeCell(0, 1, 'start', theme);
  cells[1][1] = makeCell(1, 1, 'combat', theme);
  cells[1][2] = makeCell(2, 1, 'boss', theme);

  // Four side candidates on top & bottom rows: (0,0), (1,0), (0,2), (1,2)
  const branchCoords: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [0, 2],
    [1, 2],
  ];
  // Deterministic Fisher-Yates shuffle with injected rng
  for (let i = branchCoords.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = branchCoords[i];
    branchCoords[i] = branchCoords[j];
    branchCoords[j] = tmp;
  }

  const branchKinds: GridCellKind[] = ['treasure', 'fountain', 'abyss', 'combat'];
  for (let i = 0; i < branchCoords.length; i++) {
    const [bc, br] = branchCoords[i];
    cells[br][bc] = makeCell(bc, br, branchKinds[i], theme);
  }

  const map: DungeonGridMap = {
    theme,
    cols: 3,
    rows: 3,
    cells,
    currentCol: 0,
    currentRow: 1,
    bossCol: 2,
    bossRow: 1,
  };

  // Connect spine
  linkCells(map, 0, 1, 'E'); // (0,1) <-> (1,1)
  linkCells(map, 1, 1, 'E'); // (1,1) <-> (2,1)

  // Connect every branch cell vertically to the spine (and occasionally horizontally for loops)
  linkCells(map, 0, 1, 'N'); // (0,1) <-> (0,0)
  linkCells(map, 1, 1, 'N'); // (1,1) <-> (1,0)
  linkCells(map, 0, 1, 'S'); // (0,1) <-> (0,2)
  linkCells(map, 1, 1, 'S'); // (1,1) <-> (1,2)
  if (rng() < 0.55) linkCells(map, 0, 0, 'E');
  if (rng() < 0.55) linkCells(map, 0, 2, 'E');

  // Mark start visited + reveal immediate neighbors
  visitCell(map, 0, 1);
  return map;
}

export function getCurrentGridCell(map: DungeonGridMap): GridCell {
  return map.cells[map.currentRow][map.currentCol]!;
}

export function getNeighborCell(map: DungeonGridMap, col: number, row: number, dir: GridDir): GridCell | null {
  const cur = map.cells[row]?.[col];
  if (!cur || !cur.exits[dir]) return null;
  const { dc, dr } = DELTA[dir];
  return map.cells[row + dr]?.[col + dc] ?? null;
}

export function visitCell(map: DungeonGridMap, col: number, row: number): GridCell {
  map.currentCol = col;
  map.currentRow = row;
  const cell = map.cells[row][col]!;
  cell.visited = true;
  cell.discovered = true;
  // Reveal all directly connected neighbors on the DNF minimap
  for (const dir of ['N', 'S', 'W', 'E'] as GridDir[]) {
    const nb = getNeighborCell(map, col, row, dir);
    if (nb) nb.discovered = true;
  }
  return cell;
}

export function moveGridCell(map: DungeonGridMap, dir: GridDir): GridCell | null {
  const nb = getNeighborCell(map, map.currentCol, map.currentRow, dir);
  if (!nb) return null;
  return visitCell(map, nb.col, nb.row);
}

export function markCurrentGridCellCleared(map: DungeonGridMap): GridCell {
  const cell = getCurrentGridCell(map);
  cell.cleared = true;
  return cell;
}

/**
 * BFS reachability check from start (0,1) to boss (2,1).
 */
export function isBossReachable(map: DungeonGridMap): boolean {
  const seen = new Set<string>();
  const q: Array<[number, number]> = [[0, 1]];
  seen.add('0,1');
  while (q.length > 0) {
    const [c, r] = q.shift()!;
    if (c === map.bossCol && r === map.bossRow) return true;
    for (const dir of ['N', 'S', 'W', 'E'] as GridDir[]) {
      const nb = getNeighborCell(map, c, r, dir);
      if (!nb) continue;
      const key = `${nb.col},${nb.row}`;
      if (!seen.has(key)) {
        seen.add(key);
        q.push([nb.col, nb.row]);
      }
    }
  }
  return false;
}

/**
 * Detect if the player stepped into an active directional doorway in simulation coordinates.
 * Corridor bounds: x in [40..980], y in [205..324], roomWidth = 1020.
 */
export function detectGridPortalHit(
  map: DungeonGridMap,
  playerX: number,
  playerY: number,
): GridDir | null {
  const cell = getCurrentGridCell(map);
  if (cell.exits.E && playerX >= 956 && Math.abs(playerY - 266) <= 44) return 'E';
  if (cell.exits.W && playerX <= 68 && Math.abs(playerY - 266) <= 44) return 'W';
  if (cell.exits.N && playerY <= 214 && Math.abs(playerX - 510) <= 72) return 'N';
  if (cell.exits.S && playerY >= 316 && Math.abs(playerX - 510) <= 72) return 'S';
  return null;
}

/**
 * Return spawn coordinates on the opposite side of the doorway we walked through.
 */
export function getSpawnForEntryDirection(enteredDir: GridDir): { x: number; y: number; facing: 1 | -1 } {
  switch (enteredDir) {
    case 'E':
      return { x: 130, y: 266, facing: 1 };
    case 'W':
      return { x: 890, y: 266, facing: -1 };
    case 'N':
      return { x: 510, y: 296, facing: 1 };
    case 'S':
      return { x: 510, y: 234, facing: 1 };
  }
}

/**
 * Build a RoomDef for the given grid cell kind so simulation.ts can spawn exact waves.
 */
export function buildGridRoomDef(cell: GridCell, theme: GridThemeId = 'wilds'): RoomDef {
  const id = `grid_${theme}_${cell.col}_${cell.row}_${cell.kind}`;
  const spawn = (type: EnemyTypeId, x: number, y: number) => ({ type, x, y });
  const roomTheme: RoomDef['theme'] =
    theme === 'frost'
      ? 'frost'
      : theme === 'skycity'
        ? 'skycity'
        : theme === 'crypt'
          ? 'crypt'
          : theme === 'volcano'
            ? 'volcano'
            : theme === 'trials'
              ? 'throne'
              : cell.kind === 'boss'
                ? 'throne'
                : cell.kind === 'combat' || cell.kind === 'abyss'
                  ? 'altar'
                  : 'ruins';

  switch (cell.kind) {
    case 'start':
      if (theme === 'frost') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [[spawn('elite_knight', 620, 266), spawn('skeleton_archer', 760, 238), spawn('skeleton_archer', 780, 296)]],
        };
      }
      if (theme === 'skycity') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [[spawn('elite_knight', 590, 246), spawn('elite_knight', 680, 294), spawn('skeleton_archer', 810, 266)]],
        };
      }
      if (theme === 'crypt') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [[spawn('skeleton_archer', 680, 240), spawn('skeleton_archer', 740, 294), spawn('goblin', 560, 268)]],
        };
      }
      if (theme === 'volcano') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [[spawn('elite_knight', 640, 266), spawn('goblin', 520, 242), spawn('goblin', 760, 296)]],
        };
      }
      if (theme === 'trials') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [[spawn('elite_knight', 620, 250), spawn('skeleton_archer', 780, 286), spawn('goblin', 520, 292)]],
        };
      }
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        waves: [[spawn('goblin', 560, 245), spawn('goblin', 660, 292), spawn('goblin', 740, 256)]],
      };
    case 'combat':
      if (theme === 'skycity') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [
            [spawn('elite_knight', 560, 242), spawn('elite_knight', 650, 296), spawn('skeleton_archer', 800, 266)],
            [spawn('elite_knight', 580, 250), spawn('elite_knight', 700, 292), spawn('skeleton_archer', 820, 238), spawn('skeleton_archer', 830, 302)],
          ],
        };
      }
      if (theme === 'frost' || theme === 'volcano' || theme === 'trials') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          waves: [
            [spawn('elite_knight', 580, 244), spawn('skeleton_archer', 790, 236), spawn('skeleton_archer', 810, 298)],
            [spawn('elite_knight', 620, 246), spawn('elite_knight', 720, 292), spawn('goblin', 520, 268)],
          ],
        };
      }
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        waves: [
          [spawn('goblin', 500, 240), spawn('skeleton_archer', 770, 236), spawn('skeleton_archer', 790, 298)],
          [spawn('elite_knight', 650, 266), spawn('goblin', 540, 296), spawn('goblin', 820, 246)],
        ],
      };
    case 'treasure':
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        waves: [[spawn('abyss_pillar', 580, 266), spawn('goblin', 470, 240), spawn('skeleton_archer', 740, 294)]],
      };
    case 'fountain':
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        waves: [], // Peaceful healing spring room!
      };
    case 'abyss':
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        waves: [
          [
            spawn('abyss_pillar', 680, 266),
            spawn('elite_knight', 550, 240),
            spawn('elite_knight', 570, 298),
            spawn('skeleton_archer', 820, 266),
          ],
        ],
      };
    case 'boss':
      if (theme === 'frost') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          isBossRoom: true,
          waves: [[spawn('boss_frost_queen', 755, 266), spawn('skeleton_archer', 610, 232), spawn('elite_knight', 640, 298)]],
        };
      }
      if (theme === 'skycity') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          isBossRoom: true,
          waves: [[spawn('boss_seraphim', 755, 266), spawn('elite_knight', 600, 234), spawn('elite_knight', 630, 300)]],
        };
      }
      if (theme === 'crypt') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          isBossRoom: true,
          waves: [[spawn('boss_wraith', 760, 265), spawn('skeleton_archer', 630, 230), spawn('skeleton_archer', 650, 304)]],
        };
      }
      if (theme === 'volcano') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          isBossRoom: true,
          waves: [[spawn('boss_golem', 755, 266), spawn('elite_knight', 610, 232), spawn('goblin', 630, 300)]],
        };
      }
      if (theme === 'trials') {
        return {
          id,
          nameZh: cell.nameZh,
          theme: roomTheme,
          isBossRoom: true,
          waves: [[spawn('boss_malakor', 750, 266), spawn('elite_knight', 610, 234), spawn('skeleton_archer', 640, 300)]],
        };
      }
      return {
        id,
        nameZh: cell.nameZh,
        theme: roomTheme,
        isBossRoom: true,
        waves: [[spawn('boss_malakor', 740, 266), spawn('goblin', 620, 232), spawn('goblin', 640, 300)]],
      };
  }
}

export function getGridMinimapSnapshot(map: DungeonGridMap): GridMinimapCellView[] {
  const out: GridMinimapCellView[] = [];
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const cell = map.cells[r][c];
      if (!cell) continue;
      out.push({
        col: c,
        row: r,
        kind: cell.kind,
        isCurrent: c === map.currentCol && r === map.currentRow,
        visited: cell.visited,
        discovered: cell.discovered,
        cleared: cell.cleared,
        exits: { ...cell.exits },
      });
    }
  }
  return out;
}
