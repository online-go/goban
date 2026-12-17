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

export * from "./engine";
export * from "./engine/protocol";
export * from "./engine/formats";
export * from "./engine/ai";
export * from "./GobanBase";
export * from "./Goban/callbacks";
export * from "./Goban/canvas_utils";
export * from "./Goban/CanvasRenderer";
export * from "./Goban/SVGRenderer";
export * from "./Goban/NativeRenderer";
export * from "./Goban/NativeTransport";
export * from "./Goban/NativeSpec";
export * from "./Goban/NativeThemeAssets";
export * from "./Goban/MoveTreeCanvas";
export type {
    GroupHighlight,
    GroupHighlightColors,
    GroupHighlightKind,
    GroupHighlightStyle,
} from "./Goban/group_highlights";
export * from "./Goban/themes";
export * from "./Goban/themes/GobanTheme";
export * from "./Goban/Goban";
export * from "./Goban/InteractiveBase";
export * from "./Goban/review_clock";
export * from "./Goban/TestGoban"; // we export this for ui tests

export * as protocol from "./engine/protocol";
export { placeRenderedImageStone, preRenderImageStone } from "./Goban/themes/image_stones";
//export { GobanCanvas as Goban, GobanCanvasConfig as GobanConfig } from "./GobanCanvas";
//export { GobanSVG as Goban, GobanSVGConfig as GobanConfig } from "./GobanSVG";

import { GobanCanvas, CanvasRendererGobanConfig } from "./Goban/CanvasRenderer";
import { SVGRenderer, SVGRendererGobanConfig } from "./Goban/SVGRenderer";
import { GobanNativeRenderer, NativeRendererGobanConfig } from "./Goban/NativeRenderer";

export type GobanRenderer = GobanCanvas | SVGRenderer | GobanNativeRenderer;
export type GobanRendererConfig =
    | CanvasRendererGobanConfig
    | SVGRendererGobanConfig
    | NativeRendererGobanConfig;

//(window as any)["goban"] = module.exports;

let renderer: "svg" | "canvas" = "canvas";

export function setGobanRenderer(_renderer: "svg" | "canvas") {
    renderer = _renderer;
}

import { AdHocFormat, JGOF } from "./engine";

/** Construct the renderer for `config`. A `native_transport` selects the
 *  native renderer regardless of setGobanRenderer(). */
export function createGoban(
    config: GobanRendererConfig,
    preloaded_data?: AdHocFormat | JGOF,
): GobanRenderer {
    if ((config as NativeRendererGobanConfig).native_transport) {
        return new GobanNativeRenderer(config as NativeRendererGobanConfig, preloaded_data);
    }
    if (renderer === "svg") {
        return new SVGRenderer(config, preloaded_data);
    }
    return new GobanCanvas(config, preloaded_data);
}
