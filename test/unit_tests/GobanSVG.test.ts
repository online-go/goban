/*
 * Copyright (C)  Online-Go.com
 * Copyright (C)  Benjamin P. Jones
 */

(global as any).CLIENT = true;

import { SVGRenderer, SVGRendererGobanConfig } from "../../src/Goban/SVGRenderer";
import type { GobanSelectedThemes } from "../../src/Goban/Goban";
import {
    SCORE_ESTIMATION_TOLERANCE,
    SCORE_ESTIMATION_TRIALS,
} from "../../src/Goban/InteractiveBase";
import { GobanSocket, makeMatrix } from "engine";
import type { MoveTree } from "engine";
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
    div: HTMLElement,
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

    // pointerUp is now handled in mouseup, so we need to dispatch both mousedown and mouseup
    // to properly simulate a click. The click event is also dispatched for compatibility.
    div.dispatchEvent(new MouseEvent("mousedown", eventInitDict));
    div.dispatchEvent(new MouseEvent("mouseup", eventInitDict));
    div.dispatchEvent(new MouseEvent("click", eventInitDict));
}

function commonConfig(): SVGRendererGobanConfig {
    return { square_size: 10, board_div: board_div, interactive: true, server_socket: mock_socket };
}

function basic3x3Config(additionalOptions?: SVGRendererGobanConfig): SVGRendererGobanConfig {
    return {
        ...commonConfig(),
        width: 3,
        height: 3,
        ...(additionalOptions ?? {}),
    };
}

function basicScorableBoardConfig(
    additionalOptions?: SVGRendererGobanConfig,
): SVGRendererGobanConfig {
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

function selectedThemes(stoneScale: number = 1.0): GobanSelectedThemes {
    return {
        "white": "Shell",
        "black": "Slate",
        "board": "Kaya",
        "removal-graphic": "square",
        "removal-scale": 1.0,
        "stone-scale": stoneScale,
        "stone-shadows": "none",
    };
}

function selectedThemesWithoutStoneScale(): GobanSelectedThemes {
    const themes: Partial<GobanSelectedThemes> = selectedThemes();
    delete themes["stone-scale"];
    return themes as GobanSelectedThemes;
}

function customStoneThemes(): GobanSelectedThemes {
    return {
        ...selectedThemes(),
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

    test("uses marker colors for stone symbols and stone colors for ownership", () => {
        const goban = new SVGRenderer(basic3x3Config());
        goban.cell(0, 0).lastMove("o", goban.theme_black_text_color, 1);
        goban.cell(1, 0).scoreEstimate("white", 1);
        const svg = (goban as unknown as { svg: SVGSVGElement }).svg;

        const last_move = svg.querySelector<SVGElement>(".last-move");
        const white_ownership = svg.querySelector<SVGRectElement>('rect[fill="#ddeeff"]');

        expect(last_move?.getAttribute("stroke")).toBe("#aabbcc");
        expect(white_ownership).not.toBeNull();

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
        delete callbacks.getFuzzyPlacementEnabled;
        board_div.remove();
    });

    test("uses half the square size by default", () => {
        callbacks.getSelectedThemes = () => selectedThemes();
        const goban = new SVGRenderer(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(5);

        goban.destroy();
    });

    test("defaults missing runtime stone scale to one", () => {
        callbacks.getSelectedThemes = () => selectedThemesWithoutStoneScale();
        const goban = new SVGRenderer(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(5);

        goban.destroy();
    });

    test("keeps the fuzzy placement size reduction", () => {
        callbacks.getSelectedThemes = () => selectedThemes();
        callbacks.getFuzzyPlacementEnabled = () => true;
        const goban = new SVGRenderer(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(4.9);

        goban.destroy();
    });

    test("allows scale above one", () => {
        callbacks.getSelectedThemes = () => selectedThemes(1.5);
        const goban = new SVGRenderer(basic3x3Config());
        const radius = (
            goban as unknown as { computeThemeStoneRadius(): number }
        ).computeThemeStoneRadius();

        expect(radius).toBeCloseTo(7.5);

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
        const goban = new SVGRenderer(basic3x3Config());
        const event_layer = goban.parent;

        simulateMouseClick(event_layer, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("clicking the top left intersection places a stone", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        simulateMouseClick(event_layer, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("clicking the midpoint of two intersections has no effect", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        simulateMouseClick(event_layer, { x: 0.5, y: 0 });

        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("shift clicking in analyze mode jumps to move", () => {
        const goban = new SVGRenderer(
            basic3x3Config({
                moves: [
                    [0, 0],
                    [1, 0],
                    [2, 0],
                ],
                mode: "analyze",
            }),
        );
        const event_layer = goban.parent;

        expect(goban.engine.board).toEqual([
            [1, 2, 1],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(goban.engine.cur_move.move_number).toBe(3);

        // Shift-click on stone at (1, 0) to jump to that move
        simulateMouseClick(event_layer, { x: 1, y: 0, shiftKey: true });

        // These are the important expectations
        expect(goban.engine.board).toEqual([
            [1, 2, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(goban.engine.cur_move.move_number).toBe(2);
    });

    test("Clicking with the triangle subtool places a triangle", () => {
        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        goban.setAnalyzeTool("label", "triangle");
        simulateMouseClick(event_layer, { x: 0, y: 0 });

        expect(goban.getMarks(0, 0)).toEqual({ triangle: true });
        expect(goban.engine.board).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });

    test("placing variation stones in analyze mode does not add marks to the nodes", () => {
        const goban = new SVGRenderer(basic3x3Config({ moves: [[1, 1]], mode: "analyze" }));
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        goban.setAnalyzeTool("stone", "alternate");
        simulateMouseClick(event_layer, { x: 0, y: 0 });
        simulateMouseClick(event_layer, { x: 2, y: 0 });
        simulateMouseClick(event_layer, { x: 0, y: 2 });

        expect(goban.engine.board).toEqual([
            [2, 0, 1],
            [0, 1, 0],
            [2, 0, 0],
        ]);
        let node: MoveTree | null = goban.engine.cur_move;
        expect(node.move_number).toBe(4);
        while (node && node.move_number > 1) {
            expect(node.trunk).toBe(false);
            expect(node.hasMarks()).toBe(false);
            node = node.parent;
        }
    });

    test("Clicking submits a move in one-click-submit mode", async () => {
        const goban = new SVGRenderer(basic3x3Config({ one_click_submit: true }));
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        simulateMouseClick(event_layer, { x: 0, y: 0 });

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
        const goban = new SVGRenderer(basic3x3Config());
        const event_layer = goban.parent;

        const log_spy = jest.spyOn(console, "info").mockImplementation(() => {});

        await socket_server.connected;

        goban.enableStonePlacement();
        simulateMouseClick(event_layer, { x: 0, y: 0 });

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

        const goban = new SVGRenderer(basic3x3Config({ server_socket: mock_socket }));
        const event_layer = goban.parent;

        await socket_server.connected;

        goban.enableStonePlacement();
        simulateMouseClick(event_layer, { x: 0, y: 0 });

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

    test("Right clicking in play mode should have no effect.", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const event_layer = goban.parent;

        goban.enableStonePlacement();
        event_layer.dispatchEvent(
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
        const goban = new SVGRenderer(basicScorableBoardConfig({ phase: "stone removal" }));
        const event_layer = goban.parent;

        // Just some checks that our setup is correct
        expect(goban.engine.isActivePlayer(123)).toBe(true);
        expect(goban.engine.board).toEqual([
            [0, 1, 2, 0],
            [0, 1, 2, 0],
        ]);

        simulateMouseClick(event_layer, { x: 1, y: 0 });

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

    test("Shift-Clicking during stone removal toggles the group ", async () => {
        const goban = new SVGRenderer(basicScorableBoardConfig({ phase: "stone removal" }));
        const event_layer = goban.parent;

        // Just some checks that our setup is correct
        expect(goban.engine.isActivePlayer(123)).toBe(true);
        expect(goban.engine.board).toEqual([
            [0, 1, 2, 0],
            [0, 1, 2, 0],
        ]);

        simulateMouseClick(event_layer, { x: 1, y: 0, shiftKey: true });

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
        const goban = new SVGRenderer(basicScorableBoardConfig({ phase: "stone removal" }));
        const event_layer = goban.parent;

        const addCoordinatesToChatInput = jest.fn();
        GobanBase.setCallbacks({ addCoordinatesToChatInput });

        simulateMouseClick(event_layer, { x: 0, y: 0, ctrlKey: true });

        // Unmodified clicks in stone removal send a "game/removed_stones/set" message
        jest.setSystemTime(50);
        expect(addCoordinatesToChatInput).toHaveBeenCalledTimes(1);
        // Note: "A2" is the correct pretty coordinate for (0,0) on a 2x4 board
        // because the y coordinate is flipped
        expect(addCoordinatesToChatInput).toHaveBeenCalledWith("A2");
        jest.useRealTimers();
    });

    test("Clicking on stones during stone removal sends a socket message", async () => {
        const goban = new SVGRenderer(basicScorableBoardConfig({ phase: "stone removal" }));
        const event_layer = goban.parent;

        simulateMouseClick(event_layer, { x: 1, y: 0 });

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
        const goban = new SVGRenderer(basicScorableBoardConfig());
        const event_layer = goban.parent;

        // The scoring API is a real pain to work with, mainly due to dependence
        // on the wasm module.  Therefore, we just mock estimateScore() and
        // check that it was called.
        const mock_score_estimate = {
            handleClick: jest.fn(),
            when_ready: Promise.resolve(),
            board: makeMatrix(4, 2, 0),
            removal: makeMatrix(4, 2, 0),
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

        simulateMouseClick(event_layer, { x: 1, y: 0 });

        // estimateScore is NOT called on tap
        expect(goban.engine.estimateScore).toHaveBeenCalledTimes(0);
        expect(mock_score_estimate.handleClick).toHaveBeenCalledTimes(1);
    });

    test("puzzle mode", () => {
        const goban = new SVGRenderer(
            basic3x3Config({
                mode: "puzzle",
                getPuzzlePlacementSetting: () => ({ mode: "setup", color: 1 }),
            }),
        );
        goban.enableStonePlacement();
        const event_layer = goban.parent;

        simulateMouseClick(event_layer, { x: 0, y: 0 });

        expect(goban.engine.board).toEqual([
            [1, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
    });
});

describe("last-move crosshair (SVG)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        delete (callbacks as any).getLastMoveCrosshair;
        board_div.remove();
    });

    test("draws two crosshair lines when enabled", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new SVGRenderer(basicScorableBoardConfig());
        goban.redraw(true);
        const layer = (goban as any).crosshair_layer as SVGGraphicsElement;
        expect(layer.querySelectorAll("line").length).toBe(2);
        goban.destroy();
    });

    test("draws no crosshair lines when disabled", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: false,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new SVGRenderer(basicScorableBoardConfig());
        goban.redraw(true);
        const layer = (goban as any).crosshair_layer as SVGGraphicsElement | undefined;
        expect(layer?.querySelectorAll("line").length ?? 0).toBe(0);
        goban.destroy();
    });

    test("draws no crosshair lines when dont_draw_last_move is set", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new SVGRenderer(basicScorableBoardConfig({ dont_draw_last_move: true }));
        goban.redraw(true);
        const layer = (goban as any).crosshair_layer as SVGGraphicsElement | undefined;
        expect(layer?.querySelectorAll("line").length ?? 0).toBe(0);
        goban.destroy();
    });

    test("draws no crosshair lines when dont_draw_last_move_crosshair is set", () => {
        (callbacks as any).getLastMoveCrosshair = () => ({
            enabled: true,
            color: "#1e6bff",
            thickness: 0.1,
        });
        const goban = new SVGRenderer(
            basicScorableBoardConfig({ dont_draw_last_move_crosshair: true }),
        );
        goban.redraw(true);
        const layer = (goban as any).crosshair_layer as SVGGraphicsElement | undefined;
        expect(layer?.querySelectorAll("line").length ?? 0).toBe(0);
        goban.destroy();
    });
});

describe("AI review marks and placement rooting", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function rendererSvg(goban: SVGRenderer): SVGSVGElement {
        return (goban as unknown as { svg: SVGSVGElement }).svg;
    }

    test("setAIQualityMark renders a colored badge with the quality symbol", () => {
        const goban = new SVGRenderer(basic3x3Config({ moves: [[0, 0]], mode: "analyze" }));

        goban.setAIQualityMark(0, 0, "blunder");

        const badge = rendererSvg(goban).querySelector(".ai-quality-badge");
        expect(badge).not.toBeNull();
        expect(badge?.getAttribute("class")).toContain("ai-quality-blunder");
        const shape = badge?.querySelector("polygon");
        expect(shape?.getAttribute("fill")).toBe("var(--move-quality-blunder, #D64545)");
        expect(shape?.getAttribute("stroke")).toBe("rgba(0, 0, 0, 0.75)");
        expect(shape?.getAttribute("points")?.split(" ")).toHaveLength(3);
        expect(badge?.querySelector("text")).toBeNull();
        goban.destroy();
    });

    test("ai_quality badge replaces the sub_triangle triangle", () => {
        const goban = new SVGRenderer(basic3x3Config({ moves: [[0, 0]], mode: "analyze" }));
        const svg = rendererSvg(goban);

        goban.setMark(0, 0, "sub_triangle", false);
        expect(svg.querySelector(".triangle")).not.toBeNull();

        goban.setAIQualityMark(0, 0, "great");
        expect(svg.querySelector(".triangle")).toBeNull();
        expect(svg.querySelector(".ai-quality-badge")?.getAttribute("class")).toContain(
            "ai-quality-great",
        );
        goban.destroy();
    });

    test("clearing marks removes the badge", () => {
        const goban = new SVGRenderer(basic3x3Config({ moves: [[0, 0]], mode: "analyze" }));
        const svg = rendererSvg(goban);

        goban.setAIQualityMark(0, 0, "mistake");
        expect(svg.querySelector(".ai-quality-badge")).not.toBeNull();

        goban.engine.cur_move.clearMarks();
        goban.redraw(true);
        expect(svg.querySelector(".ai-quality-badge")).toBeNull();
        goban.destroy();
    });

    test("hovering a mark stone draws it fully opaque", () => {
        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        goban.enableStonePlacement();
        goban.setMark(1, 1, "black", false);

        const svg = rendererSvg(goban);
        const stoneOpacities = () =>
            Array.from(svg.querySelectorAll("[opacity]")).map((e) => e.getAttribute("opacity"));

        expect(stoneOpacities()).toContain("0.6");
        expect(stoneOpacities()).not.toContain("1");

        goban.parent.dispatchEvent(
            new MouseEvent("mousemove", {
                clientX: (1 + 1.5) * TEST_SQUARE_SIZE,
                clientY: (1 + 1.5) * TEST_SQUARE_SIZE,
            }),
        );

        expect(stoneOpacities()).toContain("1");
        goban.destroy();
    });

    test("hovering an AI ghost mark shows the color to play, not the ghost color", () => {
        const goban = new SVGRenderer(basic3x3Config({ moves: [[0, 0]], mode: "analyze" }));
        goban.enableStonePlacement();
        expect(goban.engine.player).toBe(2);
        goban.setMark(1, 1, "black", false);
        const svg = rendererSvg(goban);
        const blackIds = (goban as unknown as { theme_black_stones: string[] }).theme_black_stones;
        const whiteIds = (goban as unknown as { theme_white_stones: string[] }).theme_white_stones;
        const href = (el: Element | null) => (el?.getAttribute("href") ?? "").replace(/^#/, "");

        const ghost = svg.querySelector('[opacity="0.6"]');
        expect(blackIds).toContain(href(ghost));
        expect(whiteIds).not.toContain(href(ghost));

        goban.parent.dispatchEvent(
            new MouseEvent("mousemove", {
                clientX: (1 + 1.5) * TEST_SQUARE_SIZE,
                clientY: (1 + 1.5) * TEST_SQUARE_SIZE,
            }),
        );

        const opaque = svg.querySelector('[opacity="1"]');
        expect(whiteIds).toContain(href(opaque));
        expect(blackIds).not.toContain(href(opaque));

        simulateMouseClick(goban.parent, { x: 1, y: 1 });
        expect(goban.engine.board[1][1]).toBe(2);
        goban.destroy();
    });

    test("hover keeps the mark stone below its subscript and quality badge", () => {
        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        goban.enableStonePlacement();
        goban.setMark(1, 1, "black", false);
        goban.setSubscriptMark(1, 1, "1.5", true);
        goban.setAIQualityMark(1, 1, "blunder");
        const svg = rendererSvg(goban);

        goban.parent.dispatchEvent(
            new MouseEvent("mousemove", {
                clientX: (1 + 1.5) * TEST_SQUARE_SIZE,
                clientY: (1 + 1.5) * TEST_SQUARE_SIZE,
            }),
        );

        const stone = svg.querySelector('[opacity="1"]')!;
        const subscript = svg.querySelector(".subscript")!;
        const badge = svg.querySelector(".ai-quality-badge")!;
        expect(stone).not.toBeNull();
        expect(
            stone.compareDocumentPosition(subscript) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
            stone.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        goban.destroy();
    });

    test("shift clicking a stone jumps to that move even while the next trunk move is marked", () => {
        const goban = new SVGRenderer(
            basic3x3Config({
                moves: [
                    [0, 0],
                    [1, 0],
                    [2, 0],
                ],
                mode: "analyze",
            }),
        );
        const event_layer = goban.parent;
        goban.showPrevious();
        goban.showPrevious();
        goban.setMark(1, 0, "white", true);

        simulateMouseClick(event_layer, { x: 1, y: 0, shiftKey: true });

        expect(goban.engine.cur_move.move_number).toBe(2);
        goban.destroy();
    });

    test("a goban removes its move tree from the container when detached or destroyed", () => {
        const container = document.createElement("div");
        document.body.appendChild(container);

        const goban_a = new SVGRenderer(
            basic3x3Config({
                moves: [
                    [0, 0],
                    [1, 0],
                ],
                mode: "analyze",
            }),
        );
        goban_a.setMoveTreeContainer(container);
        expect(container.children.length).toBe(1);

        // Detaching (as GobanController.destroy does) removes the tree
        goban_a.setMoveTreeContainer(null);
        expect(container.children.length).toBe(0);
        goban_a.destroy();

        // A new goban taking over the container is the only tree in it,
        // even when the old goban is destroyed without detaching first
        const goban_b = new SVGRenderer(basic3x3Config({ moves: [[0, 0]], mode: "analyze" }));
        goban_b.setMoveTreeContainer(container);
        expect(container.children.length).toBe(1);
        goban_b.destroy();
        expect(container.children.length).toBe(0);

        container.remove();
    });

    test("the move tree draws a variation that is deeper than the call stack", () => {
        const container = document.createElement("div");
        document.body.appendChild(container);

        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        for (let i = 0; i < 20000; ++i) {
            goban.engine.place(-1, -1);
        }

        expect(() => goban.setMoveTreeContainer(container)).not.toThrow();
        expect(container.children.length).toBe(1);

        goban.destroy();
        container.remove();
    });

    test("clearing colored circles removes them from the board", () => {
        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        const svg = rendererSvg(goban);

        goban.setColoredCircles([{ move: { x: 1, y: 1 }, color: "rgba(0, 130, 255, 0.7)" }], false);
        expect(svg.querySelector(".colored-circle")).not.toBeNull();

        goban.setColoredCircles([], false);
        expect(svg.querySelector(".colored-circle")).toBeNull();
        goban.destroy();
    });

    test("subscript2 renders a second line below the subscript", () => {
        const goban = new SVGRenderer(basic3x3Config({ mode: "analyze" }));
        goban.setSubscriptMark(1, 1, "-1.0", true);
        goban.setSubscript2Mark(1, 1, "123", true);

        const svg = rendererSvg(goban);
        const sub = svg.querySelector(".subscript");
        const sub2 = svg.querySelector(".subscript2");
        expect(sub?.textContent).toBe("-1.0");
        expect(sub2?.textContent).toBe("123");
        expect(parseFloat(sub2!.getAttribute("y")!)).toBeGreaterThan(
            parseFloat(sub!.getAttribute("y")!),
        );

        goban.engine.cur_move.clearMarks();
        goban.redraw(true);
        expect(svg.querySelector(".subscript2")).toBeNull();
        goban.destroy();
    });

    test("clicking the point of the next trunk move follows it instead of branching", () => {
        const goban = new SVGRenderer(
            basic3x3Config({
                moves: [
                    [0, 0],
                    [1, 0],
                    [2, 0],
                ],
                mode: "analyze",
            }),
        );
        const event_layer = goban.parent;
        goban.enableStonePlacement();

        // Step back to move 2, then click where trunk move 3 was played
        goban.showPrevious();
        expect(goban.engine.cur_move.move_number).toBe(2);

        simulateMouseClick(event_layer, { x: 2, y: 0 });

        expect(goban.engine.cur_move.move_number).toBe(3);
        expect(goban.engine.cur_move.trunk).toBe(true);
        expect(goban.engine.board).toEqual([
            [1, 2, 1],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        goban.destroy();
    });
});

describe("suicide submit mark", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    test("a white suicide on Book shows a visible plus, then the last-move circle", () => {
        const goban = new SVGRenderer(basic3x3Config({ rules: "nz", mode: "play" }));
        goban.setTheme({ ...selectedThemes(), board: "Book" }, true);
        goban.engine.place(1, 0);
        goban.engine.place(2, 2);
        goban.engine.place(0, 1);
        goban.engine.place(0, 0);

        expect(goban.engine.board[0][0]).toBe(0);
        expect(goban.engine.cur_move.player).toBe(2);

        goban.submit_move = () => {
            /* staged, not sent */
        };
        goban.redraw(true);

        const plus = (goban as unknown as { svg: SVGSVGElement }).svg.querySelector(
            "path.last-move",
        );
        expect(plus).not.toBeNull();
        expect(plus?.getAttribute("stroke")).toBe("#000000");

        goban.submit_move = undefined;
        goban.redraw(true);
        const circle = (goban as unknown as { svg: SVGSVGElement }).svg.querySelector(
            "circle.last-move",
        );
        expect(circle).not.toBeNull();
        expect(circle?.getAttribute("stroke")).toBe("#000000");

        goban.destroy();
    });

    test("erasing a stone in edit mode does not leave a last-move circle", () => {
        const goban = new SVGRenderer(basic3x3Config());
        goban.engine.place(1, 1);
        goban.engine.editPlace(1, 1, 0);
        goban.redraw(true);

        expect(goban.engine.board[1][1]).toBe(0);
        expect(
            (goban as unknown as { svg: SVGSVGElement }).svg.querySelector("circle.last-move"),
        ).toBeNull();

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

    function touchEnd(target: HTMLElement) {
        const touch = { clientX: 15, clientY: 15 };
        const event = new Event("touchend", { bubbles: true });
        Object.defineProperty(event, "touches", { value: [touch] });
        Object.defineProperty(event, "changedTouches", { value: [touch] });
        target.dispatchEvent(event);
    }

    test("a focused textarea is blurred, and so is an input", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const textarea = document.createElement("textarea");
        const input = document.createElement("input");
        document.body.appendChild(textarea);
        document.body.appendChild(input);

        textarea.focus();
        expect(document.activeElement).toBe(textarea);
        touchEnd(goban.parent);
        expect(document.activeElement).not.toBe(textarea);

        input.focus();
        touchEnd(goban.parent);
        expect(document.activeElement).not.toBe(input);

        textarea.remove();
        input.remove();
        goban.destroy();
    });

    test("touchstart from a board child blurs the textarea", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const textarea = document.createElement("textarea");
        const eventLayer = goban.event_layer ?? goban.parent;
        const boardChild = document.createElement("div");

        document.body.appendChild(textarea);
        eventLayer.appendChild(boardChild);

        try {
            textarea.focus();
            expect(document.activeElement).toBe(textarea);

            const event = new Event("touchstart", { bubbles: true });

            Object.defineProperty(event, "touches", {
                value: [{ clientX: 15, clientY: 15 }],
            });
            Object.defineProperty(event, "changedTouches", {
                value: [{ clientX: 15, clientY: 15 }],
            });

            boardChild.dispatchEvent(event);

            expect(document.activeElement).not.toBe(textarea);
        } finally {
            boardChild.remove();
            textarea.remove();
            goban.destroy();
        }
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
        const goban = new SVGRenderer(basic3x3Config({ review_id }));
        (goban as any).isPlayerController = () => controller;
        const input = document.createElement(tag);
        document.body.appendChild(input);

        input.focus();
        (goban.event_layer ?? goban.parent).dispatchEvent(
            new MouseEvent("mousedown", { bubbles: true, clientX: 15, clientY: 15 }),
        );
        expect(document.activeElement === input).toBe(kept);

        input.remove();
        goban.destroy();
    });

    test("a touch away from the board leaves the textarea focused", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const textarea = document.createElement("textarea");
        document.body.appendChild(textarea);
        textarea.focus();

        touchEnd(document.body);

        expect(document.activeElement).toBe(textarea);

        textarea.remove();
        goban.destroy();
    });
});

describe("touch on the board blurs the chat field (touchstart)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function touchStart(target: HTMLElement) {
        const touch = { clientX: 15, clientY: 15 };
        const event = new Event("touchstart", { bubbles: true });
        Object.defineProperty(event, "touches", { value: [touch] });
        Object.defineProperty(event, "changedTouches", { value: [touch] });
        target.dispatchEvent(event);
    }

    test("a focused textarea is blurred on touchstart", () => {
        const goban = new SVGRenderer(basic3x3Config());
        const textarea = document.createElement("textarea");
        document.body.appendChild(textarea);

        textarea.focus();
        expect(document.activeElement).toBe(textarea);

        touchStart(goban.parent);

        expect(document.activeElement).not.toBe(textarea);

        textarea.remove();
        goban.destroy();
    });
});

describe("group highlights (SVG)", () => {
    beforeEach(() => {
        board_div = document.createElement("div");
        document.body.appendChild(board_div);
    });

    afterEach(() => {
        board_div.remove();
    });

    function highlightConfig(additionalOptions?: SVGRendererGobanConfig): SVGRendererGobanConfig {
        return {
            ...commonConfig(),
            width: 5,
            height: 5,
            initial_state: { black: "aabaab", white: "dd" },
            ...(additionalOptions ?? {}),
        };
    }

    function paths(goban: SVGRenderer): SVGPathElement[] {
        return Array.from(highlightLayer(goban)?.querySelectorAll("path") ?? []);
    }

    function highlightLayer(
        goban: SVGRenderer,
        style: "outline" | "fill" = "outline",
    ): SVGGraphicsElement | undefined {
        return (goban as any).group_highlight_layers[style]?.layer;
    }

    test("draws one path per highlight from the config, above the stones", () => {
        const goban = new SVGRenderer(
            highlightConfig({
                group_highlights: [
                    { stones: "aabaab", kind: "target" },
                    { stones: "dd", kind: "rival" },
                ],
            }),
        );
        goban.redraw(true);
        const drawn = paths(goban);
        expect(drawn.length).toBe(2);
        expect(drawn[0].getAttribute("fill")).toBe("none");
        expect(drawn[0].getAttribute("stroke")).toBe("#1e88e5");
        expect(drawn[1].getAttribute("stroke")).toBe("#e8590c");
        expect(drawn[0].getAttribute("d")).toMatch(/^M.* Z$/);
        const layer = highlightLayer(goban)!;
        expect(layer.previousSibling).toBe((goban as any).grid_layer);
        goban.destroy();
    });

    test("a fill is drawn under the grid lines, shadows and stones", () => {
        const goban = new SVGRenderer(
            highlightConfig({
                group_highlights: [
                    { stones: "aabaab", style: "fill" },
                    { stones: "dd", kind: "rival" },
                ],
            }),
        );
        goban.redraw(true);
        const fills = highlightLayer(goban, "fill")!;
        const fill = fills.querySelector("path")!;
        expect(fill.getAttribute("fill")).toBe("#1e88e5");
        expect(fill.getAttribute("fill-rule")).toBe("evenodd");
        expect(fill.getAttribute("stroke")).toBeNull();
        expect(paths(goban).map((p) => p.getAttribute("stroke"))).toEqual(["#e8590c"]);

        const order = Array.from((goban as any).svg.childNodes as NodeListOf<Node>);
        const at = (node: Node) => order.indexOf(node);
        expect(fills.nextSibling).toBe((goban as any).lines_layer);
        expect(at(fills)).toBeLessThan(at((goban as any).shadow_layer));
        expect(at(fills)).toBeLessThan(at((goban as any).grid_layer));

        /* A switch to outlines removes the fill layer. */
        goban.setGroupHighlights([{ stones: "aabaab" }]);
        expect(highlightLayer(goban, "fill")).toBeUndefined();
        expect(fills.parentNode).toBeNull();
        goban.destroy();
    });

    test("setGroupHighlights redraws, and an empty list clears", () => {
        const goban = new SVGRenderer(highlightConfig());
        goban.redraw(true);
        expect(paths(goban).length).toBe(0);

        goban.setGroupHighlights([{ stones: [{ x: 3, y: 3 }] }]);
        expect(paths(goban).length).toBe(1);
        const single = paths(goban)[0].getAttribute("d");

        goban.setGroupHighlights([{ stones: [{ x: 0, y: 0 }], expand: "chain" }]);
        expect(paths(goban).length).toBe(1);
        expect(paths(goban)[0].getAttribute("d")).not.toBe(single);

        goban.setGroupHighlights([]);
        expect(paths(goban).length).toBe(0);
        expect(highlightLayer(goban)).toBeUndefined();
        goban.destroy();
    });

    test("a chain highlight follows play: it grows, goes with a capture, and skips a new stone of the other color", () => {
        jest.useFakeTimers();
        try {
            /* White (3,3) is the target; black stands on (3,2) and (2,3). */
            const goban = new SVGRenderer(
                highlightConfig({
                    initial_state: { black: "dccd", white: "dd" },
                    group_highlights: [{ stones: "dd", expand: "chain" }],
                }),
            );
            goban.redraw(true);
            const single = paths(goban)[0].getAttribute("d");

            goban.engine.place(4, 3); // black
            goban.engine.place(3, 4); // white extends the target
            jest.advanceTimersByTime(10);
            expect(paths(goban).length).toBe(1);
            expect(paths(goban)[0].getAttribute("d")).not.toBe(single);

            goban.engine.place(2, 4); // black
            goban.engine.place(0, 0); // white, elsewhere
            goban.engine.place(4, 4); // black captures the target
            expect(goban.engine.board[3][3]).toBe(0);
            jest.advanceTimersByTime(10);
            expect(paths(goban).length).toBe(0);

            goban.engine.place(0, 1); // white, elsewhere
            goban.engine.place(3, 3); // black, where the target was
            jest.advanceTimersByTime(10);
            expect(paths(goban).length).toBe(0);
            goban.destroy();
        } finally {
            jest.useRealTimers();
        }
    });

    test("a theme change strokes with the new theme's colors", () => {
        let board = "Kaya";
        callbacks.getSelectedThemes = () => ({ ...selectedThemes(), board });
        try {
            const goban = new SVGRenderer(
                highlightConfig({
                    group_highlights: [{ stones: "aa" }, { stones: "dd", kind: "rival" }],
                }),
            );
            goban.redraw(true);
            const strokes = () => paths(goban).map((p) => p.getAttribute("stroke"));
            expect(strokes()).toEqual(["#1e88e5", "#e8590c"]);

            board = "Night Play";
            goban.setTheme({ ...selectedThemes(), board }, false);
            expect(strokes()).toEqual(["#64b5f6", "#ffa94d"]);
            goban.destroy();
        } finally {
            delete callbacks.getSelectedThemes;
        }
    });

    test("load() without highlights clears them", () => {
        const goban = new SVGRenderer(highlightConfig({ group_highlights: [{ stones: "dd" }] }));
        goban.redraw(true);
        expect(paths(goban).length).toBe(1);
        goban.load(highlightConfig());
        goban.redraw(true);
        expect(paths(goban).length).toBe(0);
        goban.destroy();
    });

    test("load() of the same board draws the new highlights, and clears them when omitted", () => {
        const empty = (extra?: SVGRendererGobanConfig) =>
            highlightConfig({ initial_state: { black: "", white: "" }, ...extra });
        const goban = new SVGRenderer(empty({ group_highlights: [{ stones: "aa" }] }));
        goban.redraw(true);
        const a = paths(goban)[0].getAttribute("d");

        goban.load(empty({ group_highlights: [{ stones: "dd" }] }));
        expect(paths(goban).length).toBe(1);
        expect(paths(goban)[0].getAttribute("d")).not.toBe(a);

        goban.load(empty());
        expect(paths(goban).length).toBe(0);
        expect(highlightLayer(goban)).toBeUndefined();
        goban.destroy();
    });

    test("a preloaded game keeps the highlights of the config, and a later load() without them clears them", () => {
        const goban = new SVGRenderer(highlightConfig({ group_highlights: [{ stones: "dd" }] }), {
            width: 5,
            height: 5,
            initial_state: { black: "aabaab", white: "dd" },
        } as any);
        goban.redraw(true);
        expect(paths(goban).length).toBe(1);

        goban.load(highlightConfig());
        expect(paths(goban).length).toBe(0);
        goban.destroy();
    });

    test("the outline moves with the square size and the bounds", () => {
        const goban = new SVGRenderer(highlightConfig({ group_highlights: [{ stones: "dd" }] }));
        goban.redraw(true);
        const at10 = paths(goban)[0].getAttribute("d");
        goban.setSquareSize(20);
        const at20 = paths(goban)[0].getAttribute("d");
        expect(at20).not.toBe(at10);

        goban.setBounds({ top: 2, left: 2, right: 4, bottom: 4 });
        goban.redraw(true);
        expect(paths(goban)[0].getAttribute("d")).not.toBe(at20);
        goban.destroy();
    });
});
