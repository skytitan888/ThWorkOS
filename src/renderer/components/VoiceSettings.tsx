import { useState, useEffect, useRef, useCallback } from "react";
import {
  type VoiceSettings as VoiceSettingsType,
  type VoiceProvider,
  type VoiceInputMode,
  type VoiceResponseMode,
  type VoiceState,
  type VoiceCapabilities,
  type ElevenLabsVoice,
  AZURE_OPENAI_VOICES,
  VOICE_LANGUAGES,
  DEFAULT_VOICE_SETTINGS,
} from "../../shared/types";
import { useI18n } from "../i18n";
import { MicrophonePicker } from "./MicrophonePicker/MicrophonePicker";
import {
  OPENAI_SPEECH_MAX_RATE,
  OPENAI_SPEECH_VOICES,
  resolveOpenAISpeechVoice,
} from "../../shared/openai-voices";
import { VOCABULARY_MAX_ENTRIES } from "../../shared/dictation-vocabulary";
import { VocabularyField } from "./VoiceSettings/VocabularyField";
import { LiveSessionSettings } from "./VoiceSettings/LiveSessionSettings";

// Audio playback helper for renderer process
async function playAudioData(audioData: Uint8Array, volume: number): Promise<void> {
  const audioContext = new AudioContext();
  const arrayBuffer = new Uint8Array(audioData).buffer;

  try {
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    const gainNode = audioContext.createGain();
    gainNode.gain.value = volume / 100;
    gainNode.connect(audioContext.destination);

    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gainNode);

    return new Promise((resolve) => {
      source.onended = () => {
        audioContext.close();
        resolve();
      };
      source.start(0);
    });
  } catch (error) {
    audioContext.close();
    throw error;
  }
}

interface VoiceSettingsProps {
  onStateChange?: (state: VoiceState) => void;
}

export function createVoiceSettingsAutosave(
  save: (patch: Partial<VoiceSettingsType>) => Promise<VoiceSettingsType>,
  onSaved: (settings: VoiceSettingsType) => void,
  delayMs = 500,
  onError?: (error: unknown) => void,
) {
  let pending: Partial<VoiceSettingsType> = {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  let disposed = false;
  let saveChain = Promise.resolve();
  const flush = async () => {
    if (timer) clearTimeout(timer);
    timer = null;
    saveChain = saveChain.then(async () => {
      const patch = pending;
      if (Object.keys(patch).length === 0) return;
      pending = {};
      const startedAt = generation;
      try {
        const updated = await save(patch);
        if (!disposed && startedAt === generation && Object.keys(pending).length === 0) {
          onSaved(updated);
        }
      } catch (error) {
        onError?.(error);
        if (!disposed) pending = { ...patch, ...pending };
      }
    });
    await saveChain;
  };
  return {
    queue(patch: Partial<VoiceSettingsType>) {
      disposed = false;
      pending = { ...pending, ...patch };
      generation += 1;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    saveNow(patch: Partial<VoiceSettingsType>) {
      disposed = false;
      pending = { ...pending, ...patch };
      generation += 1;
      return flush();
    },
    dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
      timer = null;
      void flush();
    },
  };
}

export function VoiceSettings({ onStateChange }: VoiceSettingsProps) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<VoiceSettingsType>(DEFAULT_VOICE_SETTINGS);
  const [voiceState, setVoiceState] = useState<VoiceState>({
    isActive: false,
    isListening: false,
    isSpeaking: false,
    isProcessing: false,
    audioLevel: 0,
  });
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [elevenLabsKeyPending, setElevenLabsKeyPending] = useState(false);
  const [elevenLabsCatalog, setElevenLabsCatalog] = useState<{
    apiKey: string;
    voices: ElevenLabsVoice[];
  } | null>(null);

  // Test connection states
  const [testingElevenLabs, setTestingElevenLabs] = useState(false);
  const [elevenLabsTestResult, setElevenLabsTestResult] = useState<{
    apiKey: string;
    success: boolean;
    message: string;
  } | null>(null);
  const [testingOpenAI, setTestingOpenAI] = useState(false);
  const [openAITestResult, setOpenAITestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [testingAzure, setTestingAzure] = useState(false);
  const [azureTestResult, setAzureTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Test speech state
  const [testingSpeech, setTestingSpeech] = useState(false);

  // Debounce ref for text input saves to prevent race conditions
  const autosaveRef = useRef<ReturnType<typeof createVoiceSettingsAutosave> | null>(null);
  if (!autosaveRef.current) {
    autosaveRef.current = createVoiceSettingsAutosave(
      async (patch) => {
        setSaving(true);
        setSaveFailed(false);
        try {
          return await window.electronAPI.saveVoiceSettings(patch);
        } finally {
          setSaving(false);
        }
      },
      (updated) => {
        setSettings(updated);
        setElevenLabsKeyPending(false);
      },
      500,
      (error) => {
        setSaveFailed(true);
        console.error("Failed to save voice settings:", error);
      },
    );
  }

  const elevenLabsApiKey = settings.elevenLabsApiKey || "";
  const canLoadElevenLabs = Boolean(elevenLabsApiKey) && !elevenLabsKeyPending;
  const elevenLabsVoices =
    canLoadElevenLabs && elevenLabsCatalog?.apiKey === elevenLabsApiKey
      ? elevenLabsCatalog.voices
      : null;

  useEffect(() => {
    setElevenLabsCatalog(null);
    if (!canLoadElevenLabs || settings.ttsProvider !== "elevenlabs") return;
    let cancelled = false;

    const loadVoices = async () => {
      let voices: ElevenLabsVoice[] = [];
      try {
        // The host reads the persisted key, so wait for autosave to acknowledge it.
        voices = await window.electronAPI.getElevenLabsVoices();
      } catch (error) {
        if (!cancelled) console.error("Failed to load ElevenLabs voices:", error);
      }
      if (!cancelled) setElevenLabsCatalog({ apiKey: elevenLabsApiKey, voices });
    };

    void loadVoices();
    return () => {
      cancelled = true;
    };
  }, [canLoadElevenLabs, elevenLabsApiKey, settings.ttsProvider]);

  useEffect(() => {
    loadSettings();

    // Subscribe to voice events
    const unsubscribe = window.electronAPI.onVoiceEvent((event) => {
      if (event.type === "voice:state-changed") {
        const newState = event.data as VoiceState;
        setVoiceState(newState);
        onStateChange?.(newState);
      }
    });

    return () => {
      unsubscribe();
      // Settings panels unmount when switching tabs. Flush the last edit
      // before cancelling the debounce instead of silently dropping it.
      autosaveRef.current?.dispose();
    };
  }, [onStateChange]);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const [loaded, loadedCapabilities] = await Promise.all([
        window.electronAPI.getVoiceSettings(),
        window.electronAPI.getVoiceCapabilities(),
      ]);
      setSettings(loaded);
      setCapabilities(loadedCapabilities);
    } catch (error) {
      console.error("Failed to load voice settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async (newSettings: Partial<VoiceSettingsType>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
    await autosaveRef.current?.saveNow(newSettings);
  };

  // Debounced save for text inputs - prevents race conditions when typing
  const debouncedSave = useCallback((newSettings: Partial<VoiceSettingsType>) => {
    autosaveRef.current?.queue(newSettings);

    // Update local state immediately for responsive UI
    setSettings((prev) => ({ ...prev, ...newSettings }));
  }, []);

  const handleToggleEnabled = async () => {
    await saveSettings({ enabled: !settings.enabled });
  };

  const handleTTSProviderChange = async (provider: VoiceProvider) => {
    // When switching to Azure, also switch STT to Azure for consistency
    // When switching away from Azure, switch STT to OpenAI (most common)
    if (provider === "azure" && settings.sttProvider !== "azure") {
      await saveSettings({ ttsProvider: provider, sttProvider: "azure" });
    } else if (provider !== "azure" && settings.sttProvider === "azure") {
      await saveSettings({ ttsProvider: provider, sttProvider: "openai" });
    } else {
      await saveSettings({ ttsProvider: provider });
    }
  };

  const handleSTTProviderChange = async (provider: VoiceProvider) => {
    await saveSettings({ sttProvider: provider });
  };

  // Text input handlers use debounced save to prevent race conditions
  const handleElevenLabsApiKeyChange = (apiKey: string) => {
    setElevenLabsKeyPending(true);
    setElevenLabsTestResult(null);
    debouncedSave({ elevenLabsApiKey: apiKey });
  };

  const handleElevenLabsAgentsApiKeyChange = (apiKey: string) => {
    debouncedSave({ elevenLabsAgentsApiKey: apiKey });
  };

  const handleElevenLabsAgentIdChange = (agentId: string) => {
    debouncedSave({ elevenLabsAgentId: agentId });
  };

  const handleElevenLabsAgentPhoneNumberIdChange = (phoneNumberId: string) => {
    debouncedSave({ elevenLabsAgentPhoneNumberId: phoneNumberId });
  };

  const handleOpenAIApiKeyChange = (apiKey: string) => {
    debouncedSave({ openaiApiKey: apiKey });
  };

  const handleAzureEndpointChange = (endpoint: string) => {
    debouncedSave({ azureEndpoint: endpoint });
  };

  const handleAzureApiKeyChange = (apiKey: string) => {
    debouncedSave({ azureApiKey: apiKey });
  };

  const handleAzureTtsDeploymentChange = (deploymentName: string) => {
    debouncedSave({ azureTtsDeploymentName: deploymentName });
  };

  const handleAzureSttDeploymentChange = (deploymentName: string) => {
    debouncedSave({ azureSttDeploymentName: deploymentName });
  };

  const handleAzureVoiceChange = async (voice: string) => {
    await saveSettings({
      azureVoice: voice as "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer",
    });
  };

  const handleVoiceChange = async (voiceId: string) => {
    if (settings.ttsProvider === "elevenlabs") {
      await saveSettings({ elevenLabsVoiceId: voiceId });
    } else if (settings.ttsProvider === "openai") {
      await saveSettings({
        openaiVoice: resolveOpenAISpeechVoice(voiceId),
      });
    }
  };

  const handleInputModeChange = async (mode: VoiceInputMode) => {
    await saveSettings({ inputMode: mode });
  };

  const handleResponseModeChange = async (mode: VoiceResponseMode) => {
    await saveSettings({ responseMode: mode });
  };

  const handleVolumeChange = async (volume: number) => {
    await saveSettings({ volume });
  };

  const handleSpeechRateChange = async (rate: number) => {
    await saveSettings({ speechRate: rate });
  };

  const handleLanguageChange = async (language: string) => {
    await saveSettings({ language });
  };

  const handleTestElevenLabs = async () => {
    if (!canLoadElevenLabs) return;
    setTestingElevenLabs(true);
    setElevenLabsTestResult(null);
    try {
      const result = await window.electronAPI.testElevenLabsConnection();
      setElevenLabsTestResult({
        apiKey: elevenLabsApiKey,
        success: result.success,
        message: result.success
          ? t("zl4.voice.connectedFound", "Connected! Found {count} voices.", {
              count: result.voiceCount ?? 0,
            })
          : result.error || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } catch (error: Any) {
      setElevenLabsTestResult({
        apiKey: elevenLabsApiKey,
        success: false,
        message: error.message || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } finally {
      setTestingElevenLabs(false);
    }
  };

  const handleTestOpenAI = async () => {
    setTestingOpenAI(true);
    setOpenAITestResult(null);
    try {
      const result = await window.electronAPI.testOpenAIVoiceConnection();
      setOpenAITestResult({
        success: result.success,
        message: result.success
          ? t("zl4.voice.connected", "Connected!")
          : result.error || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } catch (error: Any) {
      setOpenAITestResult({
        success: false,
        message: error.message || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } finally {
      setTestingOpenAI(false);
    }
  };

  const handleTestAzure = async () => {
    setTestingAzure(true);
    setAzureTestResult(null);
    try {
      const result = await window.electronAPI.testAzureVoiceConnection();
      setAzureTestResult({
        success: result.success,
        message: result.success
          ? t("zl4.voice.connected", "Connected!")
          : result.error || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } catch (error: Any) {
      setAzureTestResult({
        success: false,
        message: error.message || t("zl4.voice.connectionFailed", "Connection failed"),
      });
    } finally {
      setTestingAzure(false);
    }
  };

  const handleTestSpeech = async () => {
    setTestingSpeech(true);
    try {
      const result = await window.electronAPI.voiceSpeak(
        t("zl4.voice.testUtterance", "Hello! This is a test of the text to speech system."),
      );
      if (result.success && result.audioData) {
        // Play audio in renderer process
        await playAudioData(result.audioData, settings.volume);
      } else if (!result.success) {
        console.error("Test speech failed:", result.error);
      }
    } catch (error) {
      console.error("Test speech failed:", error);
    } finally {
      await window.electronAPI.voiceStopSpeaking();
      setTestingSpeech(false);
    }
  };

  const handleStopSpeaking = async () => {
    await window.electronAPI.voiceStopSpeaking();
    setTestingSpeech(false);
  };

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.voice.loading", "Loading voice settings...")}
      </div>
    );
  }

  return (
    <div className="voice-settings">
      {saveFailed && (
        <div className="test-result error" role="alert">
          {t("intg.voice.saveFailed", "Could not save voice settings.")}
          <button
            type="button"
            className="button-secondary"
            onClick={() => void autosaveRef.current?.flush()}
            disabled={saving}
          >
            {t("settingsx.voice.retrySave", "Retry save")}
          </button>
        </div>
      )}

      {/* Enable/Disable */}
      <div className="settings-section">
        <div className="settings-header-row">
          <div>
            <h3>{t("settingsx.voice.title", "Voice Mode")}</h3>
            <p className="settings-description">
              {t(
                "settingsx.voice.desc",
                "Enable hands-free interaction with text-to-speech and speech-to-text.",
              )}
            </p>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={handleToggleEnabled}
              disabled={saving}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        {/* Status indicator */}
        {settings.enabled && (
          <div className={`voice-status ${voiceState.isActive ? "active" : "inactive"}`}>
            <span className="status-dot" />
            <span className="status-text">
              {voiceState.isSpeaking
                ? t("intg.voice.st.speaking", "Speaking...")
                : voiceState.isListening
                  ? t("intg.voice.st.listening", "Listening...")
                  : voiceState.isProcessing
                    ? t("intg.voice.st.processing", "Processing...")
                    : voiceState.isActive
                      ? t("intg.voice.st.ready", "Ready")
                      : t("intg.voice.st.inactive", "Inactive")}
            </span>
          </div>
        )}
      </div>

      {/* TTS Provider */}
      <div className="settings-section">
        <h4>{t("intg.voice.ttsProvider", "Text-to-Speech Provider")}</h4>
        <p className="settings-description">
          {t("settingsx.voice.ttsDesc", "Choose the voice synthesis provider.")}
        </p>
        <div className="llm-provider-tabs">
          <button
            className={`llm-provider-tab ${settings.ttsProvider === "elevenlabs" ? "active" : ""}`}
            onClick={() => handleTTSProviderChange("elevenlabs")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">ElevenLabs</span>
            {settings.elevenLabsApiKey && <span className="llm-provider-tab-status" />}
          </button>
          <button
            className={`llm-provider-tab ${settings.ttsProvider === "openai" ? "active" : ""}`}
            onClick={() => handleTTSProviderChange("openai")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">OpenAI</span>
            {settings.openaiApiKey && <span className="llm-provider-tab-status" />}
          </button>
          <button
            className={`llm-provider-tab ${settings.ttsProvider === "azure" ? "active" : ""}`}
            onClick={() => handleTTSProviderChange("azure")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">Azure OpenAI</span>
            {settings.azureApiKey && settings.azureEndpoint && (
              <span className="llm-provider-tab-status" />
            )}
          </button>
          <button
            className={`llm-provider-tab ${settings.ttsProvider === "local" ? "active" : ""}`}
            onClick={() => handleTTSProviderChange("local")}
            disabled={saving || !capabilities?.systemTts.available}
            title={capabilities?.systemTts.reason}
          >
            <span className="llm-provider-tab-label">{t("zl4.voice.systemTab", "System")}</span>
            {capabilities?.systemTts.available && <span className="llm-provider-tab-status" />}
          </button>
          <button
            className={`llm-provider-tab ${settings.ttsProvider === "local-model" ? "active" : ""}`}
            onClick={() => handleTTSProviderChange("local-model")}
            disabled={saving}
            title={t(
              "settingsx.voice.localModelHint",
              "Offline ONNX model (download required, ~50-200MB)",
            )}
          >
            <span className="llm-provider-tab-label">
              {t("settingsx.voice.localModel", "Local Model")}
            </span>
          </button>
        </div>
        {capabilities && !capabilities.systemTts.available && (
          <p className="settings-hint">{capabilities.systemTts.reason}</p>
        )}
      </div>

      {/* Local Model Configuration */}
      {(settings.ttsProvider === "local-model" || settings.sttProvider === "local-model") && (
        <div className="settings-section">
          <h4>{t("settingsx.voice.localModel", "Local Model")}</h4>
          <p className="settings-description">
            {t(
              "settingsx.voice.localModelDesc",
              "Use a local ONNX model for speech recognition and synthesis. No API key or internet required. Download the model on first use.",
            )}
          </p>
          <div className="settings-field">
            <label>{t("settingsx.voice.modelDownload", "Model download")}</label>
            <p className="settings-hint">
              {t(
                "settingsx.voice.localModelHint",
                "Offline ONNX model (download required, ~50-200MB)",
              )}
            </p>
            <button
              className="settings-action-btn"
              onClick={async () => {
                const result = await (
                  window as unknown as {
                    coworkHost?: {
                      invoke: (
                        channel: string,
                        modelId: string,
                      ) => Promise<{ success?: boolean; error?: string }>;
                    };
                  }
                ).coworkHost?.invoke("voice-model:download", "whisper-tiny");
                if (!result?.success) {
                  alert(
                    t("settingsx.voice.modelDownloadFailed", "Download failed") +
                      ": " +
                      (result?.error ?? "unknown"),
                  );
                }
              }}
            >
              {t("settingsx.voice.modelDownloadBtn", "Download Whisper Tiny (75MB)")}
            </button>
            <button
              className="settings-action-btn secondary"
              onClick={async () => {
                const result = await (
                  window as unknown as {
                    coworkHost?: {
                      invoke: (
                        channel: string,
                        modelId: string,
                      ) => Promise<{ success?: boolean; error?: string }>;
                    };
                  }
                ).coworkHost?.invoke("voice-model:delete", "whisper-tiny");
                if (result?.success) window.location.reload();
              }}
            >
              {t("settingsx.voice.modelDelete", "Delete downloaded model")}
            </button>
          </div>
        </div>
      )}
      {/* ElevenLabs Configuration */}
      {settings.ttsProvider === "elevenlabs" && (
        <div className="settings-section">
          <h4>{t("intg.voice.elevenLabsConfig", "ElevenLabs Configuration")}</h4>

          <div className="settings-field">
            <label>{t("zl4.voice.apiKey", "API Key")}</label>
            <div className="input-with-button">
              <input
                type="password"
                className="settings-input"
                placeholder={t(
                  "zl4.voice.elevenLabsKeyPlaceholder",
                  "Enter your ElevenLabs API key",
                )}
                value={elevenLabsApiKey}
                onChange={(e) => handleElevenLabsApiKeyChange(e.target.value)}
              />
              <button
                className="button-secondary"
                onClick={handleTestElevenLabs}
                disabled={testingElevenLabs || !canLoadElevenLabs}
              >
                {testingElevenLabs
                  ? t("zl4.voice.testing", "Testing...")
                  : t("zl4.voice.test", "Test")}
              </button>
            </div>
            <p className="settings-hint">
              {t("zl4.voice.getApiKeyFrom", "Get your API key from")}{" "}
              <a
                href="https://elevenlabs.io/app/settings/api-keys"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("zl4.voice.elevenLabsDashboard", "ElevenLabs Dashboard")}
              </a>
            </p>
            {canLoadElevenLabs && elevenLabsTestResult?.apiKey === elevenLabsApiKey && (
              <div className={`test-result ${elevenLabsTestResult.success ? "success" : "error"}`}>
                {elevenLabsTestResult.message}
              </div>
            )}
          </div>

          <div className="settings-field">
            <label>{t("zl4.voice.voice", "Voice")}</label>
            <select
              className="settings-select"
              value={settings.elevenLabsVoiceId || ""}
              onChange={(e) => handleVoiceChange(e.target.value)}
              disabled={!elevenLabsVoices?.length}
            >
              <option value="">
                {!elevenLabsApiKey
                  ? t("zl4.voice.enterKeyToLoad", "Enter API key to load voices")
                  : !canLoadElevenLabs
                    ? saveFailed
                      ? t("zl4.voice.saveKeyToLoad", "Save API key to load voices")
                      : t("zl4.voice.savingApiKey", "Saving API key...")
                    : !elevenLabsVoices
                      ? t("zl4.voice.loadingVoices", "Loading voices...")
                      : !elevenLabsVoices.length
                        ? t("zl4.voice.noVoices", "No voices available")
                        : t("zl4.voice.selectVoice", "Select a voice")}
              </option>
              {elevenLabsVoices?.map((voice) => (
                <option key={voice.voice_id} value={voice.voice_id}>
                  {voice.name}
                  {voice.category && ` (${voice.category})`}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Phone Calls Configuration (ElevenLabs Agents) */}
      <div className="settings-section">
        <h4>{t("intg.voice.phoneCalls", "Phone Calls (ElevenLabs Agents)")}</h4>
        <p className="settings-description">
          {t(
            "settingsx.voice.outboundDesc",
            "Configure outbound phone calls initiated by the agent. Calls require an ElevenLabs agent and an outbound phone number configured in your ElevenLabs account.",
          )}
        </p>

        <div className="settings-field">
          <label>{t("zl4.voice.agentsApiKey", "Agents API Key")}</label>
          <input
            type="password"
            className="settings-input"
            placeholder={t(
              "zl4.voice.agentsKeyPlaceholder",
              "Enter your ElevenLabs Agents API key",
            )}
            value={settings.elevenLabsAgentsApiKey || ""}
            onChange={(e) => handleElevenLabsAgentsApiKeyChange(e.target.value)}
          />
          <p className="settings-hint">
            {t("zl4.voice.agentsKeyHintA", "Recommended: create an API key scoped to ")}
            <code>agents-write</code>
            {t(
              "zl4.voice.agentsKeyHintB",
              " with a reasonable spend limit. If left blank, the app will fall back to the ElevenLabs API key from the TTS configuration (if set).",
            )}
          </p>
          <p className="settings-hint">
            {t("zl4.voice.getApiKeyFrom", "Get your API key from")}{" "}
            <a
              href="https://elevenlabs.io/app/settings/api-keys"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("zl4.voice.elevenLabsDashboard", "ElevenLabs Dashboard")}
            </a>
          </p>
        </div>

        <div className="settings-field">
          <label>{t("zl4.voice.agentId", "Agent ID")}</label>
          <input
            type="text"
            className="settings-input"
            placeholder="e.g., 7f3d6c2e-...."
            value={settings.elevenLabsAgentId || ""}
            onChange={(e) => handleElevenLabsAgentIdChange(e.target.value)}
          />
          <p className="settings-hint">
            {t(
              "zl4.voice.agentIdHint",
              "Used as the default agent for outbound calls. You can also pass an agent ID per call.",
            )}
          </p>
        </div>

        <div className="settings-field">
          <label>{t("zl4.voice.outboundPhoneId", "Outbound Phone Number ID")}</label>
          <input
            type="text"
            className="settings-input"
            placeholder="e.g., 2a1b3c4d-...."
            value={settings.elevenLabsAgentPhoneNumberId || ""}
            onChange={(e) => handleElevenLabsAgentPhoneNumberIdChange(e.target.value)}
          />
          <p className="settings-hint">
            {t(
              "zl4.voice.phoneNumberHint",
              "The outbound phone number ID associated with your agent. Phone numbers should be configured in ElevenLabs.",
            )}
          </p>
        </div>
      </div>

      {/* OpenAI Configuration - show when TTS or STT uses OpenAI */}
      {(settings.ttsProvider === "openai" || settings.sttProvider === "openai") && (
        <div className="settings-section">
          <h4>{t("intg.voice.openaiConfig", "OpenAI Configuration")}</h4>

          <div className="settings-field">
            <label>{t("zl4.voice.apiKey", "API Key")}</label>
            <div className="input-with-button">
              <input
                type="password"
                className="settings-input"
                placeholder={t("zl4.voice.openAiKeyPlaceholder", "Enter your OpenAI API key")}
                value={settings.openaiApiKey || ""}
                onChange={(e) => handleOpenAIApiKeyChange(e.target.value)}
              />
              <button
                className="button-secondary"
                onClick={handleTestOpenAI}
                disabled={testingOpenAI}
              >
                {testingOpenAI ? t("zl4.voice.testing", "Testing...") : t("zl4.voice.test", "Test")}
              </button>
            </div>
            <p className="settings-hint">
              {t("zl4.voice.requiredFor", "Required for")}{" "}
              {settings.ttsProvider === "openai" && settings.sttProvider === "openai"
                ? t("zl4.voice.ttsAndStt", "TTS and STT")
                : settings.ttsProvider === "openai"
                  ? t("zl4.voice.tts", "TTS")
                  : t("zl4.voice.sttWhisper", "STT")}
              .
            </p>
            {openAITestResult && (
              <div className={`test-result ${openAITestResult.success ? "success" : "error"}`}>
                {openAITestResult.message}
              </div>
            )}
          </div>

          {/* Voice selection only when using OpenAI for TTS */}
          {settings.ttsProvider === "openai" && (
            <div className="settings-field">
              <label>{t("zl4.voice.voice", "Voice")}</label>
              <div className="voice-grid">
                {OPENAI_SPEECH_VOICES.map((voice) => (
                  <button
                    key={voice.id}
                    className={`voice-option ${settings.openaiVoice === voice.id ? "selected" : ""}`}
                    onClick={() => handleVoiceChange(voice.id)}
                    title={voice.description}
                  >
                    <span className="voice-name">{voice.name}</span>
                    <span className="voice-description">{voice.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Azure OpenAI Configuration - show when TTS or STT uses Azure */}
      {(settings.ttsProvider === "azure" || settings.sttProvider === "azure") && (
        <div className="settings-section">
          <h4>{t("intg.voice.azureConfig", "Azure OpenAI Configuration")}</h4>

          <div className="settings-field">
            <label>{t("zl4.voice.endpointUrl", "Endpoint URL")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="https://your-resource.openai.azure.com"
              value={settings.azureEndpoint || ""}
              onChange={(e) => handleAzureEndpointChange(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "zl4.voice.azureEndpointHint",
                "Your Azure OpenAI resource endpoint (e.g., https://your-resource.openai.azure.com)",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("zl4.voice.apiKey", "API Key")}</label>
            <div className="input-with-button">
              <input
                type="password"
                className="settings-input"
                placeholder={t("zl4.voice.azureKeyPlaceholder", "Enter your Azure OpenAI API key")}
                value={settings.azureApiKey || ""}
                onChange={(e) => handleAzureApiKeyChange(e.target.value)}
              />
              <button
                className="button-secondary"
                onClick={handleTestAzure}
                disabled={testingAzure || !settings.azureApiKey || !settings.azureEndpoint}
              >
                {testingAzure ? t("zl4.voice.testing", "Testing...") : t("zl4.voice.test", "Test")}
              </button>
            </div>
            <p className="settings-hint">
              {t("zl4.voice.getApiKeyFromThe", "Get your API key from the")}{" "}
              <a href="https://portal.azure.com" target="_blank" rel="noopener noreferrer">
                {t("zl4.voice.azurePortal", "Azure Portal")}
              </a>{" "}
              {t("zl4.voice.azureKeysA", "under your OpenAI resource ")}?
              {t("zl4.voice.azureKeysB", "Keys and Endpoint.")}
            </p>
            {azureTestResult && (
              <div className={`test-result ${azureTestResult.success ? "success" : "error"}`}>
                {azureTestResult.message}
              </div>
            )}
          </div>

          {/* TTS Deployment Name - only show when using Azure for TTS */}
          {settings.ttsProvider === "azure" && (
            <div className="settings-field">
              <label>{t("zl4.voice.ttsDeployment", "TTS Deployment Name")}</label>
              <input
                type="text"
                className="settings-input"
                placeholder="e.g., tts-1"
                value={settings.azureTtsDeploymentName || ""}
                onChange={(e) => handleAzureTtsDeploymentChange(e.target.value)}
              />
              <p className="settings-hint">
                {t(
                  "zl4.voice.ttsDeploymentHint",
                  "The deployment name for your TTS model in Azure OpenAI.",
                )}
              </p>
            </div>
          )}

          {/* STT Deployment Name - only show when using Azure for STT */}
          {settings.sttProvider === "azure" && (
            <div className="settings-field">
              <label>{t("zl4.voice.sttDeployment", "STT (Whisper) Deployment Name")}</label>
              <input
                type="text"
                className="settings-input"
                placeholder="e.g., whisper-1"
                value={settings.azureSttDeploymentName || ""}
                onChange={(e) => handleAzureSttDeploymentChange(e.target.value)}
              />
              <p className="settings-hint">
                {t(
                  "zl4.voice.sttDeploymentHint",
                  "The deployment name for your Whisper model in Azure OpenAI.",
                )}
              </p>
            </div>
          )}

          {/* Voice selection - only when using Azure for TTS */}
          {settings.ttsProvider === "azure" && (
            <div className="settings-field">
              <label>{t("zl4.voice.voice", "Voice")}</label>
              <div className="voice-grid">
                {AZURE_OPENAI_VOICES.map((voice) => (
                  <button
                    key={voice.id}
                    className={`voice-option ${settings.azureVoice === voice.id ? "selected" : ""}`}
                    onClick={() => handleAzureVoiceChange(voice.id)}
                    title={voice.description}
                  >
                    <span className="voice-name">{voice.name}</span>
                    <span className="voice-description">{voice.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Speech-to-Text Provider */}
      <div className="settings-section">
        <h4>{t("intg.voice.sttProvider", "Speech-to-Text Provider")}</h4>
        <p className="settings-description">
          {t("settingsx.voice.sttDesc", "Choose the speech recognition provider.")}
        </p>
        <div className="llm-provider-tabs">
          <button
            className={`llm-provider-tab ${settings.sttProvider === "openai" ? "active" : ""}`}
            onClick={() => handleSTTProviderChange("openai")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">OpenAI</span>
            {settings.openaiApiKey && <span className="llm-provider-tab-status" />}
          </button>
          <button
            className={`llm-provider-tab ${settings.sttProvider === "azure" ? "active" : ""}`}
            onClick={() => handleSTTProviderChange("azure")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">Azure Whisper</span>
            {settings.azureApiKey && settings.azureEndpoint && (
              <span className="llm-provider-tab-status" />
            )}
          </button>
          <button
            className={`llm-provider-tab ${settings.sttProvider === "local" ? "active" : ""}`}
            onClick={() => handleSTTProviderChange("local")}
            disabled={saving || !capabilities?.systemStt.available}
            title={capabilities?.systemStt.reason}
          >
            <span className="llm-provider-tab-label">{t("zl4.voice.systemTab", "System")}</span>
            {capabilities?.systemStt.available && <span className="llm-provider-tab-status" />}
          </button>
          <button
            className={`llm-provider-tab ${settings.sttProvider === "local-model" ? "active" : ""}`}
            onClick={() => handleSTTProviderChange("local-model")}
            disabled={saving}
            title={t(
              "settingsx.voice.localModelHint",
              "Offline ONNX model (download required, ~50-200MB)",
            )}
          >
            <span className="llm-provider-tab-label">
              {t("settingsx.voice.localModel", "Local Model")}
            </span>
          </button>
        </div>
        {capabilities && !capabilities.systemStt.available && (
          <p className="settings-hint">{capabilities.systemStt.reason}</p>
        )}
      </div>

      {/* Microphone */}
      <div className="settings-section">
        <MicrophonePicker />
      </div>

      {/* Voice Input Mode */}
      <div className="settings-section">
        <h4>{t("intg.voice.inputMode", "Voice Input Mode")}</h4>
        <div className="llm-provider-tabs">
          <button
            className={`llm-provider-tab ${settings.inputMode === "push_to_talk" ? "active" : ""}`}
            onClick={() => handleInputModeChange("push_to_talk")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">
              {t("zl4.voice.pushToTalk", "Push to Talk")}
            </span>
          </button>
          <button
            className={`llm-provider-tab ${settings.inputMode === "voice_activity" ? "active" : ""}`}
            onClick={() => handleInputModeChange("voice_activity")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">
              {t("zl4.voice.voiceActivity", "Voice Activity")}
            </span>
          </button>
          <button
            className={`llm-provider-tab ${settings.inputMode === "disabled" ? "active" : ""}`}
            onClick={() => handleInputModeChange("disabled")}
            disabled={saving}
          >
            <span className="llm-provider-tab-label">
              {t("zl4.voice.inputDisabled", "Disabled")}
            </span>
          </button>
        </div>
        <p className="settings-hint">
          {settings.inputMode === "push_to_talk"
            ? `${t("zl4.voice.holdToSpeak", "Hold {key} to speak", { key: settings.pushToTalkKey })}`
            : settings.inputMode === "voice_activity"
              ? t("zl4.voice.autoDetects", "Automatically detects when you speak")
              : t("zl4.voice.inputDisabledMsg", "Voice input is disabled")}
        </p>
      </div>

      {/* Response Mode */}
      <div className="settings-section">
        <h4>{t("intg.voice.responseMode", "Response Mode")}</h4>
        <p className="settings-description">
          {t("settingsx.voice.speakAloud", "When should responses be spoken aloud?")}
        </p>
        <select
          className="settings-select"
          value={settings.responseMode}
          onChange={(e) => handleResponseModeChange(e.target.value as VoiceResponseMode)}
          disabled={saving}
        >
          <option value="auto">{t("zl4.voice.responseAuto", "Auto - All responses")}</option>
          <option value="smart">
            {t("zl4.voice.responseSmart", "Smart - Only important responses")}
          </option>
          <option value="manual">
            {t("zl4.voice.responseManual", "Manual - Only when requested")}
          </option>
        </select>
      </div>

      {/* Volume and Speech Rate */}
      <div className="settings-section">
        <h4>{t("intg.voice.voiceSettings", "Voice Settings")}</h4>

        <div className="settings-field">
          <label>{t("zl4.voice.volume", "Volume: {value}%", { value: settings.volume })}</label>
          <input
            type="range"
            min="0"
            max="100"
            value={settings.volume}
            onChange={(e) => handleVolumeChange(parseInt(e.target.value))}
            className="settings-slider"
          />
        </div>

        <div className="settings-field">
          <label>
            {t("zl4.voice.speechRate", "Speech Rate: {rate}x", { rate: settings.speechRate })}
          </label>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={settings.speechRate}
            onChange={(e) => handleSpeechRateChange(parseFloat(e.target.value))}
            className="settings-slider"
          />
          {settings.ttsProvider === "openai" && settings.speechRate > OPENAI_SPEECH_MAX_RATE && (
            <p className="settings-hint">OpenAI voices speak at up to {OPENAI_SPEECH_MAX_RATE}x.</p>
          )}
        </div>
      </div>

      {/* Language */}
      <div className="settings-section">
        <h4>{t("intg.voice.language", "Language")}</h4>
        <select
          className="settings-select"
          value={settings.language}
          onChange={(e) => handleLanguageChange(e.target.value)}
          disabled={saving}
        >
          {VOICE_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.name}
            </option>
          ))}
        </select>
      </div>

      {/* Vocabulary */}
      <div className="settings-section">
        <h4>{t("zl4.voice.vocabulary", "Vocabulary")}</h4>
        <p className="settings-description">
          {t(
            "zl4.voice.vocabularyHintA",
            "Names and words speech-to-text should get right: people, products, places, jargon. One per line, up to ",
          )}
          {VOCABULARY_MAX_ENTRIES}
          {t(
            "zl4.voice.vocabularyHintB",
            ". Used by OpenAI and Azure for the message box, dictation, voice tasks and the meeting recorder.",
          )}
        </p>
        <VocabularyField
          words={settings.vocabulary ?? []}
          disabled={saving}
          onSave={(vocabulary) => void saveSettings({ vocabulary })}
        />
      </div>

      {/* Test Speech */}
      <div className="settings-section">
        <h4>{t("intg.voice.testVoice", "Test Voice")}</h4>
        <p className="settings-description">
          {t("settingsx.voice.testDesc", "Test the current voice configuration.")}
        </p>
        <div className="button-group">
          <button
            className="button-primary"
            onClick={handleTestSpeech}
            disabled={testingSpeech || !settings.enabled}
          >
            {testingSpeech
              ? t("settingsx.voice.speaking", "Speaking...")
              : t("settingsx.voice.testSpeech", "Test Speech")}
          </button>
          {(testingSpeech || voiceState.isSpeaking) && (
            <button className="button-secondary" onClick={handleStopSpeaking}>
              {t("settingsx.voice.stop", "Stop")}
            </button>
          )}
        </div>
      </div>

      {/* Live session: its own settings, saved separately */}
      <LiveSessionSettings />
    </div>
  );
}
