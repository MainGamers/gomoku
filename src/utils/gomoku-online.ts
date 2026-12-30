export type GomokuSide = "black" | "white";

export const GOMOKU_BOARD_SIZE = 15;

export interface GomokuPosition {
  row: number;
  col: number;
}

export interface GomokuMoveLogEntry {
  id: number;
  side: GomokuSide;
  row: number;
  col: number;
}

export interface GomokuOnlineState {
  phase: "playing";
  board: (GomokuSide | null)[][];
  currentSide: GomokuSide;
  winner: GomokuSide | null;
  isDraw: boolean;
  moveLog: GomokuMoveLogEntry[];
  moveIndex: number;
  lastMove: GomokuPosition | null;
  playerSides: Record<string, GomokuSide>;
}

export type GomokuOnlineAction =
  | { kind: "place"; state: GomokuOnlineState }
  | { kind: "surrender"; state: GomokuOnlineState }
  | { kind: "rematch"; state: GomokuOnlineState }
  | { kind: "undo"; undoOf: number; state: GomokuOnlineState };

const WIN_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function createEmptyGomokuBoard(size = GOMOKU_BOARD_SIZE): (GomokuSide | null)[][] {
  return Array.from({ length: size }, () => Array<GomokuSide | null>(size).fill(null));
}

export function buildGomokuPlayerSides(playerIds: string[]): Record<string, GomokuSide> {
  const sides: Record<string, GomokuSide> = {};
  if (playerIds[0]) sides[playerIds[0]] = "black";
  if (playerIds[1]) sides[playerIds[1]] = "white";
  return sides;
}

function isInsideBoard(row: number, col: number, size = GOMOKU_BOARD_SIZE) {
  return row >= 0 && row < size && col >= 0 && col < size;
}

/** 以落子点为中心，四向统计是否形成至少五连 */
export function checkGomokuWin(
  board: (GomokuSide | null)[][],
  row: number,
  col: number,
  side: GomokuSide,
): boolean {
  if (board[row]?.[col] !== side) return false;

  for (const [dr, dc] of WIN_DIRECTIONS) {
    let count = 1;
    for (const sign of [1, -1] as const) {
      let r = row + dr * sign;
      let c = col + dc * sign;
      while (isInsideBoard(r, c, board.length) && board[r]?.[c] === side) {
        count += 1;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (count >= 5) return true;
  }

  return false;
}

/** 取落子点所在的连珠（≥5）全部坐标，按方向排序；未成五返回空数组 */
export function findGomokuWinLine(
  board: (GomokuSide | null)[][],
  row: number,
  col: number,
): GomokuPosition[] {
  const side = board[row]?.[col];
  if (!side) return [];

  for (const [dr, dc] of WIN_DIRECTIONS) {
    const line: GomokuPosition[] = [{ row, col }];
    for (const sign of [1, -1] as const) {
      let r = row + dr * sign;
      let c = col + dc * sign;
      while (isInsideBoard(r, c, board.length) && board[r]?.[c] === side) {
        if (sign === 1) line.push({ row: r, col: c });
        else line.unshift({ row: r, col: c });
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= 5) return line;
  }

  return [];
}

export function isGomokuBoardFull(board: (GomokuSide | null)[][]) {
  return board.every((line) => line.every((cell) => cell !== null));
}

export function createInitialGomokuState(
  playerSides: Record<string, GomokuSide> = {},
): GomokuOnlineState {
  return {
    phase: "playing",
    board: createEmptyGomokuBoard(),
    currentSide: "black",
    winner: null,
    isDraw: false,
    moveLog: [],
    moveIndex: 0,
    lastMove: null,
    playerSides,
  };
}
