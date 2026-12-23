import { NextResponse } from "next/server";

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]"
  ) {
    return true;
  }

  // Block private IPv4 ranges & cloud metadata endpoints
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  return false;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { url?: string };
    const rawUrl = (body.url || "").trim();
    if (!rawUrl) {
      return NextResponse.json({ error: "Please enter a URL." }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    } catch {
      return NextResponse.json({ error: "Please enter a valid http:// or https:// URL." }, { status: 400 });
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json({ error: "Only http:// and https:// URLs are supported." }, { status: 400 });
    }

    if (isBlockedHostname(parsed.hostname)) {
      return NextResponse.json({ error: "Private or local network URLs cannot be fetched." }, { status: 400 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "AllOfficeStudio/2.0 (HTML-to-PDF Converter)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
      });

      if (!resp.ok && (resp.status < 300 || resp.status >= 400)) {
        return NextResponse.json(
          { error: `Remote server returned HTTP ${resp.status}.` },
          { status: 502 }
        );
      }

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get("location");
        return NextResponse.json(
          {
            error: location
              ? `URL redirects to ${location}. Please paste the final destination URL directly.`
              : "URL redirected. Please paste the final destination URL directly.",
          },
          { status: 400 }
        );
      }

      const contentType = (resp.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("text/html") && !contentType.includes("text/plain") && !contentType.includes("xhtml")) {
        return NextResponse.json(
          { error: "URL did not return an HTML or text page." },
          { status: 415 }
        );
      }

      const rawText = await resp.text();
      const maxBytes = 1_500_000;
      const html = rawText.length > maxBytes ? rawText.slice(0, maxBytes) : rawText;

      return NextResponse.json({
        url: parsed.toString(),
        html,
        truncated: rawText.length > maxBytes,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? "Fetching the URL timed out after 8 seconds."
          : err.message
        : "Failed to fetch URL.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
