import { WebhookChannelSettings, type WebhookChannelField } from "./WebhookChannelSettings";
import { tr } from "../i18n";

export function WhatsAppCloudSettings({
  onStatusChange,
}: {
  onStatusChange?: (connected: boolean) => void;
}) {
  const FIELDS: WebhookChannelField[] = [
    {
      key: "whatsappCloudPhoneNumberId",
      configKey: "phoneNumberId",
      label: tr("zl8.whatsappcloud.phoneNumberId", "Phone Number ID"),
      placeholder: "123456789012345",
      hint: tr(
        "zl8.whatsappcloud.phoneNumberIdHint",
        "WhatsApp Manager > API Setup. This is the numeric ID, not the phone number.",
      ),
      required: true,
    },
    {
      key: "whatsappCloudAccessToken",
      configKey: "accessToken",
      label: tr("zl8.whatsappcloud.accessToken", "Access Token"),
      type: "password",
      hint: tr(
        "zl8.whatsappcloud.accessTokenHint",
        "Use a system-user token; temporary tokens from API Setup expire after 24 hours.",
      ),
      required: true,
    },
    {
      key: "whatsappCloudAppSecret",
      configKey: "appSecret",
      label: tr("zl8.whatsappcloud.appSecret", "App Secret"),
      type: "password",
      hint: tr(
        "zl8.whatsappcloud.appSecretHint",
        "Meta app > Settings > Basic. Used to verify every webhook signature.",
      ),
      required: true,
    },
    {
      key: "whatsappCloudVerifyToken",
      configKey: "verifyToken",
      label: tr("zl8.whatsappcloud.verifyToken", "Webhook Verify Token"),
      type: "password",
      hint: tr(
        "zl8.whatsappcloud.verifyTokenHint",
        "Any random string of 8+ characters; enter the same value in the Meta webhook setup.",
      ),
      required: true,
    },
    {
      key: "whatsappCloudFallbackTemplateName",
      configKey: "fallbackTemplateName",
      label: tr("zl8.whatsappcloud.fallbackTemplateName", "Fallback Template Name"),
      placeholder: "follow_up_available",
      hint: tr(
        "zl8.whatsappcloud.fallbackTemplateNameHint",
        "Approved template sent (at most once a day per contact) when a contact has not messaged in the last 24 hours. The reply itself is held and delivered as soon as they write back. Without a template, such replies fail with an explanation.",
      ),
    },
    {
      key: "whatsappCloudFallbackTemplateLanguage",
      configKey: "fallbackTemplateLanguage",
      label: tr("zl8.whatsappcloud.fallbackTemplateLanguage", "Fallback Template Language"),
      placeholder: "en_US",
    },
    {
      key: "webhookPort",
      configKey: "webhookPort",
      label: tr("zl8.whatsappcloud.webhookPort", "Webhook Port"),
      type: "number",
      defaultValue: "3982",
    },
    {
      key: "webhookPath",
      configKey: "webhookPath",
      label: tr("zl8.whatsappcloud.webhookPath", "Webhook Path"),
      defaultValue: "/whatsapp-cloud/webhook",
    },
  ];

  return (
    <WebhookChannelSettings
      channelType="whatsapp_cloud"
      title="WhatsApp Business"
      defaultName="WhatsApp Business"
      description={
        <>
          {tr(
            "zl8.whatsappcloud.descA",
            "Connects a WhatsApp Business number through Meta's Cloud API. This is separate from the personal WhatsApp channel. Meta must reach the webhook over public HTTPS, so expose the port below with a tunnel or reverse proxy, then subscribe the app to the ",
          )}
          <code>messages</code> {tr("zl8.whatsappcloud.descB", "webhook field.")}
        </>
      }
      fields={FIELDS}
      endpointHint={(config) => (
        <>
          {tr("zl8.whatsappcloud.endpointA", "Local webhook: port {port}, path ", {
            port: String(config.webhookPort ?? 3982),
          })}
          <code>{String(config.webhookPath ?? "/whatsapp-cloud/webhook")}</code>.{" "}
          {tr(
            "zl8.whatsappcloud.endpointB",
            "Set the Meta callback URL to your public HTTPS address plus this path.",
          )}
        </>
      )}
      onStatusChange={onStatusChange}
    />
  );
}
