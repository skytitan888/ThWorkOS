import { useI18n } from "../../i18n";
import { useTasteProfile } from "../../hooks/useTasteProfile";
import { TasteEditor } from "../taste/TasteEditor";

/** Settings > Personality > Taste: what design work should look like for this user. */
export function PersonalityTasteTab() {
  const { t } = useI18n();
  const taste = useTasteProfile();
  return (
    <div className="personality-taste-tab settings-section">
      <h3>{t("zl8.personalitytaste.title", "Taste")}</h3>
      <p className="settings-description">
        {t(
          "zl8.personalitytaste.desc",
          "What you make and the looks you like. Interfaces, slides, images and video follow this so the first version already looks like something you'd pick.",
        )}
      </p>
      {!taste.available ? (
        <p className="settings-description">
          {t("zl8.personalitytaste.desktopOnly", "Taste is only available in the desktop app.")}
        </p>
      ) : taste.loading ? (
        <div className="settings-loading">
          {t("zl8.personalitytaste.loading", "Loading your taste...")}
        </div>
      ) : (
        <TasteEditor taste={taste} variant="settings" />
      )}
    </div>
  );
}
