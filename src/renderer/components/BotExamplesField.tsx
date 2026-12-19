import { useState } from "react";
import { FileUp, LoaderCircle, Plus, X } from "lucide-react";
import { useI18n } from "../i18n";
import {
  BOT_EXAMPLES_MAX,
  BOT_EXAMPLES_SUGGESTED,
  BOT_EXAMPLE_MAX_NOTE_LENGTH,
  BOT_EXAMPLE_MAX_TEXT_LENGTH,
  BOT_EXAMPLE_MAX_TITLE_LENGTH,
  type BotExampleDraft,
} from "../../shared/bot-examples";
import "./bot-examples-field.css";

let draftCounter = 0;
/** A local id for a new example; the store swaps it for a permanent one when saved. */
export function newBotExampleDraftId(): string {
  draftCounter += 1;
  return `new-${Date.now().toString(36)}-${draftCounter}`;
}

/** Drafts worth saving: those with text. */
export function savableBotExamples(examples: readonly BotExampleDraft[]): BotExampleDraft[] {
  return examples.filter((example) => example.text.trim().length > 0);
}

export interface BotExamplesFieldProps {
  examples: BotExampleDraft[];
  onChange: (examples: BotExampleDraft[]) => void;
  disabled?: boolean;
}

/** "Examples to match": finished work the bot's tasks should look like. */
export function BotExamplesField({ examples, onChange, disabled = false }: BotExamplesFieldProps) {
  const { t } = useI18n();
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const full = examples.length >= BOT_EXAMPLES_MAX;
  const canImport = typeof window.electronAPI?.importBotExample === "function";

  const update = (index: number, patch: Partial<BotExampleDraft>) =>
    onChange(examples.map((example, i) => (i === index ? { ...example, ...patch } : example)));

  const add = (draft: Omit<BotExampleDraft, "id">) => {
    if (full) return;
    onChange([...examples, { ...draft, id: newBotExampleDraftId() }]);
  };

  const importFile = async () => {
    if (full || importing || !canImport) return;
    setImporting(true);
    setNotice(null);
    try {
      const result = await window.electronAPI.importBotExample();
      if (result.error) setNotice(result.error);
      else if (result.draft) {
        add(result.draft);
        if (result.truncated) {
          setNotice(
            t("zl8.botexamples.truncated", "Only the first {count} characters were kept.", {
              count: BOT_EXAMPLE_MAX_TEXT_LENGTH.toLocaleString(),
            }),
          );
        }
      }
    } catch (cause) {
      setNotice(
        cause instanceof Error
          ? cause.message
          : t("zl8.botexamples.importFailed", "The file could not be imported."),
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bot-form-field bot-examples-field">
      <span id="bot-examples-label">
        {t("zl8.botexamples.label", "Examples to match")}{" "}
        <small>{t("zl8.botexamples.optional", "optional")}</small>
      </span>
      <small className="bot-form-hint">
        {t(
          "zl8.botexamples.hint",
          "Add about {count} pieces of finished work you want it to match. It copies their structure, tone and length, not their facts.",
          { count: BOT_EXAMPLES_SUGGESTED },
        )}
      </small>
      {examples.length > 0 ? (
        <ol className="bot-examples-list" aria-labelledby="bot-examples-label">
          {examples.map((example, index) => (
            <li key={example.id ?? index} className="bot-example-card">
              <div className="bot-example-card-header">
                <input
                  className="bot-example-title"
                  aria-label={t("zl8.botexamples.titleAria", "Example {index} title", {
                    index: index + 1,
                  })}
                  value={example.title}
                  onChange={(event) => update(index, { title: event.target.value })}
                  placeholder={t("zl8.botexamples.titlePlaceholder", "Example {index}", {
                    index: index + 1,
                  })}
                  maxLength={BOT_EXAMPLE_MAX_TITLE_LENGTH}
                  disabled={disabled}
                />
                <button
                  type="button"
                  className="bot-example-remove"
                  onClick={() => onChange(examples.filter((_, i) => i !== index))}
                  aria-label={t("zl8.botexamples.removeAria", "Remove example {index}", {
                    index: index + 1,
                  })}
                  disabled={disabled}
                >
                  <X size={14} />
                </button>
              </div>
              <textarea
                className="bot-example-text"
                aria-label={t("zl8.botexamples.textAria", "Example {index} text", {
                  index: index + 1,
                })}
                value={example.text}
                onChange={(event) => update(index, { text: event.target.value })}
                placeholder={t(
                  "zl8.botexamples.textPlaceholder",
                  "Paste a finished piece of work: a report, an email, a summary.",
                )}
                maxLength={BOT_EXAMPLE_MAX_TEXT_LENGTH}
                rows={5}
                disabled={disabled}
              />
              <input
                className="bot-example-note"
                aria-label={t("zl8.botexamples.noteAria", "What to take from example {index}", {
                  index: index + 1,
                })}
                value={example.note ?? ""}
                onChange={(event) => update(index, { note: event.target.value })}
                placeholder={t(
                  "zl8.botexamples.notePlaceholder",
                  "What to take from it (optional), like the short headline",
                )}
                maxLength={BOT_EXAMPLE_MAX_NOTE_LENGTH}
                disabled={disabled}
              />
              {example.sourceName ? (
                <small className="bot-form-hint">
                  {t("zl8.botexamples.fromSource", "From {source}", { source: example.sourceName })}
                </small>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      <div className="bot-examples-actions">
        <button
          type="button"
          className="bot-form-secondary"
          onClick={() => add({ title: "", text: "" })}
          disabled={disabled || full}
        >
          <Plus size={14} />
          {t("zl8.botexamples.paste", "Paste an example")}
        </button>
        {canImport ? (
          <button
            type="button"
            className="bot-form-secondary"
            onClick={() => void importFile()}
            disabled={disabled || full || importing}
          >
            {importing ? <LoaderCircle className="spinning" size={14} /> : <FileUp size={14} />}
            {t("zl8.botexamples.import", "Import from file")}
          </button>
        ) : null}
        {full ? (
          <small className="bot-form-hint">
            {t("zl8.botexamples.max", "Up to {count} examples.", { count: BOT_EXAMPLES_MAX })}
          </small>
        ) : null}
      </div>
      {notice ? (
        <small className="bot-form-hint bot-examples-notice" role="status">
          {notice}
        </small>
      ) : null}
    </div>
  );
}
