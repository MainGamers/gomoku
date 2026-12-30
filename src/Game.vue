<template>
  <PlayStageFrame slug="gomoku" :exit-guard="exitGuard">
    <template #info>
      <section class="pg-info-block">
        <h3 class="pg-info-title">{{ $t('gomoku.sections.rules') }}</h3>
        <ol class="pg-rules-list list-decimal">
          <li v-for="rule in baseRules" :key="rule">{{ rule }}</li>
        </ol>
      </section>
    </template>
        <PlayGameMultiplayerLobby ref="lobbyRef" variant="overlay" play-game-slug="gomoku" :max-players="2"
          :min-players="2" :match-started="matchStarted" @start="onHostStartGame" @room-ready="onRoomReady"
          @leave="onLobbyLeave" @state-change="onLobbyStateChange">
          <template #settings>
            <PlayGameModePicker :label="$t('playGames.firstMove.label')" :options="firstMoveOptions"
              :model-value="firstMove" :disabled="!isHost" :hint="firstMoveHint"
              @update:model-value="selectFirstMove"></PlayGameModePicker>
          </template>
        </PlayGameMultiplayerLobby>

        <PlayGameStatusBar :online="lobbyState.isInRoom && matchStarted">
          <PlayGameStatusChip v-if="matchStarted && turnStatusLabel" :variant="statusChipVariant">
            {{ turnStatusLabel }}
          </PlayGameStatusChip>
          <PlayGameStatusChip v-if="matchStarted" variant="muted">
            {{ $t('gomoku.moveCount', { count: moveLog.length }) }}
          </PlayGameStatusChip>
          <PlayGameStatusChip v-if="matchStarted && lastMove" variant="muted">
            {{ $t('gomoku.lastMove', { coord: formatCoord(lastMove.row, lastMove.col) }) }}
          </PlayGameStatusChip>
          <PlayGameStatusChip v-if="undoNotice" variant="accent" role="status">
            {{ undoNotice }}
          </PlayGameStatusChip>
          <template #online>
            <PlayGameOnlineBadge @leave="handleLeaveAction"></PlayGameOnlineBadge>
          </template>
        </PlayGameStatusBar>

        <p v-if="sessionNotice"
          class="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100"
          role="status">
          {{ sessionNotice }}
        </p>

        <div class="gk-table" :style="woodStyle">
          <div class="gk-table__layout">
          <PlayGamePlayerPlate v-bind="plateProps(topSide)" class="gk-table__top">
            {{ $t('gomoku.stoneCount', { count: stoneCounts[topSide] }) }}
          </PlayGamePlayerPlate>

          <div class="gk-table__board">
          <div class="gk-board" :class="{ 'is-ended': isEnded }">
            <div class="gk-board__surface">
              <svg class="gk-board__lines" :viewBox="`0 0 ${VIEW} ${VIEW}`" aria-hidden="true" focusable="false">
                <g class="gk-grid">
                  <line v-for="index in GOMOKU_BOARD_SIZE" :key="`h${index}`" :x1="MARGIN" :x2="VIEW - MARGIN"
                    :y1="pointPos(index - 1)" :y2="pointPos(index - 1)"></line>
                  <line v-for="index in GOMOKU_BOARD_SIZE" :key="`v${index}`" :y1="MARGIN" :y2="VIEW - MARGIN"
                    :x1="pointPos(index - 1)" :x2="pointPos(index - 1)"></line>
                </g>
                <rect class="gk-grid-border" :x="MARGIN" :y="MARGIN" :width="VIEW - MARGIN * 2"
                  :height="VIEW - MARGIN * 2"></rect>
                <circle v-for="star in STAR_POINTS" :key="`s${star[0]}-${star[1]}`" class="gk-star"
                  :cx="pointPos(star[1])" :cy="pointPos(star[0])" r="12"></circle>
                <g class="gk-coords">
                  <text v-for="(label, index) in COL_LABELS" :key="`c${label}`" :x="pointPos(index)"
                    :y="VIEW - 34">{{ label }}</text>
                  <text v-for="index in GOMOKU_BOARD_SIZE" :key="`r${index}`" x="48" :y="pointPos(index - 1)">{{
                    GOMOKU_BOARD_SIZE - index + 1 }}</text>
                </g>
              </svg>

              <div class="gk-board__grid" :class="{ 'is-locked': !canInteract, 'show-numbers': showMoveNumbers }"
                :data-side="mySide ?? undefined"
                :aria-label="$t('gomoku.boardAriaLabel')" :aria-hidden="isEnded ? 'true' : undefined">
                <button v-for="cell in boardCells" :key="cell.key" type="button" class="gk-cell"
                  :class="{ 'is-placeable': canPlaceAt(cell.row, cell.col) }"
                  :aria-label="formatCoord(cell.row, cell.col)"
                  :aria-disabled="!canPlaceAt(cell.row, cell.col) ? 'true' : undefined"
                  @click="handleCellClick(cell.row, cell.col)">
                  <span v-if="board[cell.row]?.[cell.col]" class="gk-stone pg-stone"
                    :class="stoneClasses(cell.row, cell.col, cell.key)" aria-hidden="true">
                    <span v-if="showMoveNumbers" class="gk-stone__num">{{ moveNumberMap[cell.key] }}</span>
                  </span>
                  <span v-else-if="undoGhost && undoGhost.row === cell.row && undoGhost.col === cell.col"
                    :key="`g${undoGhost.seq}`" class="gk-stone gk-stone--ghost pg-stone"
                    :class="`pg-stone--${undoGhost.side}`" aria-hidden="true"></span>
                </button>
              </div>

              <svg v-if="winLine.length" class="gk-board__win" :viewBox="`0 0 ${VIEW} ${VIEW}`" aria-hidden="true"
                focusable="false">
                <line pathLength="1" :x1="pointPos(winLine[0]!.col)" :y1="pointPos(winLine[0]!.row)"
                  :x2="pointPos(winLine[winLine.length - 1]!.col)" :y2="pointPos(winLine[winLine.length - 1]!.row)">
                </line>
              </svg>

            </div>

            <PlayGameEndOverlay v-if="endOverlayVisible" title-id="gomoku-end-title" :title="endTitle"
              :subtitle="endSubtitle" :title-class="endTitleClass">
              <PlayGameModePicker :label="$t('playGames.firstMove.label')" :options="firstMoveOptions"
                :model-value="firstMove" :disabled="!isHost" :hint="firstMoveHint"
                @update:model-value="selectFirstMove"></PlayGameModePicker>
              <button v-if="isHost" type="button" class="pg-end-replay mt-0.5" @click="handlePlayAgain">
                {{ $t('gomoku.playAgain') }}
              </button>
              <p v-else class="text-xs text-slate-500 dark:text-slate-400">{{ $t('gomoku.hostRematchHint') }}</p>
            </PlayGameEndOverlay>
          </div>
          </div>

          <PlayGamePlayerPlate v-bind="plateProps(viewSide)" class="gk-table__bottom">
            {{ $t('gomoku.stoneCount', { count: stoneCounts[viewSide] }) }}
          </PlayGamePlayerPlate>

        <div class="pg-toolbar gk-toolbar gk-table__tools">
          <button type="button" class="pg-tool-btn" :aria-pressed="showMoveNumbers ? 'true' : 'false'"
            @click="showMoveNumbers = !showMoveNumbers">
            <HashtagIcon class="h-4 w-4" aria-hidden="true"></HashtagIcon>
            <span>{{ $t('gomoku.moveNumbers') }}</span>
          </button>
          <button v-if="canSurrender" type="button" class="pg-tool-btn" :disabled="!canUndo" :title="undoTitle"
            @click="handleUndo">
            <ArrowUturnLeftIcon class="h-4 w-4" aria-hidden="true"></ArrowUturnLeftIcon>
            <span>{{ $t('playGames.undo.label') }}</span>
          </button>
          <PlayGameSurrenderButton v-if="canSurrender" :label="$t('gomoku.surrender')" @click="handleSurrender">
          </PlayGameSurrenderButton>
        </div>
          </div>
        </div>
    <template #record>
      <TransitionGroup v-if="displayLog.length" tag="ol" name="gk-record" class="pg-game-record">
        <li v-for="entry in displayLog" :key="entry.id" class="pg-game-record__item">
          <span class="gk-record__index">{{ entry.id }}</span>
          <span class="pg-game-record__stone"
            :class="entry.side === 'black' ? 'pg-game-record__stone--black' : 'pg-game-record__stone--white'"></span>
          <p class="pg-game-record__text">{{ entry.text }}</p>
        </li>
      </TransitionGroup>
      <p v-else class="pg-info-text">{{ $t('gomoku.log.empty') }}</p>
    </template>
  </PlayStageFrame>
</template>

<script setup lang="ts">
import { useI18n, useConfirm, useRuntimeConfig } from "#imports";
import { ArrowUturnLeftIcon, HashtagIcon } from "~/lib/game/outline";
import PlayStageFrame from "~/components/play-games/PlayStageFrame.vue";
import PlayGameStatusBar from "~/components/play-games/PlayGameStatusBar.vue";
import PlayGameStatusChip from "~/components/play-games/PlayGameStatusChip.vue";
import PlayGameEndOverlay from "~/components/play-games/PlayGameEndOverlay.vue";
import PlayGameSurrenderButton from "~/components/play-games/PlayGameSurrenderButton.vue";
import PlayGameMultiplayerLobby from "~/components/play-games/PlayGameMultiplayerLobby.vue";
import PlayGameOnlineBadge from "~/components/play-games/PlayGameOnlineBadge.vue";
import PlayGamePlayerPlate from "~/components/play-games/PlayGamePlayerPlate.vue";
import PlayGameModePicker from "~/components/play-games/PlayGameModePicker.vue";
import type { PlayGameLobbyStartContext } from "~/composables/usePlayGameLobby";
import { usePlayGameUndo } from "~/composables/usePlayGameUndo";
import { usePlayGameFirstMove } from "~/composables/usePlayGameFirstMove";
import { usePlayGamePlayCount } from "~/composables/usePlayGamePlayCount";
import { findPlayGameFirstPlayerId, sortPlayGamePlayerIds } from "~/utils/play-game-first-move";
import {
  GOMOKU_BOARD_SIZE,
  buildGomokuPlayerSides,
  checkGomokuWin,
  createInitialGomokuState,
  findGomokuWinLine,
  isGomokuBoardFull,
  type GomokuOnlineAction,
  type GomokuOnlineState,
  type GomokuPosition,
  type GomokuSide,
} from "./utils/gomoku-online";
import { buildPlayGameWoodStyle, vibratePlayGame } from "~/utils/play-game-feedback";
import { recordPlayGamePlay } from "~/utils/record-play-game-play";
import { computed, onBeforeUnmount, ref, watch } from "~/lib/game/vue";



const { t, tm } = useI18n();
const confirm = useConfirm();
const runtimeConfig = useRuntimeConfig();



const COL_LABELS = "ABCDEFGHIJKLMNO".split("");
/** SVG 棋盘坐标系：交叉点间距 100，四周留 120 放坐标 */
const VIEW = 1640;
const MARGIN = 120;
const STEP = 100;
const STAR_POINTS: ReadonlyArray<readonly [number, number]> = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
];
const END_OVERLAY_DELAY_MS = 1100;

const woodStyle = buildPlayGameWoodStyle(runtimeConfig.public.r2Domain as string | undefined);

const matchStarted = ref(false);
const lobbyRef = ref<InstanceType<typeof PlayGameMultiplayerLobby> | null>(null);
const lobbyState = ref({
  isInRoom: false,
  isHost: false,
  playerCount: 0,
  maxPlayers: 2,
  canStart: false,
  waitingForPlayers: false,
});
const lobbyContext = ref<PlayGameLobbyStartContext | null>(null);
const sessionNotice = ref<string | null>(null);
const multiplayerHandlersReady = ref(false);
const mySide = ref<GomokuSide | null>(null);
const playerSidesMap = ref<Record<string, GomokuSide>>({});
const {
  firstMove,
  pickerOptions: firstMoveOptions,
  hint: firstMoveHint,
  select: selectFirstMove,
  attach: attachFirstMove,
  drawPlayerOrder: drawFirstMoveOrder,
  presetSwap: presetFirstMoveSwap,
  reset: resetFirstMove,
} = usePlayGameFirstMove({ firstSideName: () => getSideName("black") });

const board = ref(createInitialGomokuState().board);
const currentSide = ref<GomokuSide>("black");
const winner = ref<GomokuSide | null>(null);
const isDraw = ref(false);
const moveLog = ref<GomokuOnlineState["moveLog"]>([]);
const moveIndex = ref(0);
const lastMove = ref<GomokuPosition | null>(null);

const showMoveNumbers = ref(false);
const endOverlayVisible = ref(false);
let endOverlayTimer: ReturnType<typeof setTimeout> | null = null;

const undo = usePlayGameUndo<GomokuOnlineState>();
const undoNotice = undo.notice;
/** 被撤回的那颗：原位留一个抬起淡出的虚影 */
const undoGhost = ref<(GomokuPosition & { seq: number; side: GomokuSide }) | null>(null);
let undoGhostSeq = 0;

const boardCells = Array.from({ length: GOMOKU_BOARD_SIZE * GOMOKU_BOARD_SIZE }, (_, index) => {
  const row = Math.floor(index / GOMOKU_BOARD_SIZE);
  const col = index % GOMOKU_BOARD_SIZE;
  return { row, col, key: `${row}-${col}` };
});

const baseRules = computed(() => {
  const rules = tm("gomoku.rules.base") as string[];
  return Array.isArray(rules) ? rules : [];
});

const currentSideLabel = computed(() => getSideName(currentSide.value));
const isHost = computed(() => lobbyState.value.isHost);
const isEnded = computed(() => Boolean(winner.value) || isDraw.value);
const recordRoomId = computed(() => lobbyContext.value?.roomId ?? "");
usePlayGamePlayCount({
  slug: "gomoku",
  active: matchStarted,
  ended: isEnded,
  roomId: recordRoomId,
});
const isMyTurn = computed(
  () => !matchStarted.value || (mySide.value !== null && currentSide.value === mySide.value),
);
const canInteract = computed(
  () => matchStarted.value && !isEnded.value && isMyTurn.value && mySide.value !== null,
);

const turnStatusLabel = computed(() => {
  if (!matchStarted.value || isEnded.value) return "";
  if (isMyTurn.value) return t("gomoku.status.myTurn");
  return t("gomoku.status.theirTurn", { side: currentSideLabel.value });
});

const statusChipVariant = computed((): "accent" | "black" | "white" => {
  if (isMyTurn.value && !isEnded.value) return "accent";
  return currentSide.value === "black" ? "black" : "white";
});

const viewSide = computed<GomokuSide>(() => mySide.value ?? "black");
const topSide = computed<GomokuSide>(() => (viewSide.value === "black" ? "white" : "black"));

const stoneCounts = computed(() => {
  const counts: Record<GomokuSide, number> = { black: 0, white: 0 };
  for (const line of board.value) {
    for (const cell of line) {
      if (cell) counts[cell] += 1;
    }
  }
  return counts;
});

const moveNumberMap = computed(() => {
  const map: Record<string, number> = {};
  moveLog.value.forEach((entry, index) => {
    map[`${entry.row}-${entry.col}`] = index + 1;
  });
  return map;
});

const winLine = computed(() => {
  if (!winner.value || !lastMove.value) return [];
  const line = findGomokuWinLine(board.value, lastMove.value.row, lastMove.value.col);
  return board.value[lastMove.value.row]?.[lastMove.value.col] === winner.value ? line : [];
});

const winKeys = computed(() => new Set(winLine.value.map((point) => `${point.row}-${point.col}`)));

const endTitle = computed(() => {
  if (isDraw.value) return t("gomoku.draw");
  if (!winner.value) return "";
  if (mySide.value) {
    return winner.value === mySide.value ? t("playGames.result.win") : t("playGames.result.lose");
  }
  return t("gomoku.winner", { side: getSideName(winner.value) });
});

const endSubtitle = computed(() => {
  if (winner.value && mySide.value) {
    return `${t("gomoku.winner", { side: getSideName(winner.value) })} · ${t("gomoku.gameOver")}`;
  }
  return t("gomoku.gameOver");
});

const endTitleClass = computed(() => {
  if (isDraw.value) return "text-amber-700 dark:text-amber-300";
  if (mySide.value && winner.value) {
    return winner.value === mySide.value
      ? "text-amber-600 dark:text-amber-300"
      : "text-slate-700 dark:text-slate-200";
  }
  return "text-slate-900 dark:text-slate-50";
});

const canSurrender = computed(
  () => matchStarted.value && Boolean(mySide.value) && !isEnded.value,
);

const canUndo = computed(
  () =>
    canSurrender.value
    && currentSide.value !== mySide.value
    && undo.isAvailable(moveIndex.value),
);

const undoTitle = computed(() =>
  canUndo.value ? t("playGames.undo.title") : t("playGames.undo.unavailable"),
);

const displayLog = computed(() =>
  [...moveLog.value]
    .reverse()
    .slice(0, 24)
    .map((entry) => ({
      id: entry.id,
      side: entry.side,
      text: t("gomoku.log.place", {
        side: getSideName(entry.side),
        coord: formatCoord(entry.row, entry.col),
      }),
    })),
);

function pointPos(index: number) {
  return MARGIN + index * STEP;
}

function getSideName(side: GomokuSide) {
  return t(`gomoku.side.${side}`);
}

function formatCoord(row: number, col: number) {
  return t("gomoku.coord", {
    col: COL_LABELS[col] ?? String(col + 1),
    row: String(GOMOKU_BOARD_SIZE - row),
  });
}

function plateProps(side: GomokuSide) {
  return {
    side,
    name: getSideName(side),
    isMe: mySide.value === side,
    active: matchStarted.value && !isEnded.value && currentSide.value === side,
    winner: winner.value === side,
  };
}

function serializeOnlineState(): GomokuOnlineState {
  return {
    phase: "playing",
    board: board.value.map((line) => [...line]),
    currentSide: currentSide.value,
    winner: winner.value,
    isDraw: isDraw.value,
    moveLog: [...moveLog.value],
    moveIndex: moveIndex.value,
    lastMove: lastMove.value ? { ...lastMove.value } : null,
    playerSides: { ...playerSidesMap.value },
  };
}

function applyOnlineState(state: GomokuOnlineState) {
  board.value = state.board.map((line) => [...line]);
  currentSide.value = state.currentSide;
  winner.value = state.winner;
  isDraw.value = state.isDraw;
  moveLog.value = [...state.moveLog];
  moveIndex.value = state.moveIndex;
  lastMove.value = state.lastMove ? { ...state.lastMove } : null;
  playerSidesMap.value = state.playerSides ?? {};
  undoGhost.value = null;
  const selfId = lobbyContext.value?.playerId;
  if (selfId && playerSidesMap.value[selfId]) {
    mySide.value = playerSidesMap.value[selfId];
  }
}

function broadcastOnlineState(kind: Exclude<GomokuOnlineAction["kind"], "undo">) {
  if (!lobbyContext.value?.mp) return;
  lobbyContext.value.mp.sendAction({ kind, state: serializeOnlineState() });
}

function applyPlayingState(state: GomokuOnlineState) {
  applyOnlineState(state);
  matchStarted.value = true;
  sessionNotice.value = null;
}

/** orderedIds 为 [先手, 后手]；缺省按加入顺序，仅用于开局前的占位 */
function bindPlayerSides(
  ctx: PlayGameLobbyStartContext,
  orderedIds: string[] = sortPlayGamePlayerIds(ctx.players),
) {
  playerSidesMap.value = buildGomokuPlayerSides(orderedIds);
  mySide.value = playerSidesMap.value[ctx.playerId] ?? null;
}

function applyExistingRoomState(ctx: PlayGameLobbyStartContext) {
  const existing = ctx.mp.roomState.value as GomokuOnlineState | null;
  if (existing?.phase === "playing") {
    applyPlayingState(existing);
  }
}

function ensureMultiplayerHandlers(ctx: PlayGameLobbyStartContext) {
  lobbyContext.value = ctx;
  attachFirstMove(ctx.mp);
  bindPlayerSides(ctx);
  applyExistingRoomState(ctx);

  if (multiplayerHandlersReady.value) {
    return;
  }
  multiplayerHandlersReady.value = true;

  ctx.mp.onState((raw: unknown) => {
    const state = raw as GomokuOnlineState;
    if (state?.phase === "playing") {
      undo.clear();
      applyPlayingState(state);
    }
  });

  ctx.mp.onAction((payload: unknown) => {
    const action = payload as GomokuOnlineAction;
    if (action?.kind === "undo") {
      applyRemoteUndo(action);
      return;
    }
    if (action?.kind === "place" || action?.kind === "surrender" || action?.kind === "rematch") {
      const undoRejected = undo.clear() && action.kind === "place" && currentSide.value === mySide.value;
      applyOnlineState(action.state);
      matchStarted.value = true;
      sessionNotice.value = null;
      if (undoRejected) undo.flash(t("playGames.undo.rejected"));
    }
  });

  ctx.mp.onPlayersChange((players: any[]) => {
    if (!lobbyContext.value) return;

    if (players.length === 0) {
      if (ctx.mp.connectionState.value === "reconnecting") return;
      handleSessionEnded(t("gomoku.multiplayer.connectionLost"));
      return;
    }

    // 对局中阵营以局面里的 playerSides 为准，按加入顺序重绑会冲掉交换后的先后手
    if (!matchStarted.value) {
      bindPlayerSides({ ...lobbyContext.value, players });
      return;
    }

    const others = players.filter((player: any) => player.id !== lobbyContext.value?.playerId);
    if (others.length === 0) {
      handleSessionEnded(t("gomoku.multiplayer.opponentLeft"));
    }
  });

  watch(
    () => ctx.mp.connectionState.value,
    (state) => {
      if (!matchStarted.value) return;
      if (state === "reconnecting") {
        sessionNotice.value = t("gomoku.multiplayer.reconnecting");
        return;
      }
      if (state === "connected") {
        if (sessionNotice.value === t("gomoku.multiplayer.reconnecting")) {
          sessionNotice.value = null;
        }
        return;
      }
      if (state === "disconnected") {
        handleSessionEnded(t("gomoku.multiplayer.connectionLost"));
      }
    },
  );
}

function handleSessionEnded(message: string) {
  sessionNotice.value = message;
  matchStarted.value = false;
  winner.value = null;
  isDraw.value = false;
  resetFirstMove();
  resetGame();
}

function onRoomReady(ctx: PlayGameLobbyStartContext) {
  ensureMultiplayerHandlers(ctx);
}

function onHostStartGame(ctx: PlayGameLobbyStartContext) {
  if (!ctx.isHost) return;

  ensureMultiplayerHandlers(ctx);
  bindPlayerSides(ctx, drawFirstMoveOrder());
  resetGame();
  ctx.mp.syncState(serializeOnlineState());
  matchStarted.value = true;
  sessionNotice.value = null;
  void recordPlayGamePlay("gomoku");
}

function onLobbyStateChange(state: typeof lobbyState.value) {
  lobbyState.value = state;
}

function onLobbyLeave() {
  matchStarted.value = false;
  lobbyContext.value = null;
  sessionNotice.value = null;
  mySide.value = null;
  playerSidesMap.value = {};
  resetFirstMove();
  resetGame();
}

function handleLeaveAction() {
  if (matchStarted.value) {
    leaveMatch();
    return;
  }
  lobbyRef.value?.leave();
}

function leaveMatch() {
  lobbyContext.value?.mp.leaveRoom();
  onLobbyLeave();
}

async function exitGuard() {
  if (matchStarted.value && !isEnded.value) {
    const confirmed = await confirm.show({
      title: t("playGames.stage.exitConfirmTitle"),
      message: t("playGames.stage.exitConfirmMessage"),
      confirmText: t("playGames.stage.exit"),
      cancelText: t("common.cancel"),
      type: "danger",
    });
    if (!confirmed) return false;
  }
  if (matchStarted.value) {
    leaveMatch();
  } else if (lobbyState.value.isInRoom) {
    lobbyRef.value?.leave();
  }
  return true;
}

async function handleSurrender() {
  if (!canSurrender.value || !mySide.value) return;

  const confirmed = await confirm.show({
    title: t("gomoku.surrenderConfirmTitle"),
    message: t("gomoku.surrenderConfirmMessage"),
    confirmText: t("gomoku.surrender"),
    cancelText: t("common.cancel"),
    type: "danger",
  });
  if (!confirmed) return;

  undo.clear();
  const loser = mySide.value;
  winner.value = loser === "black" ? "white" : "black";
  isDraw.value = false;
  broadcastOnlineState("surrender");
}

function showUndoGhost(entry: GomokuOnlineState["moveLog"][number] | undefined) {
  if (!entry) return;
  undoGhostSeq += 1;
  undoGhost.value = { seq: undoGhostSeq, side: entry.side, row: entry.row, col: entry.col };
  vibratePlayGame(8);
}

function handleUndo() {
  if (!canUndo.value) return;
  const taken = undo.take();
  if (!taken) return;

  const undone = moveLog.value[moveLog.value.length - 1];
  applyOnlineState(taken.state);
  showUndoGhost(undone);
  lobbyContext.value?.mp.sendAction({
    kind: "undo",
    undoOf: taken.undoOf,
    state: serializeOnlineState(),
  } satisfies GomokuOnlineAction);
  undo.flash(t("playGames.undo.selfNotice"));
}

function applyRemoteUndo(action: Extract<GomokuOnlineAction, { kind: "undo" }>) {
  if (!undo.accepts(action, moveIndex.value, isEnded.value)) return;
  const undone = moveLog.value[moveLog.value.length - 1];
  undo.clear();
  applyOnlineState(action.state);
  showUndoGhost(undone);
  undo.flash(t("playGames.undo.opponentNotice"));
}

function handlePlayAgain() {
  if (!isHost.value || !lobbyContext.value) return;
  bindPlayerSides(lobbyContext.value, drawFirstMoveOrder());
  resetGame();
  lobbyContext.value.mp.syncState(serializeOnlineState());
  void recordPlayGamePlay("gomoku");
}

function resetGame() {
  const next = createInitialGomokuState(playerSidesMap.value);
  board.value = next.board;
  currentSide.value = next.currentSide;
  winner.value = next.winner;
  isDraw.value = next.isDraw;
  moveLog.value = next.moveLog;
  moveIndex.value = next.moveIndex;
  lastMove.value = next.lastMove;
  undoGhost.value = null;
  undo.clear();
}

function canPlaceAt(row: number, col: number) {
  return canInteract.value && board.value[row]?.[col] === null;
}

function handleCellClick(row: number, col: number) {
  if (!canPlaceAt(row, col)) return;
  placeStone(row, col);
}

function placeStone(row: number, col: number) {
  if (!mySide.value) return;
  undoGhost.value = null;

  const before = serializeOnlineState();
  const side = mySide.value;
  const nextBoard = board.value.map((line) => [...line]);
  nextBoard[row]![col] = side;
  board.value = nextBoard;

  moveIndex.value += 1;
  lastMove.value = { row, col };
  moveLog.value = [
    ...moveLog.value,
    {
      id: moveIndex.value,
      side,
      row,
      col,
    },
  ];
  undo.record(before, moveIndex.value);

  if (checkGomokuWin(nextBoard, row, col, side)) {
    winner.value = side;
    broadcastOnlineState("place");
    return;
  }

  if (isGomokuBoardFull(nextBoard)) {
    isDraw.value = true;
    broadcastOnlineState("place");
    return;
  }

  currentSide.value = side === "black" ? "white" : "black";
  broadcastOnlineState("place");
}

function stoneClasses(row: number, col: number, key: string) {
  const side = board.value[row]?.[col];
  return [
    side === "black" ? "pg-stone--black" : "pg-stone--white",
    {
      "is-last": lastMove.value?.row === row && lastMove.value?.col === col,
      "is-win": winKeys.value.has(key),
      "is-dim": winKeys.value.size > 0 && !winKeys.value.has(key),
    },
  ];
}

function clearEndOverlayTimer() {
  if (endOverlayTimer) {
    clearTimeout(endOverlayTimer);
    endOverlayTimer = null;
  }
}

watch(isEnded, (ended) => {
  clearEndOverlayTimer();
  if (!ended) {
    endOverlayVisible.value = false;
    return;
  }
  presetFirstMoveSwap(findPlayGameFirstPlayerId(playerSidesMap.value, "black"));
  // 先让五连高亮播完再盖结算卡
  endOverlayTimer = setTimeout(() => {
    endOverlayVisible.value = true;
    endOverlayTimer = null;
  }, winLine.value.length ? END_OVERLAY_DELAY_MS : 300);
});

watch(moveIndex, (next, previous) => {
  if (next <= previous) return;
  vibratePlayGame(10);
});

watch(winner, (next, previous) => {
  if (!next || previous || !mySide.value) return;
  vibratePlayGame(next === mySide.value ? [30, 50, 30, 50, 60] : 40);
});

onBeforeUnmount(clearEndOverlayTimer);
</script>

<style scoped>
.gk-table {
  width: min(100%, 640px);
  margin-inline: auto;
}

.gk-table__layout {
  display: grid;
  gap: 0.5rem;
}

.play-stage .gk-table {
  flex: 1 1 0;
  width: 100%;
  max-width: none;
  min-height: 0;
  container: gk-table / size;
}

.play-stage .gk-table__layout {
  --gk-stack: 10rem;
  width: min(100%, calc((100cqh - var(--gk-stack)) / 1.05));
  height: 100%;
  align-content: center;
  gap: 0.45rem;
  margin-inline: auto;
}

.play-stage .gk-table__board {
  display: grid;
  min-height: 0;
  place-items: center;
  container-type: inline-size;
}

.play-stage .gk-board {
  width: min(100cqw, calc((100cqh - var(--gk-stack)) / 1.05));
}

@container gk-table (min-aspect-ratio: 6 / 5) {
  .play-stage .gk-table__layout {
    width: min(100%, calc(100cqh / 1.05 + 16rem));
    grid-template-columns: minmax(0, 1fr) 15rem;
    grid-template-rows: auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      "board top"
      "board ."
      "board tools"
      "board bottom";
    column-gap: 1rem;
  }

  .play-stage .gk-table__board {
    grid-area: board;
    container-type: size;
  }

  .play-stage .gk-board {
    width: min(100cqw, calc(100cqh / 1.05));
  }

  .gk-table__top {
    grid-area: top;
  }

  .gk-table__bottom {
    grid-area: bottom;
  }

  .gk-toolbar.gk-table__tools {
    grid-area: tools;
    flex-direction: column;
    align-items: stretch;
  }

  .gk-table__tools :deep(.pg-surrender-btn) {
    width: 100%;
  }
}

/* —— 棋盘：原木外框 + 浅木盘面 —— */
.gk-board {
  position: relative;
  border-radius: 1rem;
  padding: 2.2%;
  background:
    linear-gradient(145deg, #f3d7b0, #d7a56a 55%, #c49256);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.4),
    inset 0 -2px 0 rgb(92 52 18 / 0.28),
    inset 0 0 0 1px rgb(92 52 18 / 0.3),
    0 22px 44px -18px rgb(80 42 12 / 0.45),
    0 4px 10px -4px rgb(80 42 12 / 0.28);
}

.gk-board__surface {
  position: relative;
  aspect-ratio: 1;
  container-type: inline-size;
  border-radius: 0.45rem;
  background:
    radial-gradient(ellipse at 50% 42%, rgb(255 248 230 / 0.5), transparent 70%),
    var(--pg-wood, none) center / cover,
    linear-gradient(160deg, #f8ead0, #efd3a4);
  box-shadow:
    inset 0 0 0 1px rgb(70 30 8 / 0.45),
    inset 0 2px 14px rgb(80 35 8 / 0.32);
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.gk-board.is-ended .gk-board__surface {
  filter: saturate(0.9);
}

.gk-board__lines,
.gk-board__win {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gk-grid line {
  stroke: rgb(60 28 8 / 0.72);
  stroke-width: 2.6;
}

.gk-grid-border {
  fill: none;
  stroke: rgb(60 28 8 / 0.85);
  stroke-width: 6;
}

.gk-star {
  fill: rgb(60 28 8 / 0.85);
}

.gk-coords text {
  fill: rgb(70 32 8 / 0.72);
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 36px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}

/* —— 交互层：每个交叉点一个按钮 —— */
.gk-board__grid {
  position: absolute;
  inset: calc((120 - 50) / 1640 * 100%);
  display: grid;
  grid-template-columns: repeat(15, minmax(0, 1fr));
  grid-template-rows: repeat(15, minmax(0, 1fr));
}

.gk-board__grid.is-locked .gk-cell {
  pointer-events: none;
}

.gk-cell {
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 0;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: default;
  touch-action: manipulation;
}

.gk-cell.is-placeable {
  cursor: pointer;
}

.gk-cell:focus-visible {
  outline: 2px solid rgb(245 158 11 / 0.9);
  outline-offset: -2px;
}

@media (hover: hover) {

  .gk-board__grid[data-side="black"] .gk-cell.is-placeable:hover::after,
  .gk-board__grid[data-side="white"] .gk-cell.is-placeable:hover::after {
    position: absolute;
    inset: 8%;
    border-radius: 50%;
    content: "";
    opacity: 0.45;
    pointer-events: none;
  }

  .gk-board__grid[data-side="black"] .gk-cell.is-placeable:hover::after {
    background: radial-gradient(circle at 34% 28%, #6a6a6a, #111 55%, #000);
  }

  .gk-board__grid[data-side="white"] .gk-cell.is-placeable:hover::after {
    background: radial-gradient(circle at 34% 28%, #fff, #e6e3da 60%, #bdb9ac);
    opacity: 0.7;
  }
}

/* —— 棋子 —— */
.gk-stone {
  display: grid;
  width: 88%;
  height: 88%;
  place-items: center;
  animation: gk-drop 240ms cubic-bezier(0.3, 0.9, 0.4, 1.2) both;
  transition:
    opacity 300ms ease,
    filter 300ms ease;
}

.gk-stone--ghost {
  pointer-events: none;
  animation: gk-lift 360ms ease-in forwards;
}

.gk-board__grid:not(.show-numbers) .gk-stone.is-last:not(.is-win)::after {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 26%;
  height: 26%;
  border-radius: 50%;
  background: #dc2626;
  box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.55);
  content: "";
  transform: translate(-50%, -50%);
}

.gk-stone.is-win {
  z-index: 2;
  animation: gk-win 900ms ease-in-out 3;
}

.gk-stone.is-win::before {
  position: absolute;
  inset: -10%;
  border: 2px solid rgb(250 204 21 / 0.95);
  border-radius: 50%;
  box-shadow: 0 0 10px 2px rgb(250 204 21 / 0.65);
  content: "";
}

.gk-stone.is-dim {
  filter: saturate(0.6) brightness(0.92);
  opacity: 0.82;
}

.gk-stone__num {
  position: relative;
  z-index: 1;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: calc(100cqw / 15 * 0.36);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.gk-stone.pg-stone--black .gk-stone__num {
  color: #f5f5f4;
}

.gk-stone.pg-stone--white .gk-stone__num {
  color: #1c1917;
}

.gk-stone.is-last .gk-stone__num {
  color: #dc2626;
}

.gk-board__win line {
  stroke: rgb(250 204 21 / 0.9);
  stroke-width: 12;
  stroke-linecap: round;
  stroke-dasharray: 1;
  filter: drop-shadow(0 0 8px rgb(250 204 21 / 0.8));
  animation: gk-line 520ms ease-out 180ms both;
}

.gk-toolbar > :deep(div) {
  padding-top: 0;
}

.gk-record__index {
  min-width: 1.6rem;
  color: rgb(var(--mgs-text-muted));
  font-size: 0.75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.5rem;
}

.gk-record-enter-active {
  transition:
    opacity 240ms ease,
    transform 240ms ease;
}

.gk-record-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}

@container (max-width: 380px) {
  .gk-coords {
    display: none;
  }
}

@keyframes gk-drop {
  0% {
    opacity: 0;
    transform: translateY(-14%) scale(1.3);
  }

  70% {
    opacity: 1;
  }

  100% {
    transform: none;
  }
}

@keyframes gk-lift {
  from {
    opacity: 0.9;
    transform: none;
  }

  to {
    opacity: 0;
    transform: translateY(-14%) scale(1.3);
  }
}

@keyframes gk-win {

  0%,
  100% {
    transform: none;
  }

  50% {
    transform: scale(1.1);
  }
}

@keyframes gk-line {
  from {
    stroke-dashoffset: 1;
  }

  to {
    stroke-dashoffset: 0;
  }
}

@media (prefers-reduced-motion: reduce) {

  .gk-stone,
  .gk-stone.is-win,
  .gk-board__win line {
    animation: none;
  }

  .gk-stone--ghost {
    display: none;
  }
}
</style>
