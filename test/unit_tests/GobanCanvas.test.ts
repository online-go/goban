/*
 * Copyright (C)  Online-Go.com
 * Copyright (C)  Benjamin P. Jones
 */

(global as any).CLIENT = true;

import { GobanCanvas, CanvasRendererGobanConfig } from "../../src/Goban/CanvasRenderer";
import type { GobanSelectedThemes } from "../../src/Goban/Goban";
import {
    SCORE_ESTIMATION_TOLERANCE,
    SCORE_ESTIMATION_TRIALS,
} from "../../src/Goban/InteractiveBase";
import { GobanSocket, makeMatrix } from "engine";
import { GobanBase } from "../../src/GobanBase";
import { callbacks } from "../../src/Goban/callbacks";
import WS from "jest-websocket-mock";

let board_div: HTMLDivElement;

const last_port = 48880;
const socket_server = new WS(`ws://localhost:${last_port}`, { jsonProtocol: true });
const mock_socket = new GobanSocket(`ws://localhost:${last_port}`, {
    dont_ping: true,
    quiet: true,
});

// Nothing special about this square size, just easy to do mental math with
const TEST_SQUARE_SIZE = 10;
interface MouseClickOptions {
    x: number;
    y: number;
    shiftKey?: boolean;
    ctrlKey?: boolean;
    altKey?: boolean;
    metaKey?: boolean;
}

function simulateMouseClick(
    canvas: HTMLCanvasElement,
    { x, y, shiftKey, ctrlKey, altKey, metaKey }: MouseClickOptions,
) {
    const eventInitDict = {
        // 1.5 assumes axis labels, which take up exactly one stone width
        clientX: (x + 1.5) * TEST_SQUARE_SIZE,
        clientY: (y + 1.5) * TEST_SQUARE_SIZE,
        shiftKey: shiftKey ?? false,
        ctrlKey: ctrlKey ?? false,
        altKey: altKey ?? false,
        metaKey: metaKey ?? false,
    } as const;

    // Stone placement is handled on 'mouseup' (see CanvasRenderer); 'click' is a
    // no-op. We dispatch all three to mirror a real click.
    canvas.dispatchEvent(new MouseEvent("mousedown", eventInitDict));
    canvas.dispatchEvent(new MouseEvent("mouseup", eventInitDict));
    canvas.dispatchEvent(new MouseEvent("click", eventInitDict));
}

function commonConfig(): CanvasRendererGobanConfig {
    return { square_size: 10, board_div: board_div, interactive: true, server_socket: mock_socket };
}

function basic3x3Config(additionalOptions?: CanvasRendererGobanConfig): CanvasRendererGobanConfig {
    return {
        ...commonConfig(),
        width: 3,
        height: 3,
        ...(additionalOptions ?? {}),
    };
}

function basicScorableBoardConfig(
    additionalOptions?: CanvasRendererGobanConfig,
): CanvasRendererGobanConfig {
    return {
        ...commonConfig(),
        width: 4,
        height: 2,
        // Scoring checks isActivePlayer
        player_id: 123,
        players: {
            black: { id: 123, username: "p1" },
            white: { id: 456, username: "p2" },
        },
        // Creates a tiny wall in the center of the board
        moves: [
            [1, 0],
            [2, 0],
            [1, 1],
            [2, 1],
        ],
        ...(additionalOptions ?? {}),
    };
}

function selectedThemes(
    board: "Custom" | "Kaya",
    grid9Url: string = "",
    stoneScale: number = 1.0,
): GobanSelectedThemes {
    return {
        "white": "Shell",
        "black": "Slate",
        "board": board,
        "removal-graphic": "square",
        "removal-scale": 1.0,
        "stone-scale": stoneScale,
        "stone-shadows": "none",
        "custom-board-grid-backgrounds": {
            "9": grid9Url,
            "13": "",
            "19": "",
        },
    };
}

function selectedThemesWithoutStoneScale(): GobanSelectedThemes {
    const themes: Partial<GobanSelectedThemes> = selectedThemes("Kaya");
    delete themes["stone-scale"];
    return themes as GobanSelectedThemes;
}

function customStoneThemes(): GobanSelectedThemes {
    return {
        ...selectedThemes("Kaya"),
        black: "Custom",
        white: "Custom",
    };
}

describe("theme colors", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);

        callbacks.getSelectedThemes = customStoneThemes;
        callbacks.customBlackStoneColor = () => "#112233";
        callbacks.customBlackTextColor = () => "#aabbcc";
        callbacks.customWhiteStoneColor = () => "#ddeeff";
        callbacks.customWhiteTextColor = () => "#334455";
        callbacks.customBlackStoneUrls = () => [];
        callbacks.customWhiteStoneUrls = () => [];
    });

    afterEach(() => {
        delete callbacks.getSelectedThemes;
        delete callbacks.customBlackStoneColor;
        delete callbacks.customBlackTextColor;
        delete callbacks.customWhiteStoneColor;
        delete callbacks.customWhiteTextColor;
        delete callbacks.customBlackStoneUrls;
        delete callbacks.customWhiteStoneUrls;
        board_div.remove();
    });

    test("keeps perceived stone colors separate from marker colors", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const colors = goban as unknown as {
            theme_black_stone_color: string;
            theme_black_text_color: string;
            theme_white_stone_color: string;
            theme_white_text_color: string;
        };

        expect(colors.theme_black_stone_color).toBe("#112233");
        expect(colors.theme_black_text_color).toBe("#aabbcc");
        expect(colors.theme_white_stone_color).toBe("#ddeeff");
        expect(colors.theme_white_text_color).toBe("#334455");

        goban.destroy();
    });
});

describe("stone scale", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        delete callbacks.getSelectedThemes;
        board_div.remove();
    });

    test("preserves the existing default radius", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Kaya");
        const goban = new GobanCanvas(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(4.5);

        goban.destroy();
    });

    test("defaults missing runtime stone scale to one", () => {
        callbacks.getSelectedThemes = () => selectedThemesWithoutStoneScale();
        const goban = new GobanCanvas(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(4.5);

        goban.destroy();
    });

    test("caps scale above one", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Kaya", "", 1.5);
        const goban = new GobanCanvas(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(4.5);

        goban.destroy();
    });

    test("shrinks radius below one", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Kaya", "", 0.5);
        const goban = new GobanCanvas(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(2.25);

        goban.destroy();
    });
});

describe("onTap", () => {
    beforeEach(async () => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);

        /*
        ++last_port;
        socket_server = new WS(`ws://localhost:${last_port}`, { jsonProtocol: true });
        mock_socket = new GobanSocket(`ws://localhost:${last_port}`, {
            dont_ping: true,
            quiet: true,
        });
        socket_server.server.on("message", (foo) => {
            console.log(foo);
        });
        */
    });

    afterEach(() => {
        board_div.remove();
        /*
        mock_socket?.disconnect();
        socket_server?.close();
        */
    });

    test("clicking without enabling stone placement has no effect", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        simulateMouseClick(canvas, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("clicking the top left intersection places a stone", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();
        simulateMouseClick(canvas, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("clicking the midpoint of two intersections has no effect", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();
        simulateMouseClick(canvas, { x: 0.5, y: 0 });

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("shift clicking in analyze mode jumps to move", () => {
        const goban = new GobanCanvas(
            basic3x3Config({
                moves: [
                    [0, 0],
                    [1, 0],
                    [2, 0],
                ],
                mode: "analyze",
            }),
        );
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        expect(goban.engine.board).toEqual([
            [1, 2, 1],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(goban.engine.cur_move.move_number).toBe(3);

        simulateMouseClick(canvas, { x: 1, y: 0, shiftKey: true });

        // These are the important expectations
        expect(goban.engine.board).toEqual([
            [1, 2, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(goban.engine.cur_move.move_number).toBe(2);
    });

    test("Clicking with the triangle subtool places a triangle", () => {
        const goban = new GobanCanvas(basic3x3Config({ mode: "analyze" }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();
        goban.setAnalyzeTool("label", "triangle");
        simulateMouseClick(canvas, { x: 0, y: 0 });

        expect(goban.getMarks(0, 0)).toEqual({ triangle: true });
        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("Clicking submits a move in one-click-submit mode", async () => {
        const goban = new GobanCanvas(basic3x3Config({ one_click_submit: true }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();
        simulateMouseClick(canvas, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);

        await expect(socket_server).toReceiveMessage(
            expect.arrayContaining(["game/move", expect.objectContaining({ move: "aa" })]),
        );
    });

    test("Calling the submit_move() too quickly results in no submission", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(0);
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        const log_spy = jest.spyOn(console, "info").mockImplementation(() => {});

        await socket_server.connected;

        goban.enableStonePlacement();
        simulateMouseClick(canvas, { x: 0, y: 0 });

        // If we click before 50ms, assume it was a mistake.
        jest.setSystemTime(40);

        expect(goban.submit_move).toBeDefined();
        goban.submit_move?.();

        // TODO: How can we test that we *didn't* send a message ?

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(log_spy).toHaveBeenCalledWith(
            "Submit button pressed only ",
            40,
            "ms after stone was placed, presuming bad click",
        );

        jest.useRealTimers();
    });

    test("Calling submit_move() submits a move", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(0);

        const goban = new GobanCanvas(basic3x3Config({ server_socket: mock_socket }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        await socket_server.connected;

        goban.enableStonePlacement();
        simulateMouseClick(canvas, { x: 0, y: 0 });

        // Need to delay, or else we assume it was a misclick
        jest.setSystemTime(1000);

        expect(goban.submit_move).toBeDefined();
        goban.submit_move?.();

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);

        /*
        await expect(socket_server).toReceiveMessage(
            expect.arrayContaining(["game/move", expect.objectContaining({ move: "aa" })]),
        );
        */
        expect(socket_server).toHaveReceivedMessages([
            expect.arrayContaining(["game/move", expect.objectContaining({ move: "aa" })]),
        ]);

        jest.useRealTimers();
    }, 500);

    test("back and forward mouse buttons are left to the browser", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();

        for (const button of [3, 4]) {
            for (const type of ["mousedown", "mouseup", "click"] as const) {
                const ev = new MouseEvent(type, {
                    clientX: 15,
                    clientY: 15,
                    button,
                    bubbles: true,
                    cancelable: true,
                });
                canvas.dispatchEvent(ev);
                expect(ev.defaultPrevented).toBe(false);
            }
        }

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);

        const left = new MouseEvent("mousedown", {
            clientX: 15,
            clientY: 15,
            button: 0,
            bubbles: true,
            cancelable: true,
        });
        canvas.dispatchEvent(left);
        expect(left.defaultPrevented).toBe(true);
    });

    test("Right clicking in play mode should have no effect.", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        goban.enableStonePlacement();
        canvas.dispatchEvent(
            new MouseEvent("click", {
                clientX: 15,
                clientY: 15,
                button: 2,
            }),
        );

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("Clicking during stone removal sends remove stones message", async () => {
        const goban = new GobanCanvas(basicScorableBoardConfig({ phase: "stone removal" }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        // Just some checks that our setup is correct
        expect(goban.engine.isActivePlayer(123)).toBe(true);
        expect(goban.engine.board).toEqual([
            [0, 1, 2, 0],
            [0, 1, 2, 0],
        ]);

        simulateMouseClick(canvas, { x: 1, y: 0 });

        await expect(socket_server).toReceiveMessage(
            expect.arrayContaining([
                "game/removed_stones/set",
                expect.objectContaining({
                    removed: true,
                    stones: "babb",
                }),
            ]),
        );
    });

    test("Shift-Clicking during stone removal toggles the group", async () => {
        const goban = new GobanCanvas(basicScorableBoardConfig({ phase: "stone removal" }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        // Just some checks that our setup is correct
        expect(goban.engine.isActivePlayer(123)).toBe(true);
        expect(goban.engine.board).toEqual([
            [0, 1, 2, 0],
            [0, 1, 2, 0],
        ]);

        simulateMouseClick(canvas, { x: 1, y: 0, shiftKey: true });

        await expect(socket_server).toReceiveMessage(
            expect.arrayContaining([
                "game/removed_stones/set",
                expect.objectContaining({
                    removed: true,
                    stones: "babb",
                }),
            ]),
        );
    });

    // This is not unique to stone-removal, but since stone removal also has
    // some logic for modifier keys (e.g. shift-click => remove one intersection)
    // this is good to test for.
    test("Ctrl-Clicking during stone removal adds coordinates to chat", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(0);
        new GobanCanvas(basicScorableBoardConfig({ phase: "stone removal" }));

        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        const addCoordinatesToChatInput = jest.fn();
        GobanBase.setCallbacks({ addCoordinatesToChatInput });

        simulateMouseClick(canvas, { x: 0, y: 0, ctrlKey: true });

        // Unmodified clicks in stone removal send a "game/removed_stones/set" message
        jest.setSystemTime(50);
        expect(addCoordinatesToChatInput).toHaveBeenCalledTimes(1);
        // Note: "A2" is the correct pretty coordinate for (0,0) on a 2x4 board
        // because the y coordinate is flipped
        expect(addCoordinatesToChatInput).toHaveBeenCalledWith("A2");
        jest.useRealTimers();
    });

    test("Clicking on stones during stone removal sends a socket message", async () => {
        new GobanCanvas(basicScorableBoardConfig({ phase: "stone removal" }));
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        simulateMouseClick(canvas, { x: 1, y: 0 });

        //   0 1 2 3
        // 0 .(x)o .
        // 1 . x o .

        await expect(socket_server).toReceiveMessage(
            expect.arrayContaining([
                "game/removed_stones/set",
                expect.objectContaining({
                    removed: true,
                    stones: "babb",
                }),
            ]),
        );
    });

    test("Clicking while in scoring mode triggers score_estimate.handleClick()", () => {
        const goban = new GobanCanvas(basicScorableBoardConfig());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        // The scoring API is a real pain to work with, mainly due to dependence
        // on the wasm module.  Therefore, we just mock estimateScore() and
        // check that it was called.
        const mock_score_estimate = {
            handleClick: jest.fn(),
            when_ready: Promise.resolve(),
            board: makeMatrix(4, 2, 0),
            removal: makeMatrix(4, 2, false),
            territory: makeMatrix(4, 2, 0),
            ownership: makeMatrix(4, 2, 0),
        };
        goban.engine.estimateScore = jest.fn().mockReturnValue(mock_score_estimate);

        goban.setScoringMode(true);

        expect(goban.engine.estimateScore).toHaveBeenCalledTimes(1);
        expect(goban.engine.estimateScore).toHaveBeenCalledWith(
            SCORE_ESTIMATION_TRIALS,
            SCORE_ESTIMATION_TOLERANCE,
            false,
            false,
        );
        (goban.engine.estimateScore as jest.Mock).mockClear();

        simulateMouseClick(canvas, { x: 1, y: 0 });

        // estimateScore is NOT called on tap
        expect(goban.engine.estimateScore).toHaveBeenCalledTimes(0);
        expect(mock_score_estimate.handleClick).toHaveBeenCalledTimes(1);
    });

    test("puzzle mode", () => {
        const goban = new GobanCanvas(
            basic3x3Config({
                mode: "puzzle",
                getPuzzlePlacementSetting: () => ({ mode: "setup", color: 1 }),
            }),
        );
        goban.enableStonePlacement();
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

        simulateMouseClick(canvas, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });
    test("a puzzle reply that waits is dropped when the board moves elsewhere first", () => {
        jest.useFakeTimers();
        try {
            const goban = new GobanCanvas(
                basic3x3Config({
                    mode: "puzzle",
                    initial_player: "black",
                    puzzle_opponent_move_mode: "automatic",
                    getPuzzlePlacementSetting: () => ({ mode: "play" }),
                    move_tree: {
                        x: -1,
                        y: -1,
                        branches: [{ x: 0, y: 0, wrong_answer: true, branches: [{ x: 1, y: 0 }] }],
                    },
                }),
            );
            goban.enableStonePlacement();
            const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;

            simulateMouseClick(canvas, { x: 0, y: 0 });
            expect(goban.engine.board[0][0]).toBe(1);

            goban.showFirst();
            jest.advanceTimersByTime(1000);

            expect(goban.engine.cur_move).toBe(goban.engine.move_tree);
            expect(goban.engine.board).toEqual([
                [0, 0, 0],
                [0, 0, 0],
                [0, 0, 0],
            ]);
            goban.destroy();
        } finally {
            jest.useRealTimers();
        }
    });
    test("in a puzzle with automatic replies, showPrevious goes back a whole turn", () => {
        jest.useFakeTimers();
        try {
            const puzzle = (opponent: "automatic" | "manual", mode: "puzzle" | "analyze") =>
                new GobanCanvas(
                    basic3x3Config({
                        mode,
                        initial_player: "black",
                        puzzle_opponent_move_mode: opponent,
                        getPuzzlePlacementSetting: () => ({ mode: "play" }),
                        move_tree: {
                            x: -1,
                            y: -1,
                            branches: [
                                {
                                    x: 0,
                                    y: 0,
                                    branches: [
                                        { x: 1, y: 0, branches: [{ x: 2, y: 0, branches: [] }] },
                                    ],
                                },
                            ],
                        },
                    }),
                );
            const goban = puzzle("automatic", "puzzle");
            goban.enableStonePlacement();
            const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;
            const root = goban.engine.move_tree;

            simulateMouseClick(canvas, { x: 0, y: 0 });
            jest.advanceTimersByTime(1000);
            expect(goban.engine.board[0][1]).toBe(2);

            goban.showPrevious();
            expect(goban.engine.cur_move).toBe(root);
            expect(goban.engine.player).toBe(1);

            /* With the reply still waiting, only the solver's move is taken back. */
            simulateMouseClick(canvas, { x: 0, y: 0 });
            expect(goban.waiting_for_puzzle_reply).toBe(true);
            goban.showPrevious();
            jest.advanceTimersByTime(1000);
            expect(goban.engine.cur_move).toBe(root);
            goban.destroy();

            /* Where the solver plays both sides, or outside puzzle mode, it is one move. */
            for (const [opponent, mode] of [
                ["manual", "puzzle"],
                ["automatic", "analyze"],
            ] as const) {
                board_div.innerHTML = "";
                const other = puzzle(opponent, mode);
                other.engine.jumpTo(other.engine.move_tree.branches[0].branches[0]);
                other.showPrevious();
                expect(other.engine.cur_move).toBe(other.engine.move_tree.branches[0]);
                other.destroy();
            }
        } finally {
            jest.useRealTimers();
        }
    });
    test("waiting_for_puzzle_reply is true only while the puzzle reply waits", () => {
        jest.useFakeTimers();
        try {
            const goban = new GobanCanvas(
                basic3x3Config({
                    mode: "puzzle",
                    initial_player: "black",
                    puzzle_opponent_move_mode: "automatic",
                    getPuzzlePlacementSetting: () => ({ mode: "play" }),
                    move_tree: {
                        x: -1,
                        y: -1,
                        branches: [{ x: 0, y: 0, branches: [{ x: 1, y: 0 }] }],
                    },
                }),
            );
            goban.enableStonePlacement();
            const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;
            expect(goban.waiting_for_puzzle_reply).toBe(false);

            simulateMouseClick(canvas, { x: 0, y: 0 });
            expect(goban.waiting_for_puzzle_reply).toBe(true);

            jest.advanceTimersByTime(1000);
            expect(goban.engine.board[0][1]).toBe(2);
            expect(goban.waiting_for_puzzle_reply).toBe(false);
            goban.destroy();
        } finally {
            jest.useRealTimers();
        }
    });
});

describe("last-move crosshair callback", () => {
    afterEach(() => {
        delete (callbacks as any).getLastMoveCrosshair;
    });

    test("getLastMoveCrosshair falls back to disabled when no callback is set", () => {
        const goban = new GobanCanvas(basic3x3Config());
        expect((goban as any).getLastMoveCrosshair()).toEqual({
            enabled: false,
            color: "#1e6bff",
            thickness: 0.1,
        });
        goban.destroy();
    });

    test("getLastMoveCrosshair returns the callback value", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#00ff00",
            thickness: 0.2,
        });
        const goban = new GobanCanvas(basic3x3Config());
        expect((goban as any).getLastMoveCrosshair()).toEqual({
            enabled: true,
            color: "#00ff00",
            thickness: 0.2,
        });
        goban.destroy();
    });
});

describe("last-move crosshair (canvas layer)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        delete (callbacks as any).getLastMoveCrosshair;
        board_div.remove();
    });

    test("attaches a dedicated crosshair canvas under the stones when enabled", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new GobanCanvas(basicScorableBoardConfig());
        goban.redraw(true);
        const layer = (goban as any).crosshair_layer as HTMLCanvasElement | undefined;
        expect(layer).toBeDefined();
        // It must sit before the stone canvas so it renders under the stones.
        expect(layer?.className).toBe("CrosshairLayer");
        const board = (goban as any).board as HTMLCanvasElement;
        const children = Array.from(board.parentNode!.childNodes);
        expect(children.indexOf(layer as any)).toBeLessThan(children.indexOf(board));
        goban.destroy();
    });

    test("does not attach the crosshair canvas when disabled", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: false,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new GobanCanvas(basicScorableBoardConfig());
        goban.redraw(true);
        expect((goban as any).crosshair_layer).toBeUndefined();
        goban.destroy();
    });

    test("does not attach the crosshair canvas when dont_draw_last_move is set", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new GobanCanvas(basicScorableBoardConfig({ dont_draw_last_move: true }));
        goban.redraw(true);
        expect((goban as any).crosshair_layer).toBeUndefined();
        goban.destroy();
    });

    test("does not attach the crosshair canvas when dont_draw_last_move_crosshair is set", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new GobanCanvas(
            basicScorableBoardConfig({ dont_draw_last_move_crosshair: true }),
        );
        goban.redraw(true);
        expect((goban as any).crosshair_layer).toBeUndefined();
        goban.destroy();
    });
});

describe("custom board grid background (canvas layers)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        delete callbacks.getSelectedThemes;
        board_div.remove();
    });

    test("does not attach optional grid background layers for default themes", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Kaya");
        const goban = new GobanCanvas(basic3x3Config());

        expect(board_div.querySelector("#grid-canvas")).toBeNull();
        expect(board_div.querySelector(".GridBackgroundLayer")).toBeNull();
        expect(board_div.querySelector("#board-canvas")).not.toBeNull();

        goban.destroy();
    });

    test("does not attach optional grid background layers for custom themes without a grid URL", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Custom");
        const goban = new GobanCanvas(basic3x3Config({ width: 9, height: 9 }));

        expect(board_div.querySelector("#grid-canvas")).toBeNull();
        expect(board_div.querySelector(".GridBackgroundLayer")).toBeNull();
        expect(board_div.querySelector("#board-canvas")).not.toBeNull();

        goban.destroy();
    });

    test("attaches optional grid background layers for a configured custom grid background", () => {
        callbacks.getSelectedThemes = () =>
            selectedThemes("Custom", "https://cdn.example.test/grid-9.png");
        const goban = new GobanCanvas(basic3x3Config({ width: 9, height: 9 }));

        const grid_layer = board_div.querySelector<HTMLCanvasElement>("#grid-canvas");
        const grid_background_layer =
            board_div.querySelector<HTMLDivElement>(".GridBackgroundLayer");
        const board = board_div.querySelector<HTMLCanvasElement>("#board-canvas");

        if (!grid_layer || !grid_background_layer || !board) {
            throw new Error("Expected grid background layers and board canvas to exist");
        }

        const children = Array.from(board.parentNode?.childNodes ?? []);
        expect(grid_layer.className).toBe("GridLayer");
        expect(grid_background_layer.className).toBe("GridBackgroundLayer");
        expect(children.indexOf(grid_layer)).toBeLessThan(children.indexOf(grid_background_layer));
        expect(children.indexOf(grid_background_layer)).toBeLessThan(children.indexOf(board));
        expect(grid_background_layer.style.backgroundImage).toContain("grid-9.png");

        goban.destroy();
    });

    test("detaches optional grid background layers when switching away from custom grid backgrounds", () => {
        let themes = selectedThemes("Custom", "https://cdn.example.test/grid-9.png");
        callbacks.getSelectedThemes = () => themes;
        const goban = new GobanCanvas(basic3x3Config({ width: 9, height: 9 }));

        expect(board_div.querySelector("#grid-canvas")).not.toBeNull();
        expect(board_div.querySelector(".GridBackgroundLayer")).not.toBeNull();

        themes = selectedThemes("Kaya");
        goban.setTheme(themes, false);

        expect(board_div.querySelector("#grid-canvas")).toBeNull();
        expect(board_div.querySelector(".GridBackgroundLayer")).toBeNull();
        expect(board_div.querySelector("#board-canvas")).not.toBeNull();

        goban.destroy();
    });

    test("does not keep grid context when optional grid layer insertion fails", () => {
        callbacks.getSelectedThemes = () => selectedThemes("Kaya");
        const goban = new GobanCanvas(basic3x3Config({ width: 9, height: 9 }));
        const internals = goban as unknown as {
            grid_ctx?: CanvasRenderingContext2D;
            grid_layer?: HTMLCanvasElement;
            grid_background_layer?: HTMLDivElement;
        };

        const insert_before = jest.spyOn(board_div, "insertBefore").mockImplementation(() => {
            throw new Error("insert failed");
        });
        const append_child = jest.spyOn(board_div, "appendChild").mockImplementation(() => {
            throw new Error("append failed");
        });
        const console_warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        const console_error = jest.spyOn(console, "error").mockImplementation(() => undefined);

        goban.setTheme(selectedThemes("Custom", "https://cdn.example.test/grid-9.png"), false);

        expect(internals.grid_ctx).toBeUndefined();
        expect(internals.grid_layer).toBeUndefined();
        expect(internals.grid_background_layer).toBeUndefined();
        expect(board_div.querySelector("#grid-canvas")).toBeNull();
        expect(board_div.querySelector(".GridBackgroundLayer")).toBeNull();

        insert_before.mockRestore();
        append_child.mockRestore();
        console_warn.mockRestore();
        console_error.mockRestore();
        goban.destroy();
    });
});

describe("last move on an empty point", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function drawingHash(goban: GobanCanvas, i: number, j: number): string {
        return (goban as unknown as { drawingHash(i: number, j: number): string }).drawingHash(
            i,
            j,
        );
    }

    test("a sent suicide changes the cell's drawing hash", () => {
        const goban = new GobanCanvas(basic3x3Config({ rules: "nz" }));
        goban.engine.place(1, 0);
        goban.engine.place(2, 2);
        goban.engine.place(0, 1);
        goban.engine.place(0, 0);
        expect(goban.engine.board[0][0]).toBe(0);

        const at_suicide = drawingHash(goban, 0, 0);
        goban.engine.showPrevious();
        expect(drawingHash(goban, 0, 0)).not.toBe(at_suicide);

        goban.destroy();
    });

    test("erasing a stone in edit mode does not mark the empty point", () => {
        const goban = new GobanCanvas(basic3x3Config());
        goban.engine.place(1, 1);
        goban.engine.editPlace(1, 1, 0);

        expect(drawingHash(goban, 1, 1)).not.toContain("last_move");

        goban.destroy();
    });
});

describe("touch on the board blurs the chat field", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function touch(target: HTMLElement, eventName: "touchstart" | "touchend") {
        const event = new Event(eventName, { bubbles: true });
        Object.defineProperty(event, "touches", {
            value: [{ clientX: 15, clientY: 15 }],
        });
        Object.defineProperty(event, "changedTouches", {
            value: [{ clientX: 15, clientY: 15 }],
        });
        target.dispatchEvent(event);
    }

    test("touchstart on the board blurs a focused textarea and input", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;
        const textarea = document.createElement("textarea");
        const input = document.createElement("input");

        document.body.appendChild(textarea);
        document.body.appendChild(input);

        textarea.focus();
        expect(document.activeElement).toBe(textarea);
        touch(canvas, "touchstart");
        expect(document.activeElement).not.toBe(textarea);

        input.focus();
        expect(document.activeElement).toBe(input);
        touch(canvas, "touchstart");
        expect(document.activeElement).not.toBe(input);

        textarea.remove();
        input.remove();
        goban.destroy();
    });

    test.each([
        [
            "a review's controller blurs a focused input, so an edit commits",
            "input",
            1,
            true,
            false,
        ],
        ["a review's controller leaves a comment being typed alone", "textarea", 1, true, true],
        ["a review's viewer leaves a focused input alone", "input", 1, false, true],
        ["a game leaves a focused input alone", "input", undefined, false, true],
    ])("mousedown on the board as %s", (_, tag, review_id, controller, kept) => {
        const goban = new GobanCanvas(basic3x3Config({ review_id }));
        (goban as any).isPlayerController = () => controller;
        const canvas = document.getElementById("board-canvas") as HTMLCanvasElement;
        const input = document.createElement(tag);
        document.body.appendChild(input);

        input.focus();
        canvas.dispatchEvent(new MouseEvent("mousedown", { clientX: 15, clientY: 15 }));
        expect(document.activeElement === input).toBe(kept);

        input.remove();
        goban.destroy();
    });

    test("touchstart outside the board leaves the textarea focused", () => {
        const goban = new GobanCanvas(basic3x3Config());
        const textarea = document.createElement("textarea");
        document.body.appendChild(textarea);

        textarea.focus();
        expect(document.activeElement).toBe(textarea);
        touch(document.body, "touchstart");
        expect(document.activeElement).toBe(textarea);

        textarea.remove();
        goban.destroy();
    });
});

describe("group highlights (canvas layer)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function highlightConfig(
        additionalOptions?: CanvasRendererGobanConfig,
    ): CanvasRendererGobanConfig {
        return {
            ...commonConfig(),
            width: 5,
            height: 5,
            initial_state: { black: "aabaab", white: "dd" },
            ...(additionalOptions ?? {}),
        };
    }

    function highlightLayer(
        goban: GobanCanvas,
        style: "outline" | "fill" = "outline",
    ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | undefined {
        return (goban as any).group_highlight_layers[style];
    }

    test("attaches a highlight canvas just above the stones and strokes each highlight", () => {
        const goban = new GobanCanvas(
            highlightConfig({
                group_highlights: [{ stones: "aabaab" }, { stones: "dd", kind: "rival" }],
            }),
        );
        goban.redraw(true);
        const layer = highlightLayer(goban)?.canvas;
        expect(layer).toBeDefined();
        expect(layer?.className).toBe("GroupHighlightLayer");
        const board = (goban as any).board as HTMLCanvasElement;
        expect(board.nextSibling).toBe(layer);

        const ctx = highlightLayer(goban)!.ctx;
        const stroke = jest.spyOn(ctx, "stroke");
        goban.redraw(true);
        expect(stroke).toHaveBeenCalledTimes(2);

        /* Nothing changed, so a plain redraw leaves the canvas alone. */
        stroke.mockClear();
        goban.redraw();
        expect(stroke).not.toHaveBeenCalled();
        goban.destroy();
    });

    test("a fill goes on its own canvas, under the stone canvas", () => {
        const goban = new GobanCanvas(
            highlightConfig({ group_highlights: [{ stones: "aabaab", style: "fill" }] }),
        );
        goban.redraw(true);
        expect(highlightLayer(goban)).toBeUndefined();
        const layer = highlightLayer(goban, "fill")!;
        expect(layer.canvas.className).toBe("GroupHighlightFillLayer");
        const board = (goban as any).board as HTMLCanvasElement;
        const order = Array.from(board_div.children);
        expect(order.indexOf(layer.canvas)).toBeLessThan(order.indexOf(board));
        const shadow = (goban as any).shadow_layer as HTMLCanvasElement | undefined;
        if (shadow) {
            expect(order.indexOf(layer.canvas)).toBeLessThan(order.indexOf(shadow));
        }

        const fill = jest.spyOn(layer.ctx, "fill");
        const stroke = jest.spyOn(layer.ctx, "stroke");
        goban.redraw(true);
        expect(fill).toHaveBeenCalledTimes(1);
        expect(fill).toHaveBeenCalledWith("evenodd");
        expect(stroke).not.toHaveBeenCalled();

        goban.setGroupHighlights([{ stones: "aabaab" }]);
        expect(highlightLayer(goban, "fill")).toBeUndefined();
        expect(board_div.querySelector(".GroupHighlightFillLayer")).toBeNull();
        expect(highlightLayer(goban)).toBeDefined();
        goban.destroy();
    });

    test("setSquareSize resizes the highlight canvas and draws it again", () => {
        const goban = new GobanCanvas(highlightConfig({ group_highlights: [{ stones: "dd" }] }));
        goban.redraw(true);
        const layer = highlightLayer(goban)!.canvas;
        const board = (goban as any).board as HTMLCanvasElement;
        expect(layer.style.width).toBe(board.style.width);
        const before = layer.style.width;

        const stroke = jest.spyOn(highlightLayer(goban)!.ctx, "stroke");
        goban.setSquareSize(20);
        expect(highlightLayer(goban)?.canvas).toBe(layer);
        expect(layer.style.width).not.toBe(before);
        expect(layer.style.width).toBe(board.style.width);
        expect(stroke).toHaveBeenCalledTimes(1);
        goban.destroy();
    });

    test("load() of the same board draws the new highlights, and clears them when omitted", () => {
        const empty = (extra?: CanvasRendererGobanConfig) =>
            highlightConfig({ initial_state: { black: "", white: "" }, ...extra });
        const goban = new GobanCanvas(empty({ group_highlights: [{ stones: "aa" }] }));
        goban.redraw(true);
        const ctx = highlightLayer(goban)!.ctx;
        const stroke = jest.spyOn(ctx, "stroke");

        goban.load(empty({ group_highlights: [{ stones: "dd" }] }));
        expect(stroke).toHaveBeenCalledTimes(1);

        goban.load(empty());
        expect(highlightLayer(goban)).toBeUndefined();
        expect(board_div.querySelector(".GroupHighlightLayer")).toBeNull();
        goban.destroy();
    });

    test("with shadows and a baked grid, a fill sits above the grid and its background and below the shadows and stones", () => {
        const themes: GobanSelectedThemes = {
            ...selectedThemes("Custom", "https://cdn.example.test/grid-9.png"),
            "stone-shadows": "default",
        };
        callbacks.getSelectedThemes = () => themes;
        try {
            const goban = new GobanCanvas(
                highlightConfig({
                    width: 9,
                    height: 9,
                    square_size: 40,
                    group_highlights: [{ stones: "aabaab", style: "fill" }],
                }),
            );
            const internals = goban as any;
            const expectOrder = () => {
                const order = Array.from(board_div.children);
                const at = (node: Element | undefined) => {
                    expect(node).toBeDefined();
                    return order.indexOf(node!);
                };
                const fill = highlightLayer(goban, "fill")?.canvas;
                expect(at(internals.grid_layer)).toBeLessThan(at(internals.grid_background_layer));
                expect(at(internals.grid_background_layer)).toBeLessThan(at(fill));
                expect(at(fill)).toBeLessThan(at(internals.shadow_layer));
                expect(at(internals.shadow_layer)).toBeLessThan(at(internals.board));
            };
            goban.redraw(true);
            expectOrder();

            goban.setTheme(selectedThemes("Kaya"), false);
            goban.setTheme(themes, false);
            goban.redraw(true);
            expectOrder();

            goban.setGroupHighlights([]);
            goban.setGroupHighlights([{ stones: "aabaab", style: "fill" }]);
            expectOrder();
            goban.destroy();
        } finally {
            delete callbacks.getSelectedThemes;
        }
    });

    test("setGroupHighlights redraws, and an empty list removes the canvas", () => {
        const goban = new GobanCanvas(highlightConfig());
        goban.redraw(true);
        expect(highlightLayer(goban)).toBeUndefined();

        goban.setGroupHighlights([{ stones: "dd" }]);
        const ctx = highlightLayer(goban)!.ctx;
        expect(ctx).toBeDefined();
        const stroke = jest.spyOn(ctx, "stroke");
        goban.setGroupHighlights([{ stones: "aa", expand: "chain" }]);
        expect(stroke).toHaveBeenCalledTimes(1);

        goban.setGroupHighlights([]);
        expect(highlightLayer(goban)).toBeUndefined();
        expect(board_div.querySelector(".GroupHighlightLayer")).toBeNull();
        goban.destroy();
    });
});
