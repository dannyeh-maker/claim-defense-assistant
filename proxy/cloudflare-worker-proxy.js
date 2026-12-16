/**
 * 團隊中繼後端範本（Cloudflare Worker）
 *
 * 部署後於伺服器端環境變數設定：
 * - GEMINI_API_KEY（必填，絕不暴露給前端）
 * - TEAM_ACCESS_PASSCODE（選填，用於驗證前端 X-Team-Passcode 標頭，防止外部濫用）
 * - ALLOWED_ORIGIN（選填，預設 https://dannyeh-maker.github.io）
 */
export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://dannyeh-maker.github.io";
    const corsHeaders = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Team-Passcode",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "僅支援 POST 請求" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 選填：團隊存取暗號驗證
    if (env.TEAM_ACCESS_PASSCODE) {
      const provided = request.headers.get("X-Team-Passcode") || "";
      if (provided !== env.TEAM_ACCESS_PASSCODE) {
        return new Response(
          JSON.stringify({ error: "團隊存取暗號驗證失敗，請確認暗號是否正確。" }),
          {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "中繼端尚未設定 GEMINI_API_KEY 環境變數。" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    try {
      const body = await request.json();
      const model = (body.model || "gemini-3.5-flash-lite").replace(/^models\//, "");
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

      const geminiRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: body.prompt },
                {
                  inlineData: {
                    mimeType: body.mimeType,
                    data: body.fileBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: body.responseSchema,
          },
        }),
      });

      const payload = await geminiRes.text();
      return new Response(payload, {
        status: geminiRes.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: `中繼端轉發失敗：${err?.message || "未知錯誤"}` }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }
  },
};
