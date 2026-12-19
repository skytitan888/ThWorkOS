/**
 * Plain words for a bot's "What it can do" rows. The facts come from the main process
 * (BotCapabilitySummary), which computes them with the checks that enforce each limit; this
 * file only words them, so it must never claim more than a fact says.
 */
import {
  EXPLICIT_CONSENT_LABELS,
  type BotCapabilitySummary,
  type BotServiceCapability,
  type BotServiceUse,
} from "../../shared/bot-capabilities";
import { BOT_DESKTOP_LIMITS } from "../../shared/bot-computer";
import type { ExplicitConsentKind } from "../../shared/explicit-consent";
import { tr } from "../i18n";

export type BotCapabilityRowId = "where" | "files" | "services" | "schedules" | "memory" | "ok";

/** A detail line, or a lead-in with its own short list. */
export type BotCapabilityDetail = string | { lead: string; items: string[] };

export interface BotCapabilityRow {
  id: BotCapabilityRowId;
  label: string;
  summary: string;
  details: BotCapabilityDetail[];
  /** The read behind this row failed. */
  unavailable?: boolean;
}

const SERVICES_SHOWN = 3;
const CONSENT_SHOWN = 2;

/** The order reasons are listed in: the ones people meet most often first. */
const CONSENT_ORDER: readonly ExplicitConsentKind[] = [
  "delete",
  "data_export",
  "app_action",
  "external_service",
  "unconfigured_connector",
  "protected_credential",
  "dangerous_shell",
  "location",
  "voice_call",
  "risk_gate",
];

function serviceUseText(use: BotServiceUse): string {
  switch (use) {
    case "chats_you_start_only":
      return tr("zl15.botCap.useChatsYouStartOnly", "only in chats you start");
    case "denied_for_bot":
      return tr("zl15.botCap.useDeniedForBot", "turned off for this bot");
    case "not_in_computer_mode":
      return tr("zl15.botCap.useNotInComputerMode", "not while its work runs in its computer");
    case "not_with_works_on":
      return tr("zl15.botCap.useNotWithWorksOn", "not with its Works on setting");
    default:
      return tr("zl15.botCap.useCanUse", "can use");
  }
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function listWithMore(labels: string[], shown: number): string {
  if (labels.length <= shown) return labels.join(", ");
  return `${labels.slice(0, shown).join(", ")} +${labels.length - shown}`;
}

function whereRow(summary: BotCapabilitySummary): BotCapabilityRow {
  const { worksOn, reach, desktop, computer } = summary.where;
  let text: string;
  switch (worksOn) {
    case "off":
      text = tr("zl15.botCap.noComputerOrBrowser", "No computer or browser");
      break;
    case "browser":
      text = tr("zl15.botCap.onlyInAppBrowser", "Only the in-app browser");
      break;
    case "own_desktop":
      text = desktop?.host
        ? tr("zl15.botCap.ownDesktopOnHost", "Its own desktop on {host}", { host: desktop.host })
        : tr("zl15.botCap.ownDesktopThisMac", "Its own desktop on this Mac");
      if (desktop)
        text +=
          desktop.network === "off"
            ? ` · ${tr("zl15.botCap.noNetwork", "no network")}`
            : ` · ${tr("zl15.botCap.internetOnly", "internet only")}`;
      break;
    case "this_computer":
      text = tr("zl15.botCap.appsOnThisMac", "Apps on this Mac and the in-app browser");
      break;
    default:
      text = tr(
        "zl15.botCap.thisMacOrInAppBrowser",
        "This Mac or the in-app browser, as the task needs",
      );
  }
  const reachable = [
    reach.host ? tr("zl15.botCap.appsOnThisMacLower", "apps on this Mac") : null,
    reach.browser ? tr("zl15.botCap.theInAppBrowser", "the in-app browser") : null,
    reach.desktop ? tr("zl15.botCap.itsOwnDesktop", "its own desktop") : null,
  ].filter((entry): entry is string => Boolean(entry));
  const details = [
    reachable.length
      ? tr("zl15.botCap.canUseList", "Can use {list}.", { list: reachable.join(", ") })
      : tr(
          "zl15.botCap.cantUseComputer",
          "Can't use a computer or browser. Files, commands and services still work.",
        ),
  ];
  if (reach.handoff)
    details.push(tr("zl15.botCap.canAskTakeOver", "Can ask you to take over a step."));
  if (desktop?.group)
    details.push(
      tr("zl15.botCap.sharesDesktop", 'Shares its desktop with bots set to "{group}".', {
        group: desktop.group,
      }),
    );
  if (desktop?.network === "off")
    details.push(tr("zl15.botCap.desktopNoNetwork", "Its desktop has no network at all."));
  else if (desktop) {
    details.push(
      tr(
        "zl15.botCap.desktopInternetOnly",
        "Its desktop reaches the internet, not this Mac or your local network.",
      ),
    );
  }
  if (computer) {
    const where =
      computer.backend === "cua"
        ? tr("zl15.botCap.aCuaSpace", "a Cua Space")
        : tr("zl15.botCap.dockerPodmanComputer", "its Docker or Podman computer");
    const lifetime =
      computer.lifetime === "task"
        ? tr("zl15.botCap.freshEachTask", "a fresh one for each task")
        : tr("zl15.botCap.keptAcrossTasks", "kept across its tasks");
    text += ` · ${tr("zl15.botCap.allWorkInComputer", "all work in its computer")}`;
    details.push(
      tr("zl15.botCap.computerRunsIn", "Commands, files and browsing run in {where}, {lifetime}.", {
        where,
        lifetime,
      }),
    );
  }
  return { id: "where", label: tr("zl15.botCap.worksOn", "Works on"), summary: text, details };
}

function filesRow(summary: BotCapabilitySummary): BotCapabilityRow {
  const { onItsOwn } = summary.files;
  if (onItsOwn === "workspace") {
    return {
      id: "files",
      label: tr("zl15.botCap.files", "Files"),
      summary: tr(
        "zl15.botCap.filesWorkspaceSummary",
        "Works in the project it's given, even on its own",
      ),
      details: [
        tr(
          "zl15.botCap.filesWorkspaceDetail",
          "Schedules, check-ins and channel messages also use the project they were given.",
        ),
      ],
    };
  }
  const folder =
    onItsOwn === "desktop_folder"
      ? tr("zl15.botCap.desktopWorkFolder", "its desktop's work folder")
      : tr("zl15.botCap.ownFolder", "its own folder");
  return {
    id: "files",
    label: tr("zl15.botCap.files", "Files"),
    summary: tr(
      "zl15.botCap.filesMixedSummary",
      "Chats you start use your project. On its own it uses {folder}.",
      { folder },
    ),
    details: [
      tr(
        "zl15.botCap.filesMixedDetail",
        "Schedules, check-ins and channel messages work in {folder}, with shell commands sandboxed.",
        { folder },
      ),
    ],
  };
}

function serviceDetail(item: BotServiceCapability): string {
  const use = serviceUseText(item.use);
  const limited = item.limited ? tr("zl15.botCap.someActionsOff", ", some actions turned off") : "";
  const state = item.connected ? "" : tr("zl15.botCap.setNotConnected", " (set up, not connected)");
  return `${item.label}${state}: ${use}${limited}`;
}

function servicesRow(summary: BotCapabilitySummary): BotCapabilityRow {
  const { items, channels } = summary.services;
  const usable = items.filter((item) => item.use === "yes" || item.use === "chats_you_start_only");
  const chatOnly = usable.filter((item) => item.use === "chats_you_start_only").length;
  let text =
    items.length === 0
      ? tr("zl15.botCap.noServicesConnected", "No services connected")
      : tr("zl15.botCap.noneItCanUse", "None it can use");
  if (usable.length) {
    text = listWithMore(
      usable.map((item) => item.label),
      SERVICES_SHOWN,
    );
    if (chatOnly)
      text += ` · ${chatOnly} ${tr("zl15.botCap.onlyInChatsYouStart", "only in chats you start")}`;
  }
  const details = items.map(serviceDetail);
  for (const channel of channels) {
    details.push(
      channel.link === "default"
        ? tr("zl15.botCap.messagesGoToBot", "Messages from {label} go to this bot.", {
            label: channel.label,
          })
        : tr("zl15.botCap.channelCanHand", "{label} can hand messages to this bot.", {
            label: channel.label,
          }),
    );
  }
  return {
    id: "services",
    label: tr("zl15.botCap.services", "Services"),
    summary: text,
    details,
    unavailable: summary.partial.includes("services"),
  };
}

function formatNextRun(at: number, now: number): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (new Date(now).toDateString() === date.toDateString()) return time;
  return `${date.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
}

function schedulesRow(summary: BotCapabilitySummary, now: number): BotCapabilityRow {
  const { runtime, scheduled, nextRunAt, responsibilities, checkIns } = summary.schedules;
  const parts: string[] = [];
  if (responsibilities.active)
    parts.push(
      plural(
        responsibilities.active,
        tr("zl15.botCap.responsibility", "responsibility"),
        tr("zl15.botCap.responsibilities", "responsibilities"),
      ),
    );
  if (scheduled)
    parts.push(tr("zl15.botCap.scheduledCount", "{count} scheduled", { count: scheduled }));
  if (checkIns.enabled)
    parts.push(
      tr("zl15.botCap.checksInEvery", "checks in every {minutes} min", {
        minutes: checkIns.everyMinutes ?? 15,
      }),
    );
  if (nextRunAt)
    parts.push(
      tr("zl15.botCap.nextRunLabel", "next run {when}", { when: formatNextRun(nextRunAt, now) }),
    );
  const details: string[] = [];
  if (responsibilities.paused) {
    details.push(
      `${plural(
        responsibilities.paused,
        tr("zl15.botCap.responsibility", "responsibility"),
        tr("zl15.botCap.responsibilities", "responsibilities"),
      )} ${tr("zl15.botCap.paused", "paused.")}`,
    );
  }
  if (runtime !== "running") {
    details.push(
      runtime === "disabled"
        ? tr("zl15.botCap.schedulingOff", "Scheduling is turned off, so nothing runs on its own.")
        : tr(
            "zl15.botCap.schedulerNotRunning",
            "The scheduler isn't running, so nothing runs on its own right now.",
          ),
    );
  }
  if (checkIns.enabled && checkIns.nextAt) {
    details.push(
      tr("zl15.botCap.nextCheckIn", "Next check-in {when}.", {
        when: formatNextRun(checkIns.nextAt, now),
      }),
    );
  }
  return {
    id: "schedules",
    label: tr("zl15.botCap.schedules", "Schedules"),
    summary: parts.length
      ? parts.join(" · ")
      : tr("zl15.botCap.runsOnlyWhenAsked", "Runs only when you ask"),
    details,
    unavailable: summary.partial.includes("schedules"),
  };
}

function memoryRow(summary: BotCapabilitySummary, savedOverride?: number): BotCapabilityRow {
  const { available, recallPastChats } = summary.memory;
  const saved = savedOverride ?? summary.memory.saved;
  const recall = recallPastChats
    ? tr("zl15.botCap.recallsPastChats", "recalls its past chats")
    : tr("zl15.botCap.noPastChatsSearch", "doesn't search past chats");
  return {
    id: "memory",
    label: tr("zl15.botCap.memory", "Memory"),
    summary: !available
      ? tr("zl15.botCap.memoryUnavailable", "Memory folder unavailable")
      : `${
          saved
            ? plural(
                saved,
                tr("zl15.botCap.savedFact", "saved fact"),
                tr("zl15.botCap.savedFacts", "saved facts"),
              )
            : tr("zl15.botCap.nothingSavedYet", "Nothing saved yet")
        } · ${recall}`,
    details: [
      tr(
        "zl15.botCap.memoryOwn",
        "Its memory is its own: other bots and ordinary tasks never read it.",
      ),
    ],
    unavailable: summary.partial.includes("memory"),
  };
}

function okRow(summary: BotCapabilitySummary): BotCapabilityRow {
  const { mayDoAlone, inChats, needsOk, deniedTools, denyAll } = summary.safeguards;
  const kinds = CONSENT_ORDER.filter((kind) => needsOk.includes(kind));
  const reasons = Array.from(new Set(kinds.map((kind) => EXPLICIT_CONSENT_LABELS[kind])));
  const head =
    inChats === "refuses"
      ? tr("zl15.botCap.neverAsks", "Never asks: steps that need your OK are refused")
      : tr("zl15.botCap.asksBefore", "Asks before {list}", {
          list: listWithMore(reasons, CONSENT_SHOWN),
        });
  const details: BotCapabilityDetail[] =
    inChats === "refuses"
      ? [
          {
            lead: tr(
              "zl15.botCap.accessNeverAsksLead",
              "Its access never asks, so these are refused:",
            ),
            items: reasons,
          },
        ]
      : [
          {
            lead: tr(
              "zl15.botCap.asksInChatsLead",
              "In chats you start, it asks you first before:",
            ),
            items: reasons,
          },
          tr(
            "zl15.botCap.savedRuleAllows",
            "A saved rule or a connector's own setting can allow some of these without asking.",
          ),
        ];
  details.push(
    tr(
      "zl15.botCap.soloRunRefused",
      "When it runs on its own (schedules, check-ins, channels), anything that needs your OK is refused. Slack and Teams owners can approve from a decision card.",
    ),
    tr("zl15.botCap.mayDoAlone", "May do alone: {label}.", { label: mayDoAlone.label }),
    tr(
      "zl15.botCap.noCredentialStores",
      "It can't open credential stores in your home folder, such as .ssh and Keychains.",
    ),
    tr(
      "zl15.botCap.browserPasswords",
      "Saved browser passwords are filled in without the model seeing them.",
    ),
  );
  if (summary.where.worksOn === "own_desktop") {
    details.push(
      tr(
        "zl15.botCap.desktopLimits",
        "Its desktop has no admin rights, {mem} GB of memory and {cpus} CPUs, and sees only its own folder.",
        { mem: BOT_DESKTOP_LIMITS.memoryGb, cpus: BOT_DESKTOP_LIMITS.cpus },
      ),
    );
  }
  if (denyAll)
    details.push(tr("zl15.botCap.everyToolOff", "Every tool is turned off for this bot."));
  else if (deniedTools.length)
    details.push(
      tr("zl15.botCap.turnOffForBot", "Turned off for this bot: {tools}.", {
        tools: deniedTools.join(", "),
      }),
    );
  return {
    id: "ok",
    label: tr("zl15.botCap.needsYourOk", "Needs your OK"),
    summary: `${head} · ${tr("zl15.botCap.mayDoAloneLabel", "May do alone")}: ${
      mayDoAlone.id ? mayDoAlone.label : tr("zl15.botCap.noLimit", "No limit")
    }`,
    details,
    unavailable: summary.partial.includes("safeguards"),
  };
}

export function botCapabilityRows(
  summary: BotCapabilitySummary,
  options: { now?: number; memorySaved?: number } = {},
): BotCapabilityRow[] {
  const now = options.now ?? Date.now();
  return [
    whereRow(summary),
    filesRow(summary),
    servicesRow(summary),
    schedulesRow(summary, now),
    memoryRow(summary, options.memorySaved),
    okRow(summary),
  ];
}
