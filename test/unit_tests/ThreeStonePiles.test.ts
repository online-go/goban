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

import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { crownHeight } from "../../src/Goban/Three/projection";
import {
    bowlFloorRatio,
    bowlHeightScale,
    bowlInnerStart,
    bowlProfile,
    bowlRimRatio,
    lidFloorRatio,
    lidInnerStart,
    lidProfile,
} from "../../src/Goban/Three/vessels";
import { bowlStonePile, lidStonePile } from "../../src/Goban/Three/stonePiles";

const radius = 3.45;
/** Widest point of a vessel's inner wall, relative to its outer radius. */
const innerWidest = (profile: readonly (readonly number[])[], start: number) =>
    Math.max(...profile.slice(start).map(([r]) => r));

describe.each([
    ["bowl", bowlStonePile],
    ["lid", lidStonePile],
] as const)("%s stone pile", (_name, pile) => {
    test("contains finite poses with unit quaternions", () => {
        assert(pile.length > 0);
        for (const stone of pile) {
            assert.equal(stone.length, 7);
            assert(stone.every(Number.isFinite));
            assert(Math.abs(Math.hypot(...stone.slice(3)) - 1) <= 0.001);
        }
    });

    test("keeps stone centres apart", () => {
        const centres = pile.map(([x, y, z, qx, qy, qz, qw]) =>
            new Vector3(0, crownHeight / 2, 0)
                .applyQuaternion(new Quaternion(qx, qy, qz, qw))
                .add(new Vector3(x, y, z)),
        );
        for (let i = 0; i < centres.length; i++) {
            for (let j = i + 1; j < centres.length; j++) {
                assert(
                    centres[i].distanceTo(centres[j]) >= crownHeight * 0.5,
                    `Stones ${i + 1} and ${j + 1}`,
                );
            }
        }
    });
});

test("a full bowl holds 180 stones, as in a real set", () => {
    assert.equal(bowlStonePile.length, 180);
});

test("bowl stones are inside the bowl", () => {
    const widest = innerWidest(bowlProfile, bowlInnerStart) * radius;
    for (const [x, y, z] of bowlStonePile) {
        assert(Math.hypot(x, z) < widest);
        assert(y >= bowlFloorRatio * radius * bowlHeightScale - 0.01);
        assert(y <= bowlRimRatio * radius * bowlHeightScale);
    }
});

test("lid stones are inside the lid, then on the table beside it", () => {
    const rim = innerWidest(lidProfile, lidInnerStart) * radius;
    const inLid = lidStonePile.findIndex(([x, , z]) => Math.hypot(x, z) >= rim);
    const lid = inLid === -1 ? lidStonePile : lidStonePile.slice(0, inLid);
    assert(lid.length >= 30);
    for (const [x, y, z] of lid) {
        assert(Math.hypot(x, z) < rim);
        // A tilted stone's origin, under its middle, can dip a little below the dish floor.
        assert(y >= lidFloorRatio * radius - 0.02);
    }
    for (const [x, y, z] of lidStonePile.slice(lid.length)) {
        // Table stones can tuck under the lid's curved outer wall, but not into its crown.
        assert(Math.hypot(x, z) > 0.66 * radius);
        assert(y >= -0.01);
    }
});
