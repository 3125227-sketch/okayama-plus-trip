const origins = new Set([
  "https://3125227-sketch.github.io", "https://localhost",
  "http://localhost:5500", "http://127.0.0.1:5500"
]);
const requests = new Map();

function respond(body, status, origin) {
  return new Response(JSON.stringify(body), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin", "Cache-Control": "no-store"
  }});
}

function decodeEntities(value) {
  return value.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos|#39);/gi, (entity, code) => {
    if (code[0] === "#") {
      const number = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isInteger(number) && number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[code.toLowerCase()] || entity;
  });
}

Deno.serve(async request => {
  const origin = request.headers.get("origin") || "";
  if (!origins.has(origin)) return new Response(null, { status: 403 });
  if (request.method === "OPTIONS") return respond({}, 200, origin);
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
  const now = Date.now();
  const previous = requests.get(ip);
  const quota = !previous || previous.until < now ? { count: 0, until: now + 60_000 } : previous;
  if (++quota.count > 12) return respond({ error: "Too many requests" }, 429, origin);
  requests.set(ip, quota);

  try {
    const raw = await request.text();
    if (raw.length > 14000) return respond({ error: "Request too large" }, 413, origin);
    const input = JSON.parse(raw);
    const target = input.target;
    const texts = input.texts;
    if (!["en", "zh-CN"].includes(target) || !Array.isArray(texts) || texts.length < 1 || texts.length > 60 ||
        texts.some(text => typeof text !== "string" || text.length > 500) ||
        texts.reduce((sum, text) => sum + text.length, 0) > 6000) {
      return respond({ error: "Invalid translation request" }, 400, origin);
    }

    const apiKey = Deno.env.get("GOOGLE_CLOUD_TRANSLATION_API_KEY");
    if (!apiKey) return respond({ error: "Cloud Translation is not configured" }, 503, origin);

    const response = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: texts, target, format: "text" })
    });
    if (!response.ok) return respond({ error: `Cloud Translation HTTP ${response.status}` }, 502, origin);
    const result = await response.json();
    const translated = result.data?.translations?.map(item => decodeEntities(item.translatedText || ""));
    if (!Array.isArray(translated) || translated.length !== texts.length) return respond({ error: "Invalid translation response" }, 502, origin);
    return respond({ translations: translated }, 200, origin);
  } catch (error) {
    console.error("Cloud Translation request failed", error);
    return respond({ error: "Translation failed" }, 502, origin);
  }
});
