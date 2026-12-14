/**
 * Chinese locale fragment registry.
 *
 * The base Chinese dictionary lives in `zh.ts`. Batches of translations that
 * build out incrementally land in their own fragment files
 * (`zh-frag-*.ts`) and are merged in here, in import order. A later fragment
 * wins on a duplicate key, so keep keys unique across fragments.
 */
import { zhFragSettings } from "./zh-frag-settings";
import { zhFragPanels } from "./zh-frag-panels";
import { zhFragChrome } from "./zh-frag-chrome";
import { zhFragIntegrations } from "./zh-frag-integrations";
import { zhFragViews } from "./zh-frag-views";
import { zhFragArtifacts } from "./zh-frag-artifacts";
import { zhFragFlow } from "./zh-frag-flow";
import { zhFragMission } from "./zh-frag-mission";
import { zhFragApp } from "./zh-frag-app";
import { zhFragOnboarding } from "./zh-frag-onboarding";
import { zhFragMc } from "./zh-frag-mc";
import { zhFragBuild } from "./zh-frag-build";
import { zhFragMisc } from "./zh-frag-misc";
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

const zhFragments: readonly LocaleMessages[] = [
  zhFragSettings,
  zhFragPanels,
  zhFragChrome,
  zhFragIntegrations,
  zhFragViews,
  zhFragArtifacts,
  zhFragFlow,
  zhFragMission,
  zhFragApp,
  zhFragOnboarding,
  zhFragMc,
  zhFragBuild,
  zhFragMisc,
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

export const zhFragmentsMerged: LocaleMessages = Object.assign({}, ...zhFragments);
