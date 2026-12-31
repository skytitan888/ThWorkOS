import { useMemo, useState, useCallback } from "react";
import { useI18n } from "../i18n";
import rawApisData from "../data/public-apis.json";

// ─── Types ───────────────────────────────────────────────────────────────────────

interface ApiEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  url: string;
  source: string;
  kind: string;
  rate_limit: string;
  preferred: boolean;
  fallback: string;
  verified_at: string;
  spec_only: boolean;
  fields: string[];
}

interface ApiResponse {
  status: "idle" | "loading" | "success" | "error";
  data?: unknown;
  error?: string;
}

// ─── Component ───────────────────────────────────────────────────────────────────

export function PublicApisPanel() {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [selected, setSelected] = useState<ApiEntry | null>(null);
  const [response, setResponse] = useState<ApiResponse>({ status: "idle" });
  const [expanded, setExpanded] = useState(false);

  const apis = rawApisData.apis as ApiEntry[];
  const categories = useMemo(
    () => ["All", ...Array.from(new Set(apis.map((a) => a.category))).sort()],
    [apis],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return apis.filter((a) => {
      if (category !== "All" && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [apis, search, category]);

  const handleCall = useCallback(async (api: ApiEntry) => {
    setResponse({ status: "loading" });
    try {
      const res = await fetch(api.url, {
        headers: { "User-Agent": "ThWorkOS/0.5.70-thwork.2" },
      });
      const ct = res.headers.get("content-type") || "";
      let data: unknown;
      if (ct.includes("json")) {
        data = await res.json();
      } else if (ct.includes("xml") || ct.includes("svg")) {
        data = await res.text();
      } else {
        data = `[${res.status} ${res.statusText}] ${ct || "binary"} �?${res.headers.get("content-length") ?? "unknown"} bytes`;
      }
      setResponse({ status: "success", data });
    } catch (err) {
      setResponse({ status: "error", error: String(err) });
    }
  }, []);

  const openInBrowser = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        height: "100%",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
          {t("publicApis.title", "Public APIs")}
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: 13, opacity: 0.7 }}>
          {t(
            "publicApis.subtitle",
            "411 free APIs �?no key, no signup, no login. Just fetch and use.",
          )}
        </p>
      </div>

      {/* Search + Filter */}
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="text"
          placeholder={t("publicApis.search", "Search by name, description, or URL�?)}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1,
            padding: "8px 12px",
            borderRadius: 6,
            border: "1px solid rgba(128,128,128,0.3)",
            background: "transparent",
            fontSize: 13,
          }}
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{
            padding: "8px 12px",
            borderRadius: 6,
            border: "1px solid rgba(128,128,128,0.3)",
            background: "transparent",
            color: "inherit",
            fontSize: 13,
            minWidth: 140,
          }}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "All" ? t("publicApis.allCategories", "All Categories") : c}
            </option>
          ))}
        </select>
      </div>

      {/* Results count */}
      <div style={{ fontSize: 12, opacity: 0.6 }}>
        {filtered.length} {t("publicApis.apisFound", "APIs found")}
      </div>

      {/* API List */}
      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
        {filtered.map((api) => (
          <div
            key={api.id}
            onClick={() => setSelected(api)}
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              cursor: "pointer",
              border:
                selected?.id === api.id ? "1px solid #4a9eff" : "1px solid rgba(128,128,128,0.15)",
              background: selected?.id === api.id ? "rgba(74,158,255,0.08)" : "transparent",
              transition: "background 0.15s",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {api.preferred && (
                <span
                  style={{
                    fontSize: 10,
                    padding: "1px 6px",
                    borderRadius: 4,
                    background: "rgba(74,201,226,0.2)",
                    color: "#4ac9e2",
                  }}
                >
                  �?
                </span>
              )}
              <strong style={{ fontSize: 13 }}>{api.name}</strong>
              <span style={{ fontSize: 11, opacity: 0.5, marginLeft: "auto" }}>{api.category}</span>
            </div>
            {api.description && (
              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{api.description}</div>
            )}
            <div
              style={{
                fontSize: 11,
                opacity: 0.5,
                marginTop: 2,
                fontFamily: "monospace",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {api.url}
            </div>
          </div>
        ))}
      </div>

      {/* Detail Panel */}
      {selected && (
        <div
          style={{
            borderTop: "1px solid rgba(128,128,128,0.2)",
            padding: "12px 0 0",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            maxHeight: expanded ? "50%" : 200,
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <strong>{selected.name}</strong>
            <span style={{ fontSize: 11, opacity: 0.5 }}>{selected.category}</span>
            <span style={{ marginLeft: "auto", fontSize: 11, opacity: 0.5 }}>
              {selected.spec_only
                ? t("publicApis.specOnly", "Spec only")
                : t("publicApis.live", "Live endpoint")}
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={() => handleCall(selected)}
              disabled={response.status === "loading" || selected.spec_only}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "none",
                background: response.status === "loading" ? "rgba(74,158,255,0.4)" : "#4a9eff",
                color: "#fff",
                fontSize: 12,
                cursor: "pointer",
                opacity: selected.spec_only ? 0.5 : 1,
              }}
            >
              {response.status === "loading"
                ? t("publicApis.calling", "Calling�?)
                : t("publicApis.call", "Try Call")}
            </button>
            <button
              onClick={() => openInBrowser(selected.url)}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "1px solid rgba(128,128,128,0.3)",
                background: "transparent",
                color: "inherit",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {t("publicApis.openBrowser", "Open in Browser")}
            </button>
            <button
              onClick={() => setExpanded(!expanded)}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "1px solid rgba(128,128,128,0.3)",
                background: "transparent",
                color: "inherit",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {expanded
                ? t("publicApis.collapse", "Collapse")
                : t("publicApis.expand", "Expand Result")}
            </button>
          </div>

          {response.status === "success" && (
            <pre
              style={{
                margin: 0,
                padding: 10,
                borderRadius: 6,
                background: "rgba(0,0,0,0.2)",
                fontSize: 11,
                fontFamily: "monospace",
                overflow: "auto",
                maxHeight: expanded ? "100%" : 120,
                whiteSpace: "pre-wrap",
                wordBreak: "break-all",
              }}
            >
              {typeof response.data === "string"
                ? response.data.slice(0, expanded ? 100000 : 2000)
                : JSON.stringify(response.data, null, 2).slice(0, expanded ? 100000 : 2000)}
            </pre>
          )}
          {response.status === "error" && (
            <div
              style={{
                padding: 10,
                borderRadius: 6,
                background: "rgba(255,80,80,0.1)",
                color: "#ff5050",
                fontSize: 12,
              }}
            >
              {response.error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default PublicApisPanel;

