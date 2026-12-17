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

import {
    boundaryLoops,
    DARK_BOARD_GROUP_HIGHLIGHT_COLORS,
    groupHighlightDrawing,
    GridPlacement,
    groupHighlightPoints,
    LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS,
    OutlineLayout,
    outlineSvgPath,
    roundedLoop,
    traceOutline,
} from "../../src/Goban/group_highlights";
import { JGOFIntersection, JGOFNumericPlayerColor } from "../../src/engine/formats/JGOF";
import { BoardState } from "../../src/engine/BoardState";
import { THEMES } from "../../src/Goban/themes";
import { callbacks } from "../../src/Goban/callbacks";

function pts(...coords: Array<[number, number]>): JGOFIntersection[] {
    return coords.map(([x, y]) => ({ x, y }));
}

/** A board from rows of `.`, `X` (black) and `O` (white). */
function board(...rows: string[]): JGOFNumericPlayerColor[][] {
    return rows.map((row) =>
        row.split("").map((c) => (c === "X" ? 1 : c === "O" ? 2 : 0) as JGOFNumericPlayerColor),
    );
}

/** A board state from rows, as {@link board} reads them. */
function state(...rows: string[]): BoardState {
    return new BoardState({ board: board(...rows) });
}

const LAYOUT: OutlineLayout = {
    origin: [0, 0],
    square_size: 10,
    inset: 1,
    outset: 2,
    convex_radius: 3,
    concave_radius: 2,
};

describe("boundaryLoops", () => {
    test("no points, no loops", () => {
        expect(boundaryLoops([])).toEqual([]);
    });

    test("a single stone is one square", () => {
        expect(boundaryLoops(pts([2, 3]))).toEqual([
            [
                [2, 3],
                [3, 3],
                [3, 4],
                [2, 4],
            ],
        ]);
    });

    test("an L-shape is one loop with one inner corner", () => {
        // X .
        // X X
        expect(boundaryLoops(pts([0, 0], [0, 1], [1, 1]))).toEqual([
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [2, 1],
                [2, 2],
                [0, 2],
            ],
        ]);
    });

    test("a straight line of stones keeps only its four corners", () => {
        expect(boundaryLoops(pts([0, 0], [1, 0], [2, 0]))).toEqual([
            [
                [0, 0],
                [3, 0],
                [3, 1],
                [0, 1],
            ],
        ]);
    });

    test("a group around an empty point has an outer loop and a hole loop", () => {
        // X X X
        // X . X
        // X X X
        const ring = pts([0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]);
        expect(boundaryLoops(ring)).toEqual([
            [
                [0, 0],
                [3, 0],
                [3, 3],
                [0, 3],
            ],
            /* The hole runs the other way: the set is always on the right. */
            [
                [1, 1],
                [1, 2],
                [2, 2],
                [2, 1],
            ],
        ]);
    });

    test("two separate groups are two loops", () => {
        expect(boundaryLoops(pts([0, 0], [3, 1], [3, 2]))).toEqual([
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
            [
                [3, 1],
                [4, 1],
                [4, 3],
                [3, 3],
            ],
        ]);
    });

    test("stones that touch only at a corner are separate loops", () => {
        const loops = boundaryLoops(pts([0, 0], [1, 1]));
        expect(loops).toEqual([
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
            [
                [1, 1],
                [2, 1],
                [2, 2],
                [1, 2],
            ],
        ]);
    });

    test("a boundary that touches itself at a corner is one loop through that corner twice", () => {
        // X X X
        // X . X
        // . X X
        // The empty points (1,1) and (0,2) meet at grid corner (1, 2), and so
        // do the stones (0,1) and (1,2).
        const loops = boundaryLoops(pts([0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [1, 2], [2, 2]));
        expect(loops.length).toBe(1);
        const corners = loops[0].map(([x, y]) => `${x},${y}`);
        expect(corners.filter((c) => c === "1,2").length).toBe(2);
        expect(new Set(corners).size).toBe(corners.length - 1);
    });

    test("duplicate points are ignored", () => {
        expect(boundaryLoops(pts([1, 1], [1, 1]))).toEqual(boundaryLoops(pts([1, 1])));
    });
});

describe("roundedLoop", () => {
    test("a single stone is a square moved in by the inset, with round corners", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0]))[0], LAYOUT);
        expect(loop.map((c) => c.corner)).toEqual([
            [1, 1],
            [9, 1],
            [9, 9],
            [1, 9],
        ]);
        expect(loop[0]).toEqual({
            start: [1, 4],
            corner: [1, 1],
            end: [4, 1],
            radius: 3,
            clockwise: true,
        });
        expect(loop.every((c) => c.clockwise && c.radius === 3)).toBe(true);
    });

    test("the origin and square size place the loop", () => {
        const loop = roundedLoop(boundaryLoops(pts([2, 1]))[0], {
            ...LAYOUT,
            origin: [5, 7],
            inset: 0,
        });
        expect(loop.map((c) => c.corner)).toEqual([
            [25, 17],
            [35, 17],
            [35, 27],
            [25, 27],
        ]);
    });

    test("an inner corner turns the other way, with the inner radius", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0], [0, 1], [1, 1]))[0], LAYOUT);
        const inner = loop[2];
        /* Grid corner (1, 1), where both edges moved in by the inset meet. */
        expect(inner.corner).toEqual([9, 11]);
        expect(inner.clockwise).toBe(false);
        expect(inner.radius).toBe(2);
        expect(loop.filter((c) => !c.clockwise).length).toBe(1);
    });

    test("a hole grows by the inset and all its corners turn inward", () => {
        const ring = pts([0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]);
        const hole = roundedLoop(boundaryLoops(ring)[1], LAYOUT);
        expect(hole.map((c) => c.corner)).toEqual([
            [9, 9],
            [9, 21],
            [21, 21],
            [21, 9],
        ]);
        expect(hole.every((c) => !c.clockwise)).toBe(true);
    });

    test("a radius too big for its edges is cut down to fit", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0]))[0], {
            ...LAYOUT,
            convex_radius: 100,
        });
        /* The square is 8 wide after the inset, so the corners meet at the middle. */
        expect(loop.every((c) => c.radius === 4)).toBe(true);
    });
});

describe("roundedLoop with room outside", () => {
    test("a side with room is moved out by the outset", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0]))[0], { ...LAYOUT, room: () => true });
        expect(loop.map((c) => c.corner)).toEqual([
            [-2, -2],
            [12, -2],
            [12, 12],
            [-2, 12],
        ]);
    });

    test("where the room ends along a side, the line steps in on a 45 degree ramp", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0], [1, 0]))[0], {
            ...LAYOUT,
            room: (x, y) => x === 0 && y === -1,
        });
        expect(loop.map((c) => c.corner)).toEqual([
            [1, -2],
            [8.5, -2],
            [11.5, 1],
            [19, 1],
            [19, 9],
            [1, 9],
        ]);
        /* The ramp turns out of the set and then back along the side. */
        expect(loop[1].clockwise).toBe(true);
        expect(loop[1].radius).toBeCloseTo(3);
        expect(loop[2].clockwise).toBe(false);
        expect(loop[2].radius).toBeCloseTo(2);
    });

    test("the arcs of a ramp meet the straight parts at a tangent", () => {
        const loop = roundedLoop(boundaryLoops(pts([0, 0], [1, 0]))[0], {
            ...LAYOUT,
            room: (x, y) => x === 0 && y === -1,
        });
        for (const c of loop) {
            const to_start = Math.hypot(c.start[0] - c.corner[0], c.start[1] - c.corner[1]);
            const to_end = Math.hypot(c.end[0] - c.corner[0], c.end[1] - c.corner[1]);
            expect(to_start).toBeCloseTo(to_end);
        }
    });
});

describe("outline paths", () => {
    const single = [roundedLoop(boundaryLoops(pts([0, 0]))[0], LAYOUT)];

    test("SVG path of a single stone", () => {
        expect(outlineSvgPath(single)).toBe(
            "M4 1 L6 1 A3 3 0 0 1 9 4 L9 6 A3 3 0 0 1 6 9 L4 9 A3 3 0 0 1 1 6 L1 4 A3 3 0 0 1 4 1 Z",
        );
    });

    test("SVG path has one subpath per loop", () => {
        const loops = boundaryLoops(pts([0, 0], [3, 3])).map((l) => roundedLoop(l, LAYOUT));
        expect(outlineSvgPath(loops).match(/M/g)?.length).toBe(2);
        expect(outlineSvgPath(loops).match(/Z/g)?.length).toBe(2);
    });

    test("canvas trace of a single stone", () => {
        const calls: string[] = [];
        traceOutline(
            {
                moveTo: (x, y) => calls.push(`M${x},${y}`),
                lineTo: (x, y) => calls.push(`L${x},${y}`),
                arcTo: (x1, y1, x2, y2, r) => calls.push(`A${x1},${y1},${x2},${y2},${r}`),
                closePath: () => calls.push("Z"),
            },
            single,
        );
        expect(calls).toEqual([
            "M4,1",
            "L6,1",
            "A9,1,9,4,3",
            "L9,6",
            "A9,9,6,9,3",
            "L4,9",
            "A1,9,1,6,3",
            "L1,4",
            "A1,1,4,1,3",
            "Z",
        ]);
    });
});

describe("groupHighlightPoints", () => {
    const b = state(
        // 0123
        "XX.O", // 0
        ".X.O", // 1
        "..OO", // 2
        "X...", // 3
    );

    test("points are taken exactly as given, stone or not", () => {
        expect(groupHighlightPoints({ stones: pts([0, 0], [2, 1]) }, b)).toEqual(
            pts([0, 0], [2, 1]),
        );
    });

    test("packed coordinates are decoded", () => {
        expect(groupHighlightPoints({ stones: "aacb" }, b)).toEqual(pts([0, 0], [2, 1]));
    });

    test("duplicates and points off the board are dropped", () => {
        expect(groupHighlightPoints({ stones: pts([0, 0], [0, 0], [4, 0], [-1, 2]) }, b)).toEqual(
            pts([0, 0]),
        );
    });

    test("points with coordinates that are not integers are dropped", () => {
        const given = [
            { x: 0.1, y: 0 },
            { x: 0, y: 0.5 },
            { x: NaN, y: 0 },
            { x: 1, y: NaN },
            { x: Infinity, y: 0 },
            { x: 2, y: 1 },
        ];
        expect(groupHighlightPoints({ stones: given }, b)).toEqual(pts([2, 1]));
        expect(
            groupHighlightPoints({ stones: [...given, { x: 3, y: 0 }], expand: "chain" }, b),
        ).toEqual(expect.arrayContaining(pts([3, 0], [3, 1], [3, 2], [2, 2])));
    });

    test("chain grows each stone to its whole chain", () => {
        const got = groupHighlightPoints({ stones: "ab", expand: "chain" }, b);
        expect(got).toEqual([]);
        const chain = groupHighlightPoints({ stones: "aa", expand: "chain" }, b);
        expect(chain).toHaveLength(3);
        expect(chain).toEqual(expect.arrayContaining(pts([0, 0], [1, 0], [1, 1])));
    });

    test("chain does not cross to the other color or a diagonal", () => {
        const chain = groupHighlightPoints({ stones: pts([3, 0]), expand: "chain" }, b);
        expect(chain).toEqual(expect.arrayContaining(pts([3, 0], [3, 1], [3, 2], [2, 2])));
        expect(chain).toHaveLength(4);
    });

    test("chain drops empty points and keeps each chain once", () => {
        const chain = groupHighlightPoints(
            { stones: pts([2, 0], [0, 0], [1, 1], [0, 3]), expand: "chain" },
            b,
        );
        expect(chain).toHaveLength(4);
        expect(chain).toEqual(expect.arrayContaining(pts([0, 0], [1, 0], [1, 1], [0, 3])));
    });
});

describe("groupHighlightPoints with a starting position", () => {
    const start = board(
        // 0123
        "XX..", // 0
        ".O..", // 1
    );

    test("a point that changed color since the start is dropped", () => {
        /* The black stones were captured and white played at (0, 0). */
        const now = state("O...", ".O..");
        expect(groupHighlightPoints({ stones: "aaba", expand: "chain" }, now, start)).toEqual([]);
    });

    test("a point that kept its color still grows to its chain", () => {
        const now = state("XXX.", ".O..");
        const chain = groupHighlightPoints({ stones: "aa", expand: "chain" }, now, start);
        expect(chain).toHaveLength(3);
    });

    test("a point empty at the start takes any stone", () => {
        const now = state("XXO.", ".O..");
        expect(groupHighlightPoints({ stones: "ca", expand: "chain" }, now, start)).toEqual(
            pts([2, 0]),
        );
    });
});

describe("groupHighlightDrawing", () => {
    const b = state("XX..", "...O", "....");
    const placement: GridPlacement = { origin: [0, 0], square_size: 20 };
    const draw = (
        highlights: Parameters<typeof groupHighlightDrawing>[0],
        colors = LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS,
        at = placement,
    ) => groupHighlightDrawing(highlights, b, undefined, at, colors);

    test("each highlight with points is one outline in its kind's color", () => {
        const drawing = draw([
            { stones: "aa", expand: "chain" },
            { stones: "db", kind: "rival" },
            { stones: "cc", expand: "chain" },
        ]);
        expect(drawing.outlines.map((o) => o.color)).toEqual([
            LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS.target,
            LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS.rival,
        ]);
        expect(drawing.outlines[0].loops).toHaveLength(1);
        expect(drawing.line_width).toBe(1.5);
    });

    test("the line goes around the stones with a gap, next to stones and empty points alike", () => {
        const corners = (d: ReturnType<typeof draw>) => d.outlines[0].loops[0].map((c) => c.corner);
        /* Inset 0.75, outset 1.25. Right of a1 is a stone, below it an empty
         * point; off the board, the drawing ends. */
        expect(corners(draw([{ stones: "aa" }]))).toEqual([
            [0.75, 0.75],
            [21.25, 0.75],
            [21.25, 21.25],
            [0.75, 21.25],
        ]);
    });

    test("where two outlines meet, each stays on its own side", () => {
        const drawing = draw([{ stones: "aa" }, { stones: "ab", kind: "rival" }]);
        expect(drawing.outlines[0].loops[0].map((c) => c.corner)).toContainEqual([21.25, 19.25]);
        expect(drawing.outlines[1].loops[0].map((c) => c.corner)).toContainEqual([0.75, 20.75]);
    });

    test("the line goes out past the board edge only where the drawing has room", () => {
        const corners = (at: GridPlacement) =>
            draw([{ stones: "aa" }], undefined, at).outlines[0].loops[0].map((c) => c.corner);
        expect(corners({ origin: [20, 20], square_size: 20, area: [120, 100] })[0]).toEqual([
            18.75, 18.75,
        ]);
        expect(corners({ ...placement, area: [80, 20] })[2]).toEqual([21.25, 19.25]);
    });

    test("a point off the board is never taken for a highlighted point", () => {
        /* Left of b1 is off the board; it must not alias d1 of the row above. */
        const corners = draw([{ stones: "ab" }, { stones: "da", kind: "rival" }], undefined, {
            origin: [20, 0],
            square_size: 20,
            area: [120, 60],
        }).outlines[0].loops[0].map((c) => c.corner);
        expect(corners[0]).toEqual([18.75, 18.75]);
    });

    test("malformed points draw nothing, and the valid points of the same list still draw", () => {
        const malformed = [
            { x: 0.1, y: 0 },
            { x: 1, y: 0.5 },
            { x: NaN, y: 0 },
            { x: 0, y: NaN },
        ];
        for (const expand of ["points", "chain"] as const) {
            expect(draw([{ stones: malformed, expand }]).outlines).toEqual([]);
            expect(draw([{ stones: [...malformed, { x: 0, y: 0 }], expand }]).key).toBe(
                draw([{ stones: pts([0, 0]), expand }]).key,
            );
        }
    });

    test("no highlights draw nothing", () => {
        expect(draw([]).outlines).toEqual([]);
    });

    test("the style defaults to outline", () => {
        const drawing = draw([{ stones: "aa" }, { stones: "db", style: "outline" }]);
        expect(drawing.outlines.map((o) => o.style)).toEqual(["outline", "outline"]);
    });

    test("a fill covers the same region as the outline, but reaches further past the stones", () => {
        const corners = (d: ReturnType<typeof draw>) => d.outlines[0].loops[0].map((c) => c.corner);
        const fill = draw([{ stones: "aa", style: "fill" }]);
        expect(fill.outlines[0].style).toBe("fill");
        expect(fill.outlines[0].color).toBe(LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS.target);
        /* The fill outset is 0.1 of a square; the drawing edge and a
         * neighboring set still take the inset, as the outline does. */
        expect(corners(fill)).toEqual([
            [0.75, 0.75],
            [22, 0.75],
            [22, 22],
            [0.75, 22],
        ]);
        const met = draw([
            { stones: "aa", style: "fill" },
            { stones: "ab", kind: "rival", style: "fill" },
        ]);
        expect(met.outlines[0].loops[0].map((c) => c.corner)).toContainEqual([22, 19.25]);
    });

    test("a fill keeps the hole of a ring", () => {
        const ring = state("XXX", "X.X", "XXX");
        const drawing = groupHighlightDrawing(
            [{ stones: "aa", expand: "chain", style: "fill" }],
            ring,
            undefined,
            placement,
            LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS,
        );
        expect(drawing.outlines[0].loops).toHaveLength(2);
    });

    test("the key changes with the style", () => {
        expect(draw([{ stones: "aa", style: "fill" }]).key).not.toBe(draw([{ stones: "aa" }]).key);
    });

    test("the key changes with the points, the colors and the placement only", () => {
        const base = draw([{ stones: "aa", expand: "chain" }]).key;
        expect(draw([{ stones: "ba", expand: "chain" }]).key).toBe(base);
        expect(draw([{ stones: "aa" }]).key).not.toBe(base);
        expect(
            draw([{ stones: "aa", expand: "chain" }], DARK_BOARD_GROUP_HIGHLIGHT_COLORS).key,
        ).not.toBe(base);
        expect(
            draw([{ stones: "aa", expand: "chain" }], undefined, { ...placement, square_size: 30 })
                .key,
        ).not.toBe(base);
        expect(
            draw([{ stones: "aa", expand: "chain" }], undefined, { ...placement, origin: [5, 0] })
                .key,
        ).not.toBe(base);
    });
});

describe("theme highlight colors", () => {
    afterEach(() => {
        delete callbacks.customBoardColor;
    });

    test("wood and light boards use the light colors", () => {
        for (const name of ["Plain", "Kaya", "Book"]) {
            const theme = new THEMES["board"][name]();
            expect(theme.getGroupHighlightColors()).toEqual(LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS);
        }
    });

    test("dark boards use the dark colors", () => {
        for (const name of ["Night Play", "HNG Night", "Granite"]) {
            const theme = new THEMES["board"][name]();
            expect(theme.getGroupHighlightColors()).toEqual(DARK_BOARD_GROUP_HIGHLIGHT_COLORS);
        }
    });

    test("the custom board picks by its color", () => {
        const theme = new THEMES["board"]["Custom"]();
        expect(theme.getGroupHighlightColors()).toEqual(LIGHT_BOARD_GROUP_HIGHLIGHT_COLORS);
        callbacks.customBoardColor = () => "#202020";
        expect(theme.getGroupHighlightColors()).toEqual(DARK_BOARD_GROUP_HIGHLIGHT_COLORS);
    });
});
