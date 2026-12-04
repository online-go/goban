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

import { bowlHeightRatio } from "./projection";

/** Side profiles of the go bowl and its lid, as [radius, height] relative to the bowl's radius. */

export const bowlFootRatio = 0.5;
// An upturned lid rests on the crown of its dome, so only a small patch touches the table.
export const lidFootRatio = 0.32;

/** Rim and inner floor heights of the bowl, in profile units (before `bowlHeightScale`). */
export const bowlRimRatio = 0.78;
export const bowlFloorRatio = 0.065;
export const bowlHeightScale = bowlHeightRatio / bowlRimRatio;
/**
 * A go bowl: a flattened sphere with its top sliced off, widest a little above half its height,
 * curving in to an opening narrower than the body. Outer wall from the foot to the lip, then the
 * inner wall from the lip down to the floor (from `bowlInnerStart`).
 */
export const bowlProfile = [
    [0, 0],
    [bowlFootRatio, 0],
    [0.6, 0.015],
    [0.74, 0.06],
    [0.86, 0.14],
    [0.95, 0.25],
    [0.995, 0.36],
    [1, 0.43],
    [0.98, 0.51],
    [0.92, 0.6],
    [0.84, 0.68],
    [0.775, 0.745],
    [0.745, 0.775],
    [0.72, bowlRimRatio],
    [0.695, 0.77],
    [0.705, 0.72],
    [0.78, 0.655],
    [0.86, 0.575],
    [0.915, 0.48],
    [0.935, 0.41],
    [0.915, 0.31],
    [0.84, 0.2],
    [0.72, 0.12],
    [0.55, bowlFloorRatio],
    [0, bowlFloorRatio],
] as const;
export const bowlInnerStart = 14;

/** Inner floor height of the upturned lid, in profile units. */
export const lidFloorRatio = 0.05;
/**
 * The lid, upturned on the table to hold captures: a shallow dome resting on its crown, and on
 * its underside (now facing up) the ring that seats it in the bowl's opening. Its edge carries
 * on the curve of the bowl's shoulder, overhanging the lip only a little, so it is narrower
 * than the bowl's widest point.
 */
export const lidProfile = [
    [0, 0],
    [lidFootRatio, 0.006],
    [0.5, 0.034],
    [0.66, 0.086],
    [0.76, 0.149],
    [0.81, 0.218],
    [0.82, 0.265],
    [0.81, 0.293],
    [0.785, 0.287],
    [0.76, 0.259],
    [0.72, 0.224],
    [0.7, 0.23],
    [0.675, 0.259],
    [0.66, 0.262],
    [0.64, 0.241],
    [0.615, 0.213],
    [0.45, lidFloorRatio + 0.005],
    [0, lidFloorRatio],
] as const;
export const lidInnerStart = 8;
