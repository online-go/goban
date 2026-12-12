/*
 * Copyright (C) Online-Go.com
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *  http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Group highlights: a smooth outline around each contiguous set of board
 * points, such as the stones a puzzle is about, or a translucent fill of
 * the board under and around them.
 *
 * This file holds the pure parts: which points a highlight covers, the
 * boundary of their union as closed loops of cell corners, and those loops
 * as rounded paths in pixels. The renderers only stroke or fill the result.
 */

import type { BoardState } from "../engine/BoardState";
import { JGOFIntersection, JGOFNumericPlayerColor } from "../engine/formats/JGOF";
import { decodeMoves } from "../engine/util/move_encoding";

/** The named kinds of highlight. Each kind has a theme-aware default color. */
export type GroupHighlightKind = "target" | "rival";

/**
 * How a highlight is drawn.
 *
 * - `"outline"`: a line around the set, just above the stones.
 * - `"fill"`: the same rounded region filled with a translucent color,
 *   under the stones. It tints the board around and between the stones.
 */
export type GroupHighlightStyle = "outline" | "fill";

/** One set of points to outline. */
export interface GroupHighlight {
    /** The points, as intersections or as a packed move string such as `"aabbcc"`. */
    stones: JGOFIntersection[] | string;

    /** Selects the color, from the board theme. The default is `"target"`. */
    kind?: GroupHighlightKind;

    /**
     * How the points become the outlined set.
     *
     * - `"points"` (default): the points exactly as given, stone or not.
     * - `"chain"`: each given point that holds a stone grows to its whole
     *   chain of same-color stones on the board shown, and points that hold
     *   no stone are dropped. The outline then follows the board: a chain
     *   that extends grows its outline, a captured chain loses it. A point
     *   that held a stone in the starting position counts only while it
     *   holds a stone of that color, so a stone the opponent plays where a
     *   captured stone was is not outlined.
     */
    expand?: "points" | "chain";

    /** How the highlight is drawn. The default is `"outline"`. */
    style?: GroupHighlightStyle;
}

/** The default colors of each kind, for one board theme. */
export type GroupHighlightColors = { [kind in GroupHighlightKind]: string };

/** The default highlight colors on light boards, such as wood. */
export const LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS: GroupHighlightColors = {
    target: "#1e88e5",
    rival: "#e8590c",
};

/** The default highlight colors on dark boards. */
export const DARK_BOARD_GROUP_HIGHLIGHT_COLORS: GroupHighlightColors = {
    target: "#64b5f6",
    rival: "#ffa94d",
};

/** A corner of the cell grid. Corner `[x, y]` is the top-left corner of cell `(x, y)`. */
export type GridCorner = [number, number];

/** A pixel position. */
export type PixelPoint = [number, number];

/**
 * One rounded corner of an outline: the line arrives at `start`, turns
 * along a circular arc of `radius` and leaves from `end`. `corner` is the
 * sharp corner the arc replaces. `clockwise` is the turn direction in
 * screen coordinates (y down).
 */
export interface OutlineCorner {
    start: PixelPoint;
    corner: PixelPoint;
    end: PixelPoint;
    radius: number;
    clockwise: boolean;
}

/** A closed rounded outline, one entry per corner. */
export type OutlineLoop = OutlineCorner[];

/** Where the cell grid is on screen and how the outline sits in it, in pixels. */
export interface OutlineLayout extends GridPlacement {
    /**
     * How far the line is moved into the set from the cell boundary where
     * the cell outside has no room, so that it does not cover a neighboring
     * stone or the outline of an adjacent set.
     */
    inset: number;
    /**
     * How far the line is moved out of the set from the cell boundary where
     * the cell outside has room, leaving a gap between it and the stones.
     */
    outset: number;
    /**
     * Whether cell `(x, y)`, just outside the set, has room for the line.
     * Without it, the line is inset everywhere.
     */
    room?: (x: number, y: number) => boolean;
    /** The arc radius at a corner that turns around the set (an outer corner). */
    convex_radius: number;
    /** The arc radius at a corner that turns into the set (an inner corner). */
    concave_radius: number;
}

/**
 * The points `highlight` covers on `board`, without duplicates and without
 * points off the board. `start`, the board of the starting position, sets
 * the color each point of a `"chain"` highlight must hold.
 */
export function groupHighlightPoints(
    highlight: GroupHighlight,
    board: BoardState,
    start?: JGOFNumericPlayerColor[][],
): JGOFIntersection[] {
    const { width, height } = board;
    const given =
        typeof highlight.stones === "string"
            ? decodeMoves(highlight.stones, width, height)
            : highlight.stones;
    const seen = new Set<number>();
    const ret: JGOFIntersection[] = [];
    const add = ({ x, y }: JGOFIntersection) => {
        if (!seen.has(y * width + x)) {
            seen.add(y * width + x);
            ret.push({ x, y });
        }
    };

    for (const pt of given) {
        if (pt.x < 0 || pt.y < 0 || pt.x >= width || pt.y >= height) {
            continue;
        }
        if (highlight.expand !== "chain") {
            add(pt);
            continue;
        }
        const color = board.board[pt.y][pt.x];
        const start_color = start?.[pt.y]?.[pt.x];
        if (!color || (start_color && start_color !== color) || seen.has(pt.y * width + pt.x)) {
            continue;
        }
        board.getRawStoneString(pt.x, pt.y, true).forEach(add);
    }
    return ret;
}

/**
 * One group highlight resolved for drawing: its style, its color and its
 * outlines in pixels. A fill fills the loops with the even-odd rule, so a
 * hole stays empty.
 */
export interface GroupHighlightOutline {
    style: GroupHighlightStyle;
    color: string;
    loops: OutlineLoop[];
}

/** Everything needed to draw the group highlights. Equal keys draw the same. */
export interface GroupHighlightDrawing {
    outlines: GroupHighlightOutline[];
    /** The width of an outline. */
    line_width: number;
    /** The opacity of a fill. */
    fill_opacity: number;
    key: string;
}

/**
 * The opacity of a `"fill"` highlight. Only the board around the stones
 * shows it, so it is high: at lower values blue over wood turns gray and
 * orange over dark boards turns brown.
 */
export const GROUP_HIGHLIGHT_FILL_OPACITY = 0.6;

/** Where the cell grid is on screen, in pixels. */
export interface GridPlacement {
    /** The pixel position of grid corner `[0, 0]`. */
    origin: PixelPoint;
    /** The size of one cell. */
    square_size: number;
    /**
     * The size of the drawing, in pixels, from `[0, 0]`. The line is moved
     * out only into cells that are wholly inside it. The default is the
     * board's cells.
     */
    area?: PixelPoint;
}

/**
 * `highlights` as outlines in pixels, for the stones on `board`. `start` is
 * the board of the starting position (see {@link groupHighlightPoints}),
 * `colors` the board theme's colors.
 */
export function groupHighlightDrawing(
    highlights: readonly GroupHighlight[],
    board: BoardState,
    start: JGOFNumericPlayerColor[][] | undefined,
    placement: GridPlacement,
    colors: GroupHighlightColors,
): GroupHighlightDrawing {
    const ss = placement.square_size;
    const line_width = Math.min(5, Math.max(1.5, ss * 0.075));
    const gap = Math.min(2, Math.max(0.5, ss * 0.025));
    const fill_outset = ss * 0.1;
    const resolved = highlights
        .map((highlight) => ({
            style: highlight.style ?? "outline",
            color: colors[highlight.kind ?? "target"],
            points: groupHighlightPoints(highlight, board, start),
        }))
        .filter(({ points }) => points.length > 0);

    const highlighted = new Set(
        resolved.flatMap(({ points }) => points.map((p) => p.y * board.width + p.x)),
    );
    const [ox, oy] = placement.origin;
    const [area_width, area_height] = placement.area ?? [
        ox + board.width * ss,
        oy + board.height * ss,
    ];
    const outline_layout: OutlineLayout = {
        ...placement,
        /* The line goes around the set with a gap between it and the stones.
         * Where it would cover the outline of another set or be cut off at
         * the edge of the drawing, it lies just inside the cells instead. */
        inset: line_width / 2,
        outset: gap + line_width / 2,
        room: (x, y) =>
            ox + x * ss >= -0.5 &&
            oy + y * ss >= -0.5 &&
            ox + (x + 1) * ss <= area_width + 0.5 &&
            oy + (y + 1) * ss <= area_height + 0.5 &&
            !(x >= 0 && x < board.width && highlighted.has(y * board.width + x)),
        convex_radius: ss * 0.36,
        concave_radius: ss * 0.26,
    };
    /* A fill reaches further past the stones, so that the ring of board
     * around them shows the color. It stops where a line would. */
    const fill_layout: OutlineLayout = { ...outline_layout, outset: fill_outset };
    const outlines = resolved.map(({ style, color, points }) => {
        const layout = style === "fill" ? fill_layout : outline_layout;
        return {
            style,
            color,
            loops: boundaryLoops(points).map((loop) => roundedLoop(loop, layout)),
        };
    });
    return {
        outlines,
        line_width,
        fill_opacity: GROUP_HIGHLIGHT_FILL_OPACITY,
        key: [
            line_width,
            GROUP_HIGHLIGHT_FILL_OPACITY,
            ...outlines.map(
                ({ style, color, loops }) => `${style}:${color}:${outlineSvgPath(loops)}`,
            ),
        ].join("|"),
    };
}

function cornerKey(c: GridCorner): string {
    return `${c[0]},${c[1]}`;
}

function sign(n: number): number {
    return n > 0 ? 1 : n < 0 ? -1 : 0;
}

function direction(from: GridCorner, to: GridCorner): GridCorner {
    return [sign(to[0] - from[0]), sign(to[1] - from[1])];
}

function sameDirection(a: GridCorner, b: GridCorner): boolean {
    return a[0] === b[0] && a[1] === b[1];
}

/**
 * Every closed loop of the boundary of the union of `points`' cells.
 *
 * Each loop is a list of grid corners with collinear corners dropped. The
 * set is always on the right of the direction of travel (screen
 * coordinates, y down), so an outer loop runs clockwise and the loop
 * around a hole runs counterclockwise. Points connected through a shared
 * side (4-connectivity) share a loop; points that touch only at a corner
 * get separate loops. Each loop starts at its top-most, then left-most
 * corner, and loops come in the order of those corners.
 */
export function boundaryLoops(points: readonly JGOFIntersection[]): GridCorner[][] {
    const cells = new Set(points.map((p) => `${p.x},${p.y}`));
    const has = (x: number, y: number) => cells.has(`${x},${y}`);

    /* The boundary edges, each directed with the set on its right, keyed by
     * the corner they leave from. A side shared by two cells is not on the
     * boundary. */
    const edges = new Map<string, { from: GridCorner; tos: GridCorner[] }>();
    const addEdge = (from: GridCorner, to: GridCorner) => {
        const key = cornerKey(from);
        let entry = edges.get(key);
        if (!entry) {
            entry = { from, tos: [] };
            edges.set(key, entry);
        }
        entry.tos.push(to);
    };
    for (const { x, y } of points) {
        if (!has(x, y - 1)) {
            addEdge([x, y], [x + 1, y]);
        }
        if (!has(x + 1, y)) {
            addEdge([x + 1, y], [x + 1, y + 1]);
        }
        if (!has(x, y + 1)) {
            addEdge([x + 1, y + 1], [x, y + 1]);
        }
        if (!has(x - 1, y)) {
            addEdge([x, y + 1], [x, y]);
        }
    }
    /* A duplicate point would add its edges twice; one copy is enough. */
    for (const entry of edges.values()) {
        const unique = new Map(entry.tos.map((to) => [cornerKey(to), to]));
        entry.tos = [...unique.values()];
    }

    const starts = [...edges.values()]
        .map((e) => e.from)
        .sort((a, b) => a[1] - b[1] || a[0] - b[0]);

    const loops: GridCorner[][] = [];
    for (const start of starts) {
        if (edges.get(cornerKey(start))!.tos.length === 0) {
            continue;
        }
        const path: GridCorner[] = [start];
        let at = start;
        let heading: GridCorner | undefined;
        for (;;) {
            const next = takeEdge(edges, at, heading);
            if (!next) {
                break;
            }
            heading = direction(at, next);
            if (next[0] === start[0] && next[1] === start[1]) {
                break;
            }
            path.push(next);
            at = next;
        }
        loops.push(dropCollinear(path));
    }
    return loops;
}

/* Leave `at` along one of its boundary edges. Where two cells meet only at
 * a corner there are two ways on; the one that turns right stays with the
 * cell the path is already tracing. */
function takeEdge(
    edges: Map<string, { from: GridCorner; tos: GridCorner[] }>,
    at: GridCorner,
    heading: GridCorner | undefined,
): GridCorner | undefined {
    const tos = edges.get(cornerKey(at))?.tos;
    if (!tos || tos.length === 0) {
        return undefined;
    }
    let pick = 0;
    if (heading && tos.length > 1) {
        const right: GridCorner = [-heading[1], heading[0]];
        const found = tos.findIndex((to) => {
            return sameDirection(direction(at, to), right);
        });
        pick = Math.max(0, found);
    }
    return tos.splice(pick, 1)[0];
}

function dropCollinear(path: GridCorner[]): GridCorner[] {
    const n = path.length;
    if (n < 4) {
        return path;
    }
    return path.filter((here, i) => {
        const prev = path[(i + n - 1) % n];
        const next = path[(i + 1) % n];
        return !sameDirection(direction(prev, here), direction(here, next));
    });
}

/**
 * `loop` in pixels, with every corner replaced by a circular arc.
 *
 * Each cell side of the loop is moved `layout.outset` out of the set where
 * the cell outside it has room, and `layout.inset` into the set where it
 * does not. Where the two meet along a straight side, the line steps
 * between them on a 45 degree ramp. A radius is cut down where an edge is
 * too short to hold the arcs at both of its ends.
 */
export function roundedLoop(loop: readonly GridCorner[], layout: OutlineLayout): OutlineLoop {
    const ss = layout.square_size;
    const [ox, oy] = layout.origin;

    /* The loop as runs of cell sides with one direction and one offset into the set. */
    const runs: { from: GridCorner; dir: GridCorner; offset: number }[] = [];
    for (let i = 0; i < loop.length; ++i) {
        const to = loop[(i + 1) % loop.length];
        const dir = direction(loop[i], to);
        for (
            let at = loop[i];
            at[0] !== to[0] || at[1] !== to[1];
            at = [at[0] + dir[0], at[1] + dir[1]]
        ) {
            /* The set is on the right of the direction of travel, so the cell outside is on the left. */
            const x = Math.floor(at[0] + (dir[0] + dir[1]) / 2);
            const y = Math.floor(at[1] + (dir[1] - dir[0]) / 2);
            const offset = layout.room?.(x, y) ? -layout.outset : layout.inset;
            const last = runs[runs.length - 1];
            if (!last || !sameDirection(last.dir, dir) || last.offset !== offset) {
                runs.push({ from: at, dir, offset });
            }
        }
    }

    /* The sharp corners. The right-hand normal of a direction, in screen coordinates, points into the set. */
    const sharp: PixelPoint[] = [];
    for (let i = 0; i < runs.length; ++i) {
        const a = runs[(i + runs.length - 1) % runs.length];
        const b = runs[i];
        const vx = ox + b.from[0] * ss;
        const vy = oy + b.from[1] * ss;
        if (sameDirection(a.dir, b.dir)) {
            const h = Math.abs(a.offset - b.offset) / 2;
            sharp.push([
                vx - b.dir[1] * a.offset - b.dir[0] * h,
                vy + b.dir[0] * a.offset - b.dir[1] * h,
            ]);
            sharp.push([
                vx - b.dir[1] * b.offset + b.dir[0] * h,
                vy + b.dir[0] * b.offset + b.dir[1] * h,
            ]);
        } else {
            sharp.push([
                vx - a.dir[1] * a.offset - b.dir[1] * b.offset,
                vy + a.dir[0] * a.offset + b.dir[0] * b.offset,
            ]);
        }
    }

    const n = sharp.length;
    const ret: OutlineLoop = [];
    for (let i = 0; i < n; ++i) {
        const prev = sharp[(i + n - 1) % n];
        const here = sharp[i];
        const next = sharp[(i + 1) % n];
        const len_in = Math.hypot(here[0] - prev[0], here[1] - prev[1]);
        const len_out = Math.hypot(next[0] - here[0], next[1] - here[1]);
        const ux_in = (here[0] - prev[0]) / len_in;
        const uy_in = (here[1] - prev[1]) / len_in;
        const ux_out = (next[0] - here[0]) / len_out;
        const uy_out = (next[1] - here[1]) / len_out;
        const cross = ux_in * uy_out - uy_in * ux_out;
        const dot = ux_in * ux_out + uy_in * uy_out;
        /* The tangent of half the turning angle. */
        const tan_half = Math.abs(cross) / (1 + dot);
        const wanted = cross > 0 ? layout.convex_radius : layout.concave_radius;
        const along = Math.max(0, Math.min(wanted * tan_half, len_in / 2, len_out / 2));
        ret.push({
            start: [here[0] - ux_in * along, here[1] - uy_in * along],
            corner: here,
            end: [here[0] + ux_out * along, here[1] + uy_out * along],
            radius: tan_half > 0 ? along / tan_half : 0,
            clockwise: cross > 0,
        });
    }
    return ret;
}

function fmt(n: number): string {
    return (Math.round(n * 100) / 100).toString();
}

/** The SVG path data of `loops`, one closed subpath per loop. */
export function outlineSvgPath(loops: readonly OutlineLoop[]): string {
    const parts: string[] = [];
    for (const loop of loops) {
        if (loop.length === 0) {
            continue;
        }
        const first = loop[0];
        parts.push(`M${fmt(first.end[0])} ${fmt(first.end[1])}`);
        for (let i = 1; i <= loop.length; ++i) {
            const c = loop[i % loop.length];
            parts.push(`L${fmt(c.start[0])} ${fmt(c.start[1])}`);
            if (c.radius > 0) {
                parts.push(
                    `A${fmt(c.radius)} ${fmt(c.radius)} 0 0 ${c.clockwise ? 1 : 0} ` +
                        `${fmt(c.end[0])} ${fmt(c.end[1])}`,
                );
            }
        }
        parts.push("Z");
    }
    return parts.join(" ");
}

/** The subset of the canvas 2D context that {@link traceOutline} uses. */
export interface OutlinePathContext {
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
    closePath(): void;
}

/** Adds `loops` to the current path of a canvas context, one closed subpath per loop. */
export function traceOutline(ctx: OutlinePathContext, loops: readonly OutlineLoop[]): void {
    for (const loop of loops) {
        if (loop.length === 0) {
            continue;
        }
        ctx.moveTo(loop[0].end[0], loop[0].end[1]);
        for (let i = 1; i <= loop.length; ++i) {
            const c = loop[i % loop.length];
            ctx.lineTo(c.start[0], c.start[1]);
            ctx.arcTo(c.corner[0], c.corner[1], c.end[0], c.end[1], c.radius);
        }
        ctx.closePath();
    }
}
