/**
 * User-facing labels for agent tool calls (timeline / step feed).
 * Prefer plain language over raw tool ids (snake_case).
 */

import { tr } from "../i18n";
const TRUNC = 72;

export function truncateLabel(s: string, max = TRUNC): string {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asTrimmedStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => entry.length > 0);
}

function fileBase(path: string): string {
  return path.split("/").pop() || path;
}

function parentDirBase(path: string): string {
  const parts = path.split("/").filter((part) => part.length > 0);
  if (parts.length < 2) return "";
  return parts[parts.length - 2] || "";
}

function humanizeIdentifier(value: string): string {
  const normalized = value
    .trim()
    .replace(/\.(?:md|markdown)$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ");
  if (!normalized) return "";
  return normalized.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function formatSkillLabel(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return tr("zl12.tools.skillWord", "skill");
  return /\bskill$/i.test(trimmed)
    ? trimmed
    : tr("zl12.tools.skillSuffix", "{name} skill", { name: trimmed });
}

export function isSkillToolName(toolName: string | undefined): boolean {
  const normalized = (toolName || "").trim().toLowerCase();
  return normalized === "skill" || normalized === "use_skill" || normalized === "run_skill";
}

function skillNameFromPayload(values: Record<string, unknown>): string {
  const rawName =
    asTrimmedString(values.skillName) ||
    asTrimmedString(values.skill_name) ||
    asTrimmedString(values.name) ||
    asTrimmedString(values.title) ||
    asTrimmedString(values.skill) ||
    asTrimmedString(values.skillId) ||
    asTrimmedString(values.skill_id) ||
    asTrimmedString(values.id);
  return rawName ? humanizeIdentifier(rawName) : "";
}

function skillNameFromSkillPath(path: string): string {
  const base = fileBase(path);
  if (!/^SKILL\.md$/i.test(base)) return "";
  return humanizeIdentifier(parentDirBase(path));
}

function skillNameFromToolInput(input: Record<string, unknown>): string {
  return skillNameFromPayload(input) || skillNameFromSkillPath(asTrimmedString(input.path));
}

function skillNamesFromReadFilesResult(result: Record<string, unknown>): string[] {
  const files = Array.isArray(result.files) ? result.files : [];
  const names = files
    .map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "";
      return skillNameFromSkillPath(asTrimmedString((entry as Record<string, unknown>).path));
    })
    .filter((entry) => entry.length > 0);
  return Array.from(new Set(names));
}

function skillReadLabel(name: string, tense: "running" | "completed"): string {
  const skillLabel = formatSkillLabel(name);
  return tense === "running"
    ? tr("zl12.tools.readingSkill", "Reading {name}", { name: skillLabel })
    : tr("zl12.tools.readSkill", "Read {name}", { name: skillLabel });
}

function summarizeList(values: string[], maxItems = 2): string {
  const items = values.slice(0, maxItems);
  if (items.length === 0) return "";
  const joined = items.join(", ");
  return values.length > maxItems
    ? tr("zl12.tools.moreItems", "{list}, +{count} more", {
        list: joined,
        count: values.length - maxItems,
      })
    : joined;
}

export function isBrowserToolName(toolName: string | undefined): boolean {
  return typeof toolName === "string" && toolName.trim().startsWith("browser_");
}

function browserToolDisplayName(toolName: string): string {
  switch (toolName) {
    case "browser_navigate":
      return tr("zl12.tools.browserNavigate", "Browser navigate");
    case "browser_screenshot":
      return tr("zl12.tools.browserScreenshot", "Browser take screenshot");
    case "browser_snapshot":
      return tr("zl12.tools.browserSnapshot", "Browser snapshot");
    case "browser_get_content":
      return tr("zl12.tools.browserGetContent", "Browser get content");
    case "browser_get_text":
      return tr("zl12.tools.browserGetText", "Browser get text");
    case "browser_evaluate":
      return tr("zl12.tools.browserEvaluate", "Browser evaluate");
    case "browser_click":
      return tr("zl12.tools.browserClick", "Browser click");
    case "browser_hover":
      return tr("zl12.tools.browserHover", "Browser hover");
    case "browser_drag":
      return tr("zl12.tools.browserDrag", "Browser drag");
    case "browser_fill":
      return tr("zl12.tools.browserFill", "Browser fill");
    case "browser_type":
      return tr("zl12.tools.browserType", "Browser type");
    case "browser_press":
      return tr("zl12.tools.browserPress", "Browser press");
    case "browser_select":
      return tr("zl12.tools.browserSelect", "Browser select");
    case "browser_upload_file":
      return tr("zl12.tools.browserUploadFile", "Browser upload file");
    case "browser_handle_dialog":
      return tr("zl12.tools.browserHandleDialog", "Browser handle dialog");
    case "browser_scroll":
      return tr("zl12.tools.browserScroll", "Browser scroll");
    case "browser_wait":
      return tr("zl12.tools.browserWait", "Browser wait");
    case "browser_tabs":
      return tr("zl12.tools.browserTabs", "Browser tabs");
    case "browser_switch_tab":
      return tr("zl12.tools.browserSwitchTab", "Browser switch tab");
    case "browser_close_tab":
      return tr("zl12.tools.browserCloseTab", "Browser close tab");
    case "browser_new_tab":
      return tr("zl12.tools.browserNewTab", "Browser new tab");
    case "browser_history_search":
      return tr("zl12.tools.browserHistorySearch", "Browser history search");
    case "browser_back":
      return tr("zl12.tools.browserBack", "Browser back");
    case "browser_forward":
      return tr("zl12.tools.browserForward", "Browser forward");
    case "browser_reload":
      return tr("zl12.tools.browserReload", "Browser reload");
    case "browser_console":
      return tr("zl12.tools.browserConsole", "Browser console");
    case "browser_network":
      return tr("zl12.tools.browserNetwork", "Browser network");
    case "browser_downloads":
      return tr("zl12.tools.browserDownloads", "Browser downloads");
    case "browser_storage":
      return tr("zl12.tools.browserStorage", "Browser storage");
    case "browser_emulate":
      return tr("zl12.tools.browserEmulate", "Browser emulate");
    case "browser_trace_start":
      return tr("zl12.tools.browserTraceStart", "Browser trace start");
    case "browser_trace_stop":
      return tr("zl12.tools.browserTraceStop", "Browser trace stop");
    case "browser_save_pdf":
      return tr("zl12.tools.browserSavePdf", "Browser save PDF");
    case "browser_close":
      return tr("zl12.tools.browserClose", "Browser close");
    default:
      return tr("zl12.tools.browser", "Browser");
  }
}

function friendlyBrowserRunningLabel(toolName: string): string {
  return browserToolDisplayName(toolName);
}

function friendlyBrowserCompletedLabel(toolName: string): string {
  return browserToolDisplayName(toolName);
}

/** Short label for parallel lane "running" state */
export function friendlyToolRunningLabel(toolName: string | undefined): string {
  const t = (toolName || "").trim();
  if (!t) return tr("zl12.tools.runningTool", "Running tool");
  if (isBrowserToolName(t)) return friendlyBrowserRunningLabel(t);
  if (isSkillToolName(t)) return tr("zl12.tools.readingASkill", "Reading a skill");
  if (/(?:^|_)send_draft$/.test(t))
    return tr("zl12.tools.savingEmailDraft", "Saving an email draft");
  if (/(?:^|_)send_(?:email|mail)$/.test(t))
    return tr("zl12.tools.sendingEmail", "Sending an email");
  if (/(?:^|_)send_(?:message|dm)$/.test(t))
    return tr("zl12.tools.sendingMessage", "Sending a message");
  if (/(?:^|_)(?:create|schedule)_event$/.test(t))
    return tr("zl12.tools.creatingCalendarEvent", "Creating a calendar event");
  if (/(?:^|_)update_(?:record|row|issue|task)$/.test(t))
    return tr("zl12.tools.updatingRecord", "Updating a record");
  if (/(?:^|_)create_(?:record|row|issue|task)$/.test(t))
    return tr("zl12.tools.creatingRecord", "Creating a record");
  switch (t) {
    case "web_fetch":
    case "http_request":
      return tr("zl12.tools.fetchingWebPage", "Fetching a web page");
    case "web_search":
      return tr("zl12.tools.searchingWeb", "Searching the web");
    case "read_file":
    case "read_files":
      return tr("zl12.tools.readingAFile", "Reading a file");
    case "list_directory":
      return tr("zl12.tools.listingFolder", "Listing a folder");
    case "glob":
      return tr("zl12.tools.findingFiles", "Finding files");
    case "grep":
      return tr("zl12.tools.searchingInFiles", "Searching in files");
    case "search_files":
      return tr("zl12.tools.searchingCodebase", "Searching the codebase");
    case "write_file":
      return tr("zl12.tools.writingAFile", "Writing a file");
    case "edit_file":
      return tr("zl12.tools.editingAFile", "Editing a file");
    case "run_command":
      return tr("zl12.tools.runningACommand", "Running a command");
    case "task_history":
      return tr("zl12.tools.checkingTaskHistory", "Checking task history");
    case "task_get":
      return tr("zl12.tools.recallingTask", "Recalling a task");
    case "tool_result_read":
      return tr("zl12.tools.readingMoreResult", "Reading more of a result");
    default:
      return tr("zl12.tools.usingTool", "Using {tool}", { tool: t.replace(/_/g, " ") });
  }
}

function hostOrPathFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const suffix = `${u.pathname || ""}${u.search || ""}`;
    const normalizedSuffix = suffix && suffix !== "/" ? suffix : "";
    return `${u.hostname || ""}${normalizedSuffix}` || url;
  } catch {
    return url;
  }
}

type ToolInput = Record<string, unknown> | null | undefined;
type ToolResult = Record<string, unknown> | null | undefined;

/** Title for a tool_call row (present tense / intent). */
export function friendlyToolCallTitle(tool: string | undefined, input: ToolInput): string {
  const tc = (tool || "").trim();
  if (!tc) return tr("zl12.tools.toolCall", "Tool call");

  const ins = input && typeof input === "object" ? input : {};

  if (tc === "web_fetch" || tc === "http_request") {
    const url = typeof ins.url === "string" ? ins.url.trim() : "";
    return url
      ? tr("zl12.tools.fetchingUrl", "Fetching {url}", {
          url: truncateLabel(hostOrPathFromUrl(url), 60),
        })
      : tr("zl12.tools.fetchingWebPage", "Fetching a web page");
  }
  if (tc === "web_search") {
    const q = typeof ins.query === "string" ? ins.query.trim() : "";
    const provider = typeof ins.provider === "string" ? ins.provider.trim() : "";
    const via = provider ? ` via ${provider.charAt(0).toUpperCase() + provider.slice(1)}` : "";
    return q
      ? tr("zl12.tools.webSearchQuery", "Web search{via}: {query}", {
          via,
          query: truncateLabel(q, 52),
        })
      : tr("zl12.tools.webSearch", "Web search{via}", { via });
  }
  if (isBrowserToolName(tc)) {
    if (tc === "browser_navigate") {
      const url = typeof ins.url === "string" ? ins.url.trim() : "";
      return url
        ? tr("zl12.tools.browserNavigateDetail", "Browser navigate: {url}", {
            url: truncateLabel(hostOrPathFromUrl(url), 52),
          })
        : tr("zl12.tools.browserNavigate", "Browser navigate");
    }
    if (tc === "browser_get_text") {
      const selector = asTrimmedString(ins.selector) || asTrimmedString(ins.ref);
      return selector
        ? tr("zl12.tools.browserGetTextDetail", "Browser get text: {selector}", {
            selector: truncateLabel(selector, 42),
          })
        : tr("zl12.tools.browserGetText", "Browser get text");
    }
    if (tc === "browser_click") {
      const target = asTrimmedString(ins.ref) || asTrimmedString(ins.selector);
      return target
        ? tr("zl12.tools.browserClickDetail", "Browser click: {target}", {
            target: truncateLabel(target, 44),
          })
        : tr("zl12.tools.browserClick", "Browser click");
    }
    if (tc === "browser_fill" || tc === "browser_type") {
      const target = asTrimmedString(ins.ref) || asTrimmedString(ins.selector);
      return target
        ? tr("zl12.tools.browserTypeDetail", "Browser type: {target}", {
            target: truncateLabel(target, 42),
          })
        : tr("zl12.tools.browserType", "Browser type");
    }
    return friendlyBrowserRunningLabel(tc);
  }
  if (isSkillToolName(tc)) {
    return skillReadLabel(skillNameFromToolInput(ins), "running");
  }
  if (tc === "read_file") {
    const path = asTrimmedString(ins.path);
    const skillName = skillNameFromSkillPath(path);
    if (skillName) return skillReadLabel(skillName, "running");
    const base = path ? fileBase(path) : "";
    return base
      ? tr("zl12.tools.readOne", "Read {name}", { name: base })
      : tr("zl12.tools.readFile", "Read file");
  }
  if (tc === "read_files") {
    const path = asTrimmedString(ins.path);
    const skillName = skillNameFromSkillPath(path);
    if (skillName) return skillReadLabel(skillName, "running");
    const patterns = asTrimmedStringArray(ins.patterns);
    if (patterns.length > 0) {
      const skillNames = patterns.map(skillNameFromSkillPath).filter((entry) => entry.length > 0);
      if (skillNames.length === 1 && patterns.length === 1) {
        return skillReadLabel(skillNames[0], "running");
      }
      return tr("zl12.tools.readFilesList", "Read files: {list}", {
        list: truncateLabel(summarizeList(patterns), 52),
      });
    }
    return path
      ? tr("zl12.tools.readFilesIn", "Read files in {path}", {
          path: truncateLabel(path, 48),
        })
      : tr("zl12.tools.readFiles", "Read files");
  }
  if (tc === "grep") {
    const pattern = asTrimmedString(ins.pattern);
    return pattern
      ? tr("zl12.tools.searchInFilesPattern", "Search in files: {pattern}", {
          pattern: truncateLabel(pattern, 48),
        })
      : tr("zl12.tools.searchInFilesCall", "Search in files");
  }
  if (tc === "search_files") {
    const query = asTrimmedString(ins.query) || asTrimmedString(ins.pattern);
    return query
      ? tr("zl12.tools.searchFilesQuery", "Search files: {query}", {
          query: truncateLabel(query, 48),
        })
      : tr("zl12.tools.searchFilesCall", "Search files");
  }
  if (tc === "run_command") {
    const cmd = typeof ins.command === "string" ? ins.command.trim() : "";
    return cmd
      ? tr("zl12.tools.runCommandDetail", "Run: {command}", {
          command: truncateLabel(cmd, 56),
        })
      : tr("zl12.tools.runCommandCall", "Run command");
  }
  if (tc === "write_file") {
    const path = typeof ins.path === "string" ? ins.path.trim() : "";
    const base = path ? path.split("/").pop() || path : "";
    return base
      ? tr("zl12.tools.writeOne", "Write {name}", { name: base })
      : tr("zl12.tools.writeFileCall", "Write file");
  }
  if (tc === "edit_file") {
    const path = typeof ins.file_path === "string" ? ins.file_path.trim() : "";
    const base = path ? path.split("/").pop() || path : "";
    return base
      ? tr("zl12.tools.editOne", "Edit {name}", { name: base })
      : tr("zl12.tools.editFileCall", "Edit file");
  }
  if (tc === "glob") {
    const pattern = asTrimmedString(ins.pattern);
    return pattern
      ? tr("zl12.tools.findFilesPattern", "Find files: {pattern}", {
          pattern: truncateLabel(pattern, 52),
        })
      : tr("zl12.tools.findFilesCall", "Find files");
  }

  return friendlyToolRunningLabel(tc);
}

/** Title for a tool_result row when shown alone (past tense / outcome). */
export function friendlyToolResultTitle(
  tool: string | undefined,
  result: ToolResult,
  success: boolean,
): string {
  const tc = (tool || "").trim();
  const res = result && typeof result === "object" ? result : {};
  const err = typeof res.error === "string" ? res.error : "";

  if (!success && err) {
    const clipped = truncateLabel(err, 64);
    return tc
      ? tr("zl12.tools.pastVerbError", "{verb} — {error}", {
          verb: friendlyPastVerb(tc),
          error: clipped,
        })
      : clipped;
  }

  if (tc === "web_fetch" || tc === "http_request") {
    const url = typeof res.url === "string" ? res.url.trim() : "";
    const title = typeof res.title === "string" ? res.title.trim() : "";
    const bit = title || (url ? hostOrPathFromUrl(url) : "");
    return bit
      ? tr("zl12.tools.fetchedOne", "Fetched {name}", { name: truncateLabel(bit, 64) })
      : tr("zl12.tools.fetchedPage", "Fetched page");
  }
  if (tc === "web_search") {
    const q = typeof res.query === "string" ? res.query.trim() : "";
    const provider = typeof res.provider === "string" ? res.provider.trim() : "";
    const via = provider ? ` via ${provider.charAt(0).toUpperCase() + provider.slice(1)}` : "";
    return q
      ? tr("zl12.tools.searchedQuery", "Searched{via}: {query}", {
          via,
          query: truncateLabel(q, 52),
        })
      : tr("zl12.tools.searchCompleteVia", "Search complete{via}", { via });
  }
  if (isBrowserToolName(tc)) {
    const url = typeof res.url === "string" ? res.url.trim() : "";
    const title = typeof res.title === "string" ? res.title.trim() : "";
    const page = title || (url ? hostOrPathFromUrl(url) : "");
    if (tc === "browser_navigate") {
      return page
        ? tr("zl12.tools.browserNavigateDetail", "Browser navigate: {url}", {
            url: truncateLabel(page, 52),
          })
        : tr("zl12.tools.browserNavigate", "Browser navigate");
    }
    const label = friendlyBrowserCompletedLabel(tc);
    return page
      ? tr("zl12.tools.labelPage", "{label} — {page}", {
          label,
          page: truncateLabel(page, 48),
        })
      : label;
  }
  if (isSkillToolName(tc)) {
    return skillReadLabel(skillNameFromPayload(res), "completed");
  }
  if (tc === "read_file") {
    const path = asTrimmedString(res.path);
    const skillName = skillNameFromSkillPath(path);
    if (skillName) return skillReadLabel(skillName, "completed");
    const base = path ? fileBase(path) : "";
    return base
      ? tr("zl12.tools.readOne", "Read {name}", { name: base })
      : tr("zl12.tools.readFile", "Read file");
  }
  if (tc === "read_files") {
    const skillNames = skillNamesFromReadFilesResult(res);
    if (skillNames.length === 1) return skillReadLabel(skillNames[0], "completed");
    if (skillNames.length > 1) {
      return tr("zl12.tools.readSkillsCount", "Read {count} skills", {
        count: skillNames.length,
      });
    }
    const files = Array.isArray(res.files)
      ? res.files
          .map((entry) => {
            if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "";
            return asTrimmedString((entry as Record<string, unknown>).path);
          })
          .filter((entry) => entry.length > 0)
      : [];
    if (files.length === 1)
      return tr("zl12.tools.readOne", "Read {name}", { name: fileBase(files[0]) });
    if (files.length > 1) {
      return tr("zl12.tools.readFilesList", "Read files: {list}", {
        list: truncateLabel(summarizeList(files.map((path) => fileBase(path))), 52),
      });
    }
    const patterns = asTrimmedStringArray(res.includePatterns);
    if (patterns.length > 0) {
      return tr("zl12.tools.readFilesList", "Read files: {list}", {
        list: truncateLabel(summarizeList(patterns), 52),
      });
    }
    return tr("zl12.tools.readFiles", "Read files");
  }
  if (tc === "grep") {
    const pattern = asTrimmedString(res.pattern);
    return pattern
      ? tr("zl12.tools.searchedInFilesPattern", "Searched in files: {pattern}", {
          pattern: truncateLabel(pattern, 52),
        })
      : `${friendlyPastVerb(tc)}${detailSuffix(res, tc)}`;
  }
  if (tc === "search_files") {
    const query = asTrimmedString(res.query) || asTrimmedString(res.pattern);
    return query
      ? tr("zl12.tools.searchedFilesQuery", "Searched files: {query}", {
          query: truncateLabel(query, 52),
        })
      : `${friendlyPastVerb(tc)}${detailSuffix(res, tc)}`;
  }

  return `${friendlyPastVerb(tc)}${detailSuffix(res, tc)}`;
}

/** Lane row when a parallel tool lane finishes */
export function friendlyToolLaneCompletedLabel(
  toolName: string | undefined,
  failed: boolean,
): string {
  const t = (toolName || "").trim();
  if (!t)
    return failed ? tr("zl12.tools.stepFailed", "Step failed") : tr("zl12.tools.done", "Done");
  if (failed) {
    if (isBrowserToolName(t)) return tr("zl12.tools.browserActionFailed", "Browser action failed");
    switch (t) {
      case "web_fetch":
      case "http_request":
        return tr("zl12.tools.fetchFailed", "Fetch failed");
      case "web_search":
        return tr("zl12.tools.searchFailed", "Search failed");
      case "skill":
      case "use_skill":
      case "run_skill":
        return tr("zl12.tools.skillReadFailed", "Skill read failed");
      default:
        return tr("zl12.tools.labelFailed", "{label} failed", {
          label: friendlyToolRunningLabel(t),
        });
    }
  }
  if (isSkillToolName(t)) return tr("zl12.tools.readSkillLabel", "Read skill");
  if (isBrowserToolName(t)) return friendlyBrowserCompletedLabel(t);
  switch (t) {
    case "web_fetch":
    case "http_request":
      return tr("zl12.tools.fetchedPage", "Fetched page");
    case "web_search":
      return tr("zl12.tools.searchedWeb", "Searched web");
    case "grep":
    case "search_files":
      return tr("zl12.tools.searchComplete", "Search complete");
    default:
      return `${friendlyPastVerb(t)}`;
  }
}

function friendlyPastVerb(tool: string): string {
  if (isBrowserToolName(tool)) return friendlyBrowserCompletedLabel(tool);
  if (isSkillToolName(tool)) return tr("zl12.tools.readSkillLabel", "Read skill");
  if (/(?:^|_)send_draft$/.test(tool)) return tr("zl12.tools.savedEmailDraft", "Saved email draft");
  if (/(?:^|_)send_(?:email|mail)$/.test(tool)) return tr("zl12.tools.sentEmail", "Sent email");
  if (/(?:^|_)send_(?:message|dm)$/.test(tool)) return tr("zl12.tools.sentMessage", "Sent message");
  if (/(?:^|_)(?:create|schedule)_event$/.test(tool))
    return tr("zl12.tools.createdCalendarEventPast", "Created calendar event");
  if (/(?:^|_)update_(?:record|row|issue|task)$/.test(tool))
    return tr("zl12.tools.updatedRecordPast", "Updated record");
  if (/(?:^|_)create_(?:record|row|issue|task)$/.test(tool))
    return tr("zl12.tools.createdRecordPast", "Created record");
  switch (tool) {
    case "web_fetch":
    case "http_request":
      return tr("zl12.tools.fetchedPage", "Fetched page");
    case "web_search":
      return tr("zl12.tools.searchedWeb", "Searched web");
    case "grep":
      return tr("zl12.tools.searchedInFilesPast", "Searched in files");
    case "search_files":
      return tr("zl12.tools.searchedFilesPast", "Searched files");
    case "read_file":
      return tr("zl12.tools.readFile", "Read file");
    case "read_files":
      return tr("zl12.tools.readFiles", "Read files");
    case "run_command":
      return tr("zl12.tools.ranCommand", "Ran command");
    case "write_file":
      return tr("zl12.tools.wroteFile", "Wrote file");
    case "edit_file":
      return tr("zl12.tools.editedFile", "Edited file");
    case "glob":
      return tr("zl12.tools.matchedFiles", "Matched files");
    case "task_history":
      return tr("zl12.tools.loadedTaskHistory", "Loaded task history");
    case "task_get":
      return tr("zl12.tools.recalledTaskPast", "Recalled task");
    case "tool_result_read":
      return tr("zl12.tools.readMoreResultPast", "Read more of a result");
    default:
      return tr("zl12.tools.toolDone", "{tool} done", {
        tool: tool.replace(/_/g, " "),
      });
  }
}

function detailSuffix(res: Record<string, unknown>, tool: string): string {
  if (typeof res.path === "string" && res.path.trim()) {
    const base = fileBase(res.path);
    return tr("zl12.tools.detailPath", " — {path}", {
      path: truncateLabel(base, 48),
    });
  }
  if (Array.isArray(res.matches) && res.matches.length > 0) {
    return tr("zl12.tools.detailMatches", " — {count} match{suffix}", {
      count: res.matches.length,
      suffix: res.matches.length === 1 ? "" : "es",
    });
  }
  if (Array.isArray(res.files) && res.files.length > 0) {
    return tr("zl12.tools.detailFiles", " — {count} file{suffix}", {
      count: res.files.length,
      suffix: res.files.length === 1 ? "" : "s",
    });
  }
  if (res.content && typeof res.content === "string") {
    const lines = res.content.split("\n").length;
    return tr("zl12.tools.detailLines", " — {count} lines", { count: lines });
  }
  if (tool === "run_command" && typeof res.exitCode === "number") {
    return res.exitCode === 0
      ? ""
      : tr("zl12.tools.detailExit", " (exit {code})", { code: res.exitCode });
  }
  return "";
}
