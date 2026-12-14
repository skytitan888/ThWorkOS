/**
 * Chinese locale fragment registry (part 2 of 2).
 *
 * Second half of the fragment registry split from `zh-fragments.ts`, so each
 * lazily loaded chunk stays under the renderer bundle-size QA gate. Import
 * order is preserved: these fragments are merged after part 1, so they win on
 * any duplicate key.
 */
import { zhFragScreens } from "./zh-frag-screens";
import { zhFragZl1 } from "./zh-frag-zl1";
import { zhFragZl2 } from "./zh-frag-zl2";
import { zhFragZl3 } from "./zh-frag-zl3";
import { zhFragZl4 } from "./zh-frag-zl4";
import { zhFragZl5 } from "./zh-frag-zl5";
import { zhFragZl6 } from "./zh-frag-zl6";
import { zhFragZl7 } from "./zh-frag-zl7";
import { zhFragZl8 } from "./zh-frag-zl8";
import { zhFragZl9 } from "./zh-frag-zl9";
import { zhFragZl10 } from "./zh-frag-zl10";
type LocaleMessages = Record<string, string>;

const zhFragments2: readonly LocaleMessages[] = [
  zhFragScreens,
  zhFragZl1,
  zhFragZl2,
  zhFragZl3,
  zhFragZl4,
  zhFragZl5,
  zhFragZl6,
  zhFragZl7,
  zhFragZl8,
  zhFragZl9,
  zhFragZl10,
];

export const zhFragments2Merged: LocaleMessages = Object.assign({}, ...zhFragments2);