import { NextResponse } from "next/server";

type Provider = "gemini" | "openai" | "groq" | "openrouter";

interface AiRequestBody {
  provider?: Provider | "auto";
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  prompt?: string;
}

const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  groq: "llama-3.3-70b-versatile",
  openrouter: "google/gemini-2.5-flash",
};

const PROVIDER_LABELS: Record<Provider, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  groq: "Groq",
  openrouter: "OpenRouter",
};

function resolveServerKey(preferred?: Provider | "auto"): { provider: Provider; key: string } | null {
  const candidates: Array<{ provider: Provider; key: string | undefined }> = [
    { provider: "gemini", key: process.env.GEMINI_API_KEY },
    { provider: "openai", key: process.env.OPENAI_API_KEY },
    { provider: "groq", key: process.env.GROQ_API_KEY },
    { provider: "openrouter", key: process.env.OPENROUTER_API_KEY },
  ];

  if (preferred && preferred !== "auto") {
    const match = candidates.find((c) => c.provider === preferred && c.key?.trim());
    if (match?.key) return { provider: match.provider, key: match.key.trim() };
    return null;
  }

  const first = candidates.find((c) => c.key?.trim());
  return first?.key ? { provider: first.provider, key: first.key.trim() } : null;
}

export async function GET() {
  const serverKey = resolveServerKey("auto");
  return NextResponse.json({
    serverConfigured: Boolean(serverKey),
    serverProvider: serverKey?.provider ?? null,
    serverProviderLabel: serverKey ? PROVIDER_LABELS[serverKey.provider] : null,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AiRequestBody;
    const prompt = (body.prompt || "").trim();
    const systemPrompt = (body.systemPrompt || "You are AllOffice AI, a concise, accurate assistant for students and office professionals.").trim();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt cannot be empty." }, { status: 400 });
    }
    if (prompt.length > 60000) {
      return NextResponse.json({ error: "Document context exceeds maximum length (60,000 characters)." }, { status: 413 });
    }

    let provider: Provider;
    let apiKey: string;

    if (body.provider && body.provider !== "auto" && body.apiKey?.trim()) {
      provider = body.provider;
      apiKey = body.apiKey.trim();
    } else {
      const serverResolved = resolveServerKey(body.provider);
      if (!serverResolved) {
        return NextResponse.json(
          {
            code: "NO_API_KEY",
            error: "No cloud AI API key configured. Using Built-in Local AI.",
          },
          { status: 424 }
        );
      }
      provider = serverResolved.provider;
      apiKey = serverResolved.key;
    }

    const model = (body.model || DEFAULT_MODELS[provider]).trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);

    try {
      let text = "";

      if (provider === "gemini") {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || `Gemini API error (${resp.status}).`);
        }
        text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || "")
            .join("")
            .trim() || "";
      } else {
        const endpoint =
          provider === "openai"
            ? "https://api.openai.com/v1/chat/completions"
            : provider === "groq"
              ? "https://api.groq.com/openai/v1/chat/completions"
              : "https://openrouter.ai/api/v1/chat/completions";

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        };
        if (provider === "openrouter") {
          headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_SITE_URL || "https://all-office-solution.vercel.app";
          headers["X-Title"] = "AllOffice Studio";
        }

        const resp = await fetch(endpoint, {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: 0.3,
            max_tokens: 2048,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: prompt },
            ],
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || `${PROVIDER_LABELS[provider]} API error (${resp.status}).`);
        }
        text = data?.choices?.[0]?.message?.content?.trim() || "";
      }

      if (!text) {
        throw new Error("The AI provider returned an empty response.");
      }

      return NextResponse.json({
        text,
        provider,
        providerLabel: PROVIDER_LABELS[provider],
        model,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? "AI request timed out. Please try again with a shorter excerpt."
          : err.message
        : "AI request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
