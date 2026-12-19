import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Italic,
  PaintBucket,
  Type,
} from "lucide-react";
import {
  CLEAR_SPREADSHEET_FORMAT,
  GENERAL_NUMBER_FORMAT,
  SPREADSHEET_NUMBER_FORMATS,
  type SpreadsheetCellFormat,
  type SpreadsheetHorizontalAlignment,
} from "../../../shared/spreadsheet-format";
import "./spreadsheet-format-bar.css";
import { useI18n } from "../../i18n";

type SpreadsheetFormatBarProps = {
  disabled: boolean;
  /** Whether every selected cell is bold / italic. */
  bold: boolean;
  italic: boolean;
  /** The first selected cell's alignment, number format and colours. */
  alignment?: string;
  numFmt?: string;
  fontColor?: string;
  backgroundColor?: string;
  onApply: (format: SpreadsheetCellFormat) => void;
};

const ALIGNMENTS: Array<{
  value: SpreadsheetHorizontalAlignment;
  label: string;
  Icon: typeof AlignLeft;
}> = [
  { value: "left", label: "Align left", Icon: AlignLeft },
  { value: "center", label: "Align center", Icon: AlignCenter },
  { value: "right", label: "Align right", Icon: AlignRight },
];

/** Bold, italic, colours, alignment and number format for the selected cells. */
export function SpreadsheetFormatBar({
  disabled,
  bold,
  italic,
  alignment,
  numFmt,
  fontColor,
  backgroundColor,
  onApply,
}: SpreadsheetFormatBarProps) {
  const { t } = useI18n();
  const alignLabels: Record<string, string> = {
    left: t("zl7.sformat.alignLeft", "Align left"),
    center: t("zl7.sformat.alignCenter", "Align center"),
    right: t("zl7.sformat.alignRight", "Align right"),
  };
  const knownFormat = SPREADSHEET_NUMBER_FORMATS.some((choice) => choice.numFmt === numFmt);
  return (
    <div
      className="spreadsheet-format-bar"
      role="toolbar"
      aria-label={t("zl7.sformat.toolbarAria", "Cell formatting")}
    >
      <button
        type="button"
        className={`spreadsheet-format-btn${bold ? " active" : ""}`}
        aria-pressed={bold}
        aria-label={t("zl7.sformat.boldAria", "Bold")}
        title={t("zl7.sformat.boldTitle", "Bold (⌘B)")}
        disabled={disabled}
        onClick={() => onApply({ bold: !bold })}
      >
        <Bold size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`spreadsheet-format-btn${italic ? " active" : ""}`}
        aria-pressed={italic}
        aria-label={t("zl7.sformat.italicAria", "Italic")}
        title={t("zl7.sformat.italicTitle", "Italic (⌘I)")}
        disabled={disabled}
        onClick={() => onApply({ italic: !italic })}
      >
        <Italic size={15} aria-hidden="true" />
      </button>
      <label
        className="spreadsheet-format-color"
        title={t("zl7.sformat.textColour", "Text colour")}
        aria-disabled={disabled || undefined}
      >
        <Type size={15} aria-hidden="true" />
        <input
          type="color"
          aria-label={t("zl7.sformat.textColour", "Text colour")}
          disabled={disabled}
          value={fontColor || "#111827"}
          onChange={(event) => onApply({ fontColor: event.target.value })}
        />
      </label>
      <label
        className="spreadsheet-format-color"
        title={t("zl7.sformat.fillColour", "Fill colour")}
        aria-disabled={disabled || undefined}
      >
        <PaintBucket size={15} aria-hidden="true" />
        <input
          type="color"
          aria-label={t("zl7.sformat.fillColour", "Fill colour")}
          disabled={disabled}
          value={backgroundColor || "#ffffff"}
          onChange={(event) => onApply({ backgroundColor: event.target.value })}
        />
      </label>
      <span className="spreadsheet-format-divider" aria-hidden="true" />
      {ALIGNMENTS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          className={`spreadsheet-format-btn${alignment === value ? " active" : ""}`}
          aria-pressed={alignment === value}
          aria-label={alignLabels[value] ?? label}
          title={alignLabels[value] ?? label}
          disabled={disabled}
          onClick={() => onApply({ horizontalAlignment: alignment === value ? null : value })}
        >
          <Icon size={15} aria-hidden="true" />
        </button>
      ))}
      <span className="spreadsheet-format-divider" aria-hidden="true" />
      <select
        className="spreadsheet-format-number"
        aria-label={t("zl7.sformat.numFormatAria", "Number format")}
        disabled={disabled}
        value={knownFormat ? numFmt : numFmt ? "custom" : GENERAL_NUMBER_FORMAT}
        onChange={(event) => {
          if (event.target.value !== "custom") onApply({ numFmt: event.target.value });
        }}
      >
        {SPREADSHEET_NUMBER_FORMATS.map((choice) => (
          <option key={choice.numFmt} value={choice.numFmt}>
            {choice.label}
          </option>
        ))}
        {!knownFormat && numFmt && (
          <option value="custom">{t("zl7.sformat.custom", "Custom ({numFmt})", { numFmt })}</option>
        )}
      </select>
      <button
        type="button"
        className="spreadsheet-format-btn"
        aria-label={t("zl7.sformat.clear", "Clear formatting")}
        title={t("zl7.sformat.clear", "Clear formatting")}
        disabled={disabled}
        onClick={() => onApply(CLEAR_SPREADSHEET_FORMAT)}
      >
        <Eraser size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
