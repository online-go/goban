/*
 * Copyright (C)  Online-Go.com
 */

(global as any).CLIENT = true;

import { SVGRenderer } from "../../src/Goban/SVGRenderer";

const DISPLAY_WIDTH = 400;
const CORNER = { top: 0, left: 0, bottom: 4, right: 4 };
const WHOLE = { top: 0, left: 0, bottom: 18, right: 18 };

afterEach(() => {
    document.body.innerHTML = "";
});

test("changing the bounds sizes the board for the new area and tells listeners", () => {
    const board_div = document.createElement("div");
    document.body.appendChild(board_div);
    const goban = new SVGRenderer({
        board_div,
        width: 19,
        height: 19,
        square_size: "auto",
        display_width: DISPLAY_WIDTH,
        bounds: CORNER,
    });
    const zoomed_square_size = goban.square_size;
    const updated = jest.fn();
    goban.on("bounds.updated", updated);

    goban.setBounds(WHOLE);
    expect(goban.square_size).toBeLessThan(zoomed_square_size);
    expect(goban.computeMetrics().width).toBeLessThanOrEqual(DISPLAY_WIDTH);
    expect(updated).toHaveBeenLastCalledWith(WHOLE);

    goban.setBounds({ ...WHOLE });
    expect(updated).toHaveBeenCalledTimes(1);

    goban.setBounds(CORNER);
    expect(goban.square_size).toBe(zoomed_square_size);
    expect(updated).toHaveBeenLastCalledWith(CORNER);
    goban.destroy();
});

test("labels follow the label position and the bounds", () => {
    const board_div = document.createElement("div");
    document.body.appendChild(board_div);
    const goban = new SVGRenderer({
        board_div,
        width: 19,
        height: 19,
        square_size: "auto",
        display_width: DISPLAY_WIDTH,
        bounds: CORNER,
    });
    const labels = () => [
        goban.draw_top_labels,
        goban.draw_left_labels,
        goban.draw_right_labels,
        goban.draw_bottom_labels,
    ];
    expect(labels()).toEqual([true, true, false, false]);

    goban.setLabelPosition("bottom-right");
    expect(labels()).toEqual([false, false, false, false]);

    goban.setBounds(WHOLE);
    expect(labels()).toEqual([false, false, true, true]);

    goban.setLabelPosition("all");
    goban.setBounds(CORNER);
    expect(labels()).toEqual([true, true, false, false]);
    goban.destroy();
});

test("the label position does not write into the config the host passed", () => {
    const board_div = document.createElement("div");
    document.body.appendChild(board_div);
    const config = {
        board_div,
        width: 19,
        height: 19,
        square_size: "auto" as const,
        display_width: DISPLAY_WIDTH,
        bounds: WHOLE,
    };
    const goban = new SVGRenderer(config);

    goban.setLabelPosition("bottom-right");

    expect("draw_top_labels" in config).toBe(false);
    expect(goban.draw_top_labels).toBe(false);
    expect(goban.draw_bottom_labels).toBe(true);
    goban.destroy();
});

test("bounds the host edits in place and passes again still resize, redraw and tell listeners", () => {
    const board_div = document.createElement("div");
    document.body.appendChild(board_div);
    const bounds = { ...CORNER };
    const config = {
        board_div,
        width: 19,
        height: 19,
        square_size: "auto" as const,
        display_width: DISPLAY_WIDTH,
        bounds,
    };
    const goban = new SVGRenderer(config);
    const updated = jest.fn();
    goban.on("bounds.updated", updated);
    const redraw = jest.spyOn(goban, "redraw");

    const zoomed_square_size = goban.square_size;
    Object.assign(bounds, WHOLE);
    goban.setBounds(bounds);
    const whole_square_size = goban.square_size;
    expect(whole_square_size).toBeLessThan(zoomed_square_size);
    expect(redraw).toHaveBeenCalledWith(true);
    expect(updated).toHaveBeenCalledTimes(1);
    expect(updated).toHaveBeenLastCalledWith(WHOLE);

    goban.setBounds({ ...CORNER });
    const reloaded = { ...CORNER };
    goban.load({ ...config, bounds: reloaded });
    expect(goban.square_size).toBe(zoomed_square_size);
    redraw.mockClear();
    updated.mockClear();
    Object.assign(reloaded, WHOLE);
    goban.setBounds(reloaded);
    expect(goban.square_size).toBe(whole_square_size);
    expect(redraw).toHaveBeenCalledWith(true);
    expect(updated).toHaveBeenCalledTimes(1);
    expect(updated).toHaveBeenLastCalledWith(WHOLE);
    goban.destroy();
});
