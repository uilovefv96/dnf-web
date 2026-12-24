import type { EnemyTypeId, RoomDef } from './types';

export type GridDir = 'N' | 'S' | 'W' | 'E';

export type GridCellKind = 'start' | 'combat' | 'treasure' | 'fountain' | 'abyss' | 'boss';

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

const CELL_LABELS: Record<GridCellKind, string> = {
  start: '入口 · 晨风林地',
  combat: '血月巡逻长廊',
  treasure: '🪙 黄金宝箱密室',
  fountain: '💚 翡翠圣泉回廊',
  abyss: '🟣 隐藏深渊祭坛',
  boss: '👑 暗月领主王座',
};

function makeCell(col: number, row: number, kind: GridCellKind): GridCell {
  return {
    col,
    row,
    kind,
    nameZh: CELL_LABELS[kind],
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
export function generateDungeonGrid(rng: () => number = Math.random): DungeonGridMap {
  const cells: Array<Array<GridCell | null>> = [
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ];

  // Spine: (0,1) start -> (1,1) combat -> (2,1) boss
  cells[1][0] = makeCell(0, 1, 'start');
  cells[1][1] = makeCell(1, 1, 'combat');
  cells[1][2] = makeCell(2, 1, 'boss');

  // Four side candidates on top & bottom rows: (0,0), (1,0), (0,2), (1,2), plus optional (2,0)/(2,2)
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
    cells[br][bc] = makeCell(bc, br, branchKinds[i]);
  }

  const map: DungeonGridMap = {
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
export function buildGridRoomDef(cell: GridCell): RoomDef {
  const id = `grid_${cell.col}_${cell.row}_${cell.kind}`;
  const spawn = (type: EnemyTypeId, x: number, y: number) => ({ type, x, y });

  switch (cell.kind) {
    case 'start':
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'ruins',
        waves: [[spawn('goblin', 560, 245), spawn('goblin', 660, 292), spawn('goblin', 740, 256)]],
      };
    case 'combat':
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'altar',
        waves: [
          [spawn('goblin', 500, 240), spawn('skeleton_archer', 770, 236), spawn('skeleton_archer', 790, 298)],
          [spawn('elite_knight', 650, 266), spawn('goblin', 540, 296), spawn('goblin', 820, 246)],
        ],
      };
    case 'treasure':
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'ruins',
        waves: [[spawn('abyss_pillar', 580, 266), spawn('goblin', 470, 240), spawn('goblin', 690, 294)]],
      };
    case 'fountain':
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'ruins',
        waves: [], // Peaceful healing spring room!
      };
    case 'abyss':
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'altar',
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
      return {
        id,
        nameZh: cell.nameZh,
        theme: 'throne',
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
