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
    if (!["en", "zh-CN"].includes(target) || !Array.isArray(texts) || texts.length < 1 || texts.length > 60 || texts.some(t => typeof t !== "string" || t.length > 500)) {
      return respond({ error: "Invalid translation request" }, 400, origin);
    }
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return respond({ error: "Translation is unavailable" }, 503, origin);
    const prompt = `Translate each item into ${target === "en" ? "natural English" : "Simplified Chinese"}. Preserve names, numbers, URLs and emoji. Return ONLY a JSON array of strings in exactly the same order and length. Do not add explanations. Input: ${JSON.stringify(texts)}`;
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4000 } })
    });
    if (!response.ok) return respond({ error: `AI HTTP ${response.status}` }, 502, origin);
    const result = await response.json();
    const translated = JSON.parse(result.candidates?.[0]?.content?.parts?.[0]?.text || "null");
    if (!Array.isArray(translated) || translated.length !== texts.length || translated.some(t => typeof t !== "string")) return respond({ error: "Invalid translation" }, 502, origin);
    return respond({ translations: translated }, 200, origin);
  } catch (error) { return respond({ error: `Translation failed: ${String(error?.message || error).slice(0, 120)}` }, 502, origin); }
});
