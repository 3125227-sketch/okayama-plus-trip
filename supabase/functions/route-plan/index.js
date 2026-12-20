const allowedOrigins = new Set([
  "https://3125227-sketch.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

const requests = new Map();

function reply(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Vary": "Origin",
    },
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") || "";
  if (!allowedOrigins.has(origin)) return new Response(null, { status: 403 });
  if (request.method === "OPTIONS") return reply({}, 200, origin);
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);

  // An in-memory limit reduces accidental bursts. Set project-level quotas as well.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const previous = requests.get(ip);
  const current = !previous || previous.resetsAt < now ? { count: 0, resetsAt: now + 60_000 } : previous;
  if (++current.count > 10) return reply({ error: "Too many requests" }, 429, origin);
  requests.set(ip, current);

  try {
    const raw = await request.text();
    if (raw.length > 16_000) return reply({ error: "Request too large" }, 413, origin);
    const input = JSON.parse(raw);
    const start = String(input.start || "").trim().slice(0, 100);
    const goal = String(input.goal || "").trim().slice(0, 100);
    const theme = String(input.theme || "").trim().slice(0, 100);
    const spots = Array.isArray(input.spots) ? input.spots.slice(0, 30).map((spot) => ({
      name: String(spot?.name || "").slice(0, 100),
      area: String(spot?.area || "").slice(0, 100),
      desc: String(spot?.desc || "").slice(0, 240),
    })) : [];
    if (!start || !goal) return reply({ error: "Start and goal are required" }, 400, origin);

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return reply({ error: "AI is not configured" }, 503, origin);

    const prompt = `岡山県の1日観光プランを作成してください。出発地: ${start}。目的地: ${goal}。テーマ: ${theme}。
候補スポット: ${JSON.stringify(spots)}
移動が自然な順番で2〜3件選び、09:00〜17:30の時刻を付けてください。
JSON配列だけを返してください。各要素は time, name, desc の文字列を持ち、最初は出発地、最後は目的地にしてください。`;
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1200 },
      }),
    });
    if (!response.ok) return reply({ error: "AI service is unavailable" }, 502, origin);
    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") return reply({ error: "No plan returned" }, 502, origin);
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed) || !parsed.length) return reply({ error: "Invalid plan" }, 502, origin);
    const plan = parsed.slice(0, 6).map((item) => ({
      time: String(item?.time || "").slice(0, 20),
      name: String(item?.name || "").slice(0, 100),
      desc: String(item?.desc || "").slice(0, 300),
    })).filter((item) => item.name);
    return reply({ plan }, 200, origin);
  } catch (_) {
    return reply({ error: "Plan generation failed" }, 502, origin);
  }
});
