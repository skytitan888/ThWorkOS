import type { MouseEvent } from "react";
import type { ImagePin } from "../../../shared/image-versions";
import { useI18n } from "../../i18n";

type ImagePinLayerProps = {
  /** Where the image sits in the stage, in pixels. */
  box: { left: number; top: number; width: number; height: number };
  pins: readonly ImagePin[];
  activePinId: string | null;
  canAdd: boolean;
  onAdd: (x: number, y: number) => void;
  onSelect: (id: string) => void;
};

function pinStyle(pin: ImagePin) {
  return { left: `${pin.x * 100}%`, top: `${pin.y * 100}%` };
}

/** Numbered pins over the image; a click on the image adds one there. */
export function ImagePinLayer({
  box,
  pins,
  activePinId,
  canAdd,
  onAdd,
  onSelect,
}: ImagePinLayerProps) {
  const { t } = useI18n();
  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (!canAdd) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    onAdd(
      Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    );
  };
  return (
    <div
      className={`image-pin-layer${canAdd ? " can-add" : ""}`}
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
      onClick={handleClick}
      aria-label={t("zl8.imagepinlayer.pinHint", "Click the image to pin a comment")}
    >
      {pins.map((pin, index) => (
        <button
          key={pin.id}
          type="button"
          className={`image-pin${pin.id === activePinId ? " active" : ""}`}
          style={pinStyle(pin)}
          aria-label={t("zl8.imagepinlayer.commentAria", "Comment {index}", { index: index + 1 })}
          title={
            pin.text || t("zl8.imagepinlayer.comment", "Comment {index}", { index: index + 1 })
          }
          onClick={(event) => {
            event.stopPropagation();
            onSelect(pin.id);
          }}
        >
          {index + 1}
        </button>
      ))}
    </div>
  );
}
