/**
 * The single source for the bot mark.
 * Renders a minimal robot glyph as an inline SVG to avoid pulling in
 * the full @phosphor-icons/react package (4,500+ files in node_modules).
 */

export type BotGlyphWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";

export interface BotGlyphProps {
  size?: string | number;
  /** `duotone` for avatars and cards, `regular` for inline menu rows. */
  weight?: BotGlyphWeight;
  className?: string;
  "aria-label"?: string;
  /**
   * Accepted and ignored so this can stand in for a lucide icon in the twin
   * icon registry, whose call sites pass a stroke width.
   */
  strokeWidth?: string | number;
}

export function BotGlyph({
  size = 16,
  weight = "duotone",
  className,
  "aria-label": ariaLabel,
}: BotGlyphProps) {
  const s = typeof size === "number" ? size : 16;
  // "duotone" uses a filled head + stroke body; "regular" and others use all-stroke.
  const filled = weight === "duotone" || weight === "fill" || weight === "bold";
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      {/* Head */}
      <rect
        x="5"
        y="7"
        width="14"
        height="10"
        rx="2"
        fill={filled ? "currentColor" : "none"}
        opacity={filled ? "0.15" : "1"}
      />
      {/* Eyes */}
      <circle cx="9.5" cy="12" r="1" fill="currentColor" />
      <circle cx="14.5" cy="12" r="1" fill="currentColor" />
      {/* Antenna */}
      <line x1="12" y1="7" x2="12" y2="4" />
      <circle cx="12" cy="3" r="1" fill="currentColor" />
      {/* Body */}
      <rect
        x="8"
        y="19"
        width="8"
        height="2"
        rx="1"
        fill={filled ? "currentColor" : "none"}
        opacity={filled ? "0.3" : "1"}
      />
    </svg>
  );
}
