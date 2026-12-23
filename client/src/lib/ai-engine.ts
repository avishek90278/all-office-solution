export type AiProviderId = "local" | "gemini" | "openai" | "groq" | "openrouter";

export interface AiSettings {
  provider: AiProviderId;
  apiKey: string;
  model: string;
}

export const DEFAULT_MODELS: Record<AiProviderId, string> = {
  local: "builtin-nlp",
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  groq: "llama-3.3-70b-versatile",
  openrouter: "google/gemini-2.5-flash",
};

export const AI_SETTINGS_STORAGE_KEY = "alloffice_ai_settings_v1";

export function loadAiSettings(): AiSettings {
  if (typeof window === "undefined") {
    return { provider: "local", apiKey: "", model: DEFAULT_MODELS.local };
  }
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { provider: "local", apiKey: "", model: DEFAULT_MODELS.local };
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const provider: AiProviderId =
      parsed.provider && parsed.provider in DEFAULT_MODELS ? parsed.provider : "local";
    return {
      provider,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      model:
        typeof parsed.model === "string" && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_MODELS[provider],
    };
  } catch {
    return { provider: "local", apiKey: "", model: DEFAULT_MODELS.local };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export interface DocumentStats {
  words: number;
  sentences: number;
  readingTimeMin: number;
  keywords: string[];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has",
  "had", "not", "but", "what", "all", "can", "when", "your", "there", "use", "word", "how",
  "each", "which", "their", "will", "other", "about", "many", "then", "them", "these", "some",
  "her", "would", "make", "like", "him", "into", "time", "look", "two", "more", "write", "see",
  "number", "way", "could", "people", "than", "first", "water", "been", "call", "who", "its",
  "now", "find", "long", "down", "day", "did", "get", "come", "made", "may", "part", "over",
  "also", "after", "only", "most", "such", "should", "very", "just", "being", "through", "where",
  "must", "before", "between", "while", "because", "using", "used", "within", "during", "under",
  "both", "same", "those", "here", "does", "done", "each", "even", "much", "well", "page", "pages",
]);

function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9\u0980-\u09FF]{3,}/g) || []).filter(
    (w) => !STOP_WORDS.has(w) && !/^\d+$/.test(w)
  );
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 420);
}

export function computeDocStats(text: string): DocumentStats {
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  const sentences = splitSentences(text);
  const freq = new Map<string, number>();
  for (const w of tokenizeWords(text)) {
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  return {
    words: rawWords.length,
    sentences: Math.max(1, sentences.length),
    readingTimeMin: Math.max(1, Math.ceil(rawWords.length / 220)),
    keywords,
  };
}

function scoreSentences(sentences: string[]): Array<{ idx: number; sentence: string; score: number }> {
  const freq = new Map<string, number>();
  sentences.forEach((s) => {
    for (const w of tokenizeWords(s)) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  });
  const maxFreq = Math.max(1, ...Array.from(freq.values()));

  return sentences.map((sentence, idx) => {
    const tokens = tokenizeWords(sentence);
    if (tokens.length === 0) return { idx, sentence, score: 0 };
    let score = 0;
    const seen = new Set<string>();
    for (const t of tokens) {
      if (!seen.has(t)) {
        seen.add(t);
        score += (freq.get(t) ?? 0) / maxFreq;
      }
    }
    score /= Math.sqrt(tokens.length + 1);
    // Boost opening sentences and cue words slightly
    if (idx < 2) score *= 1.18;
    if (/\b(important|conclusion|summary|result|recommend|therefore|key|must|deadline|action|objective)\b/i.test(sentence)) {
      score *= 1.2;
    }
    return { idx, sentence, score };
  });
}

export type SummaryStyle = "executive" | "bullets" | "takeaways" | "eli5" | "actions";

export function localSummarize(text: string, style: SummaryStyle = "executive"): {
  output: string;
  stats: DocumentStats;
} {
  const stats = computeDocStats(text);
  const sentences = splitSentences(text);

  if (sentences.length === 0) {
    return {
      output: text.trim().slice(0, 600) || "No readable text found in this document.",
      stats,
    };
  }

  const scored = scoreSentences(sentences);
  const pickCount =
    style === "executive" ? 5 : style === "bullets" ? 7 : style === "takeaways" ? 6 : 5;

  if (style === "actions") {
    const actionMatches = sentences.filter((s) =>
      /\b(must|should|need to|will|deadline|due|submit|review|complete|prepare|ensure|action|required|assign|follow up)\b/i.test(s)
    );
    const chosen = actionMatches.length >= 2
      ? actionMatches.slice(0, 7)
      : scored.sort((a, b) => b.score - a.score).slice(0, 5).sort((a, b) => a.idx - b.idx).map((x) => x.sentence);
    return {
      output: `### Action Items & Next Steps\n\n${chosen.map((s) => `- [ ] ${s}`).join("\n")}\n\n**Focus Keywords:** ${stats.keywords.slice(0, 6).join(", ")}`,
      stats,
    };
  }

  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(pickCount, sentences.length))
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.sentence);

  if (style === "bullets") {
    return {
      output: `### Key Summary Points\n\n${top.map((s) => `- ${s}`).join("\n")}`,
      stats,
    };
  }

  if (style === "takeaways") {
    return {
      output: `### Key Takeaways\n\n${top.map((s, i) => `**${i + 1}.** ${s}`).join("\n\n")}\n\n**Main Topics:** ${stats.keywords.slice(0, 8).map((k) => `\`${k}\``).join(" · ")}`,
      stats,
    };
  }

  if (style === "eli5") {
    return {
      output: `### Simple Explanation\n\nThis document is mainly about **${stats.keywords.slice(0, 4).join(", ") || "the core topic"}** (~${stats.words.toLocaleString()} words, ~${stats.readingTimeMin} min read).\n\n${top.slice(0, 4).map((s) => `- ${s}`).join("\n")}`,
      stats,
    };
  }

  return {
    output: `### Executive Summary\n\n${top.join(" ")}\n\n**Core Themes:** ${stats.keywords.slice(0, 7).join(", ")}`,
    stats,
  };
}

export function localAnswerQuestion(
  pages: Array<{ pageNumber: number; text: string }>,
  question: string
): { answer: string; citations: Array<{ pageNumber: number; snippet: string }> } {
  const qTokens = tokenizeWords(question);
  if (qTokens.length === 0) {
    return {
      answer: "Try asking a specific question containing keywords from your document (for example: *What is the deadline?* or *Summarize the methodology*).",
      citations: [],
    };
  }

  const candidates: Array<{ pageNumber: number; sentence: string; score: number }> = [];
  for (const page of pages) {
    const sents = splitSentences(page.text);
    for (const sentence of sents) {
      const sTokens = new Set(tokenizeWords(sentence));
      let matches = 0;
      for (const qt of qTokens) {
        if (sTokens.has(qt)) matches += 1;
        else if (sentence.toLowerCase().includes(qt)) matches += 0.6;
      }
      if (matches > 0) {
        candidates.push({
          pageNumber: page.pageNumber,
          sentence,
          score: matches / Math.sqrt(qTokens.length),
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, 4);

  if (top.length === 0) {
    return {
      answer: `I couldn't find a direct passage matching **"${question}"** in local retrieval mode. Try different keywords, or connect a free Gemini/OpenAI/Groq API key in **AI Settings** for deeper reasoning.`,
      citations: [],
    };
  }

  const citations = top.map((t) => ({ pageNumber: t.pageNumber, snippet: t.sentence }));
  const answer = `Based on the most relevant passages in your document:\n\n${top
    .map((t) => `- ${t.sentence} *(p. ${t.pageNumber})*`)
    .join("\n")}\n\n*Tip: Connect Gemini, OpenAI, or Groq in AI Settings for full conversational synthesis.*`;

  return { answer, citations };
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyKit {
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
  glossary: Array<{ term: string; definition: string }>;
}

export function localGenerateStudyKit(text: string): StudyKit {
  const stats = computeDocStats(text);
  const sentences = splitSentences(text);
  const keywords = stats.keywords.slice(0, 12);

  const glossary: Array<{ term: string; definition: string }> = [];
  const flashcards: Flashcard[] = [];
  const quiz: QuizQuestion[] = [];

  const usedQuizSentences = new Set<number>();

  for (const term of keywords) {
    // Prefer a sentence not yet used for quiz diversity
    let matchIdx = sentences.findIndex(
      (s, idx) => !usedQuizSentences.has(idx) && s.toLowerCase().includes(term) && s.length > 35
    );
    if (matchIdx === -1) {
      matchIdx = sentences.findIndex((s) => s.toLowerCase().includes(term) && s.length > 35);
    }
    if (matchIdx === -1) continue;
    const match = sentences[matchIdx];
    const cap = term.charAt(0).toUpperCase() + term.slice(1);
    glossary.push({ term: cap, definition: match });

    if (flashcards.length < 8) {
      flashcards.push({
        front: `Explain the role or meaning of "${cap}" from the notes.`,
        back: match,
      });
    }

    if (quiz.length < 6 && keywords.length >= 4 && !usedQuizSentences.has(matchIdx)) {
      const blanked = match.replace(new RegExp(`\\b${term}\\b`, "i"), "________");
      if (blanked !== match) {
        usedQuizSentences.add(matchIdx);
        const distractors = keywords
          .filter((k) => k !== term)
          .slice(0, 3)
          .map((k) => k.charAt(0).toUpperCase() + k.slice(1));
        const options = [cap, ...distractors];
        const rot = quiz.length % options.length;
        const rotated = options.map((_, i) => options[(i + rot) % options.length]);
        quiz.push({
          question: `Fill in the blank based on your document:\n"${blanked}"`,
          options: rotated,
          correctIndex: rotated.indexOf(cap),
          explanation: match,
        });
      }
    }
  }

  return { flashcards, quiz, glossary };
}

export function localWriterTemplate(
  mode: string,
  input: string,
  tone: string
): string {
  const topic = input.trim() || "the requested topic";
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (mode === "email") {
    return `Subject: ${topic.slice(0, 64)}\n\nDear Recipient,\n\nI hope this email finds you well. I am writing regarding ${topic}.\n\nCould we please confirm the next steps and preferred timeline at your earliest convenience? Please let me know if you need any additional documents or clarification from my side.\n\nTone: ${tone}\n\nBest regards,\n[Your Name]\n[Your Title / Department]`;
  }
  if (mode === "cover-letter") {
    return `${dateStr}\n\nDear Hiring Manager,\n\nI am excited to apply for the opportunity involving ${topic}. With strong practical experience in organizing workflows, delivering projects on schedule, and collaborating across teams, I am confident I can contribute immediate value.\n\nI welcome the opportunity to discuss how my background aligns with your team's goals.\n\nSincerely,\n[Your Name]\n[Phone / Email / Portfolio]`;
  }
  if (mode === "minutes") {
    return `# Meeting Minutes\n\n**Date:** ${dateStr}\n**Topic:** ${topic}\n**Attendees:** [List participants]\n\n## Key Discussion Points\n- Reviewed current status and priorities for ${topic}.\n- Identified dependencies, risks, and resource needs.\n\n## Action Items\n- [ ] Confirm deliverables and owner assignments\n- [ ] Share updated progress notes before the next check-in\n\n## Next Meeting\n[Date & Time]`;
  }
  if (mode === "outline") {
    return `# Assignment / Report Outline: ${topic}\n\n1. **Title Page & Abstract**\n   - Brief summary of purpose, scope, and main conclusion.\n2. **Introduction**\n   - Background context and problem statement.\n   - Core objectives and thesis.\n3. **Literature Review / Key Concepts**\n   - Definitions, prior work, and relevant frameworks.\n4. **Analysis & Discussion**\n   - Evidence, examples, comparisons, and findings.\n5. **Conclusion & Recommendations**\n   - Summary of takeaways and practical next steps.\n6. **References**\n   - Properly formatted citations (APA / IEEE / MLA).`;
  }
  if (mode === "polish") {
    // Simple deterministic grammar/whitespace polish in offline mode
    const polished = input
      .trim()
      .replace(/\s+/g, " ")
      .replace(/\bi\b/g, "I")
      .replace(/(^|[.!?]\s+)([a-z])/g, (_, pre, ch) => `${pre}${ch.toUpperCase()}`);
    return `${polished}\n\n---\n*Offline basic polish applied (capitalization & spacing). Add a Gemini/OpenAI/Groq key in AI Settings for full stylistic rewriting and translation.*`;
  }
  return `Draft ready for **${topic}** (Tone: ${tone}).\n\n*Connect a Gemini, OpenAI, Groq, or OpenRouter API key in AI Settings for rich generative writing & translation.*`;
}

export interface LlmCallResult {
  text: string;
  usedCloud: boolean;
  providerLabel: string;
  fallbackNotice?: string;
}

/**
 * Calls `/api/ai` using the user's configured provider or server env key.
 * Gracefully signals fallback when running offline/without keys.
 */
export async function callCloudAi(params: {
  prompt: string;
  systemPrompt?: string;
  settings: AiSettings;
  useServerFallback?: boolean;
}): Promise<LlmCallResult | null> {
  const { prompt, systemPrompt, settings, useServerFallback = false } = params;
  const shouldAttempt =
    settings.provider !== "local" || useServerFallback;

  if (!shouldAttempt) return null;

  try {
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: settings.provider === "local" ? "auto" : settings.provider,
        apiKey: settings.apiKey || undefined,
        model: settings.provider === "local" ? undefined : settings.model,
        systemPrompt,
        prompt,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 424 || data?.code === "NO_API_KEY") {
        return null;
      }
      return {
        text: "",
        usedCloud: false,
        providerLabel: "Built-in Local AI",
        fallbackNotice: data?.error || "Cloud AI request failed — showing Built-in Local AI result instead.",
      };
    }

    const data = await res.json();
    return {
      text: data.text || "",
      usedCloud: true,
      providerLabel: data.providerLabel || settings.provider,
    };
  } catch {
    return null;
  }
}
