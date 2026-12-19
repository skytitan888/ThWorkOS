/**
 * Grapheme-to-Phoneme (G2P) for Chinese and English.
 *
 * Converts text to phoneme sequences suitable for Piper/vITS TTS models.
 *
 * Chinese: Uses pinyin as the phoneme representation (e.g. "你好" → "ni3 hao3").
 * English: Uses ARPAbet phonemes (e.g. "hello" → "HH AH0 L OW1").
 *
 * This is a simplified implementation that covers the common cases.
 * For production use, integrate `g2p-en` (npm) for English and
 * `pypinyin` or a pre-compiled lookup table for Chinese.
 */

import { createLogger } from "../utils/logger";

const logger = createLogger("G2P");

/**
 * Split text into Chinese and Latin segments.
 */
function splitByScript(text: string): Array<{ type: "zh" | "latin"; content: string }> {
  const segments: Array<{ type: "zh" | "latin"; content: string }> = [];
  const re = /([\u4e00-\u9fff\u3400-\u4dbf]+)|([a-zA-Z\s'’]+[a-zA-Z]?)/g;
  let match: RegExpExecArray | null;
  let lastEnd = 0;

  while ((match = re.exec(text)) !== null) {
    if (match[1]) {
      // Chinese characters
      if (match.index > lastEnd) {
        segments.push({ type: "latin", content: text.slice(lastEnd, match.index) });
      }
      segments.push({ type: "zh", content: match[1] });
      lastEnd = match.index + match[1].length;
    } else if (match[2]) {
      if (match.index > lastEnd) {
        segments.push({ type: "latin", content: text.slice(lastEnd, match.index) });
      }
      segments.push({ type: "latin", content: match[2].trim() });
      lastEnd = match.index + match[2].length;
    }
  }
  if (lastEnd < text.length) {
    segments.push({ type: "latin", content: text.slice(lastEnd) });
  }
  return segments.filter((s) => s.content.length > 0);
}

/**
 * Convert a single Chinese character to its pinyin with tone.
 * This is a minimal lookup for common characters.
 * In production, use a full pinyin table or `pypinyin` via native binding.
 */
const ZH_PINYIN_COMMON: Record<string, string> = {
  你: "ni3",
  好: "hao3",
  的: "de5",
  我: "wo3",
  是: "shi4",
  不: "bu4",
  在: "zai4",
  有: "you3",
  人: "ren2",
  这: "zhe4",
  那: "na4",
  他: "ta1",
  她: "ta1",
  它: "ta1",
  们: "men5",
  个: "ge4",
  了: "le5",
  说: "shuo1",
  做: "zuo4",
  来: "lai2",
  去: "qu4",
  看: "kan4",
  想: "xiang3",
  问: "wen4",
  答: "da1",
  案: "an4",
  请: "qing3",
  给: "gei3",
  代: "dai4",
  码: "ma3",
  程: "cheng2",
  序: "xu4",
  运: "yun4",
  行: "xing2",
  计: "ji4",
  算: "suan4",
  机: "ji1",
  电: "dian4",
  脑: "nao3",
  工: "gong1",
  具: "ju4",
  设: "she4",
  备: "bei4",
  网: "wang3",
  络: "luo4",
  服: "fu2",
  务: "wu4",
  数: "shu4",
  据: "ju4",
  库: "ku4",
  学: "xue2",
  习: "xi2",
  开: "kai1",
  发: "fa1",
  测: "ce4",
  试: "shi4",
  部: "bu4",
  署: "shu4",
  安: "an1",
  全: "quan2",
  保: "bao3",
  密: "mi4",
  权: "quan2",
  限: "xian4",
  管: "guan3",
  理: "li3",
  控: "kong3",
  制: "zhi4",
  分: "fen1",
  析: "xi1",
  调: "diao4",
  度: "du4",
  任: "ren4",
};

/**
 * Convert Chinese text to pinyin phonemes.
 */
function zhToPinyin(text: string): string[] {
  const phonemes: string[] = [];
  for (const char of text) {
    const pinyin = ZH_PINYIN_COMMON[char] ?? char; // Fallback: keep original char
    phonemes.push(pinyin);
  }
  return phonemes;
}

/**
 * Convert English text to ARPAbet-like phonemes (simplified).
 * In production, use `g2p-en` package for accurate G2P.
 */
function enToPhonemes(text: string): string[] {
  // Simplified: just split into words and use basic phoneme mapping
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const phonemes: string[] = [];

  for (const word of words) {
    // For now, use the word itself as a token (Piper models can handle raw text input)
    phonemes.push(word);
  }

  return phonemes;
}

/** G2P result. */
export interface G2PResult {
  /** Phoneme tokens (model-specific format). */
  tokens: string[];
  /** Original text for reference. */
  text: string;
  /** Language detected. */
  language: "zh" | "en" | "mixed";
}

/**
 * Convert text to phoneme tokens for TTS model input.
 *
 * @param text - Input text (Chinese, English, or mixed).
 * @returns G2P result with phoneme tokens.
 */
export function textToPhonemes(text: string): G2PResult {
  const segments = splitByScript(text);
  const hasZh = segments.some((s) => s.type === "zh");
  const hasEn = segments.some((s) => s.type === "latin");

  const language: G2PResult["language"] = hasZh && hasEn ? "mixed" : hasZh ? "zh" : "en";

  const tokens: string[] = [];
  for (const seg of segments) {
    if (seg.type === "zh") {
      tokens.push(...zhToPinyin(seg.content));
    } else {
      tokens.push(...enToPhonemes(seg.content));
    }
  }

  logger.debug(
    `G2P: "${text.slice(0, 40)}" → [${tokens.slice(0, 10).join(", ")}...] (${language})`,
  );

  return { tokens, text, language };
}

/**
 * Convert phoneme tokens to numeric token IDs for ONNX model input.
 *
 * @param tokens - Phoneme string tokens.
 * @param vocab - Token-to-ID mapping (loaded from model's vocab file).
 * @param unkId - ID for unknown tokens.
 * @returns Array of token IDs.
 */
export function tokensToIds(tokens: string[], vocab: Map<string, number>, unkId = 0): number[] {
  return tokens.map((t) => vocab.get(t) ?? unkId);
}
