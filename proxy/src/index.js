/**
 * 團隊中繼後端（Cloudflare Worker）
 *
 * 伺服器端環境變數（請透過 `scripts/set-proxy-secret.ps1` 或 Cloudflare 後台 Secrets 設定）：
 * - GEMINI_API_KEY（必填，絕不暴露給前端）
 * - TEAM_ACCESS_PASSCODE（選填，驗證 X-Team-Passcode 標頭，防止外部濫用）
 * - ALLOWED_ORIGIN（選填，預設允許 GitHub Pages 與本機開發端）
 */

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_BASE64_CHARS = 15 * 1024 * 1024; // 約對應 10MB 原始檔案
const UPSTREAM_TIMEOUT_MS = 60000;

function resolveCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowedList = (
    env.ALLOWED_ORIGIN ||
    "https://dannyeh-maker.github.io,http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowedList.includes("*") || allowedList.includes(origin)
      ? origin || allowedList[0]
      : allowedList[0];

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Team-Passcode",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(payload, status, corsHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export default {
  async fetch(request, env) {
    const corsHeaders = resolveCorsHeaders(request, env);

    try {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      const geminiKey = typeof env.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
      const teamPasscode =
        typeof env.TEAM_ACCESS_PASSCODE === "string" ? env.TEAM_ACCESS_PASSCODE.trim() : "";

      // GET 健康檢查與密鑰狀態診斷（絕不回傳任何真實密鑰值）
      if (request.method === "GET") {
        return jsonResponse(
          {
            ok: true,
            service: "claim-vision-proxy",
            modelDefault: DEFAULT_MODEL,
            hasGeminiKey: Boolean(geminiKey),
            requiresPasscode: Boolean(teamPasscode),
          },
          200,
          corsHeaders
        );
      }

      if (request.method !== "POST") {
        return jsonResponse(
          { error: "僅支援 GET（狀態檢查）與 POST（單據解析）請求。", code: "METHOD_NOT_ALLOWED" },
          405,
          corsHeaders
        );
      }

      // 選填：團隊存取暗號驗證
      if (teamPasscode) {
        const provided = (request.headers.get("X-Team-Passcode") || "").trim();
        if (provided !== teamPasscode) {
          return jsonResponse(
            {
              error: "團隊存取暗號驗證失敗，請確認暗號是否正確。",
              code: "INVALID_PASSCODE",
            },
            401,
            corsHeaders
          );
        }
      }

      if (!geminiKey) {
        return jsonResponse(
          {
            error:
              "中繼伺服器尚未設定 GEMINI_API_KEY 密鑰（請管理者執行 scripts/set-proxy-secret.ps1 或於 Cloudflare 後台新增 GEMINI_API_KEY Secret；您亦可先切換下方「備援：手動輸入個人 API Key」繼續使用）。",
            code: "MISSING_GEMINI_API_KEY",
          },
          503,
          corsHeaders
        );
      }

      // 解析前端請求 JSON
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(
          { error: "請求格式錯誤：無法解析 JSON 內容。", code: "INVALID_JSON_BODY" },
          400,
          corsHeaders
        );
      }

      const fileBase64 =
        typeof body?.fileBase64 === "string"
          ? body.fileBase64.replace(/^data:[^;]+;base64,/, "").trim()
          : "";
      const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim() : "";
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

      if (!fileBase64 || !mimeType) {
        return jsonResponse(
          {
            error: "缺少檔案內容（fileBase64）或檔案類型（mimeType）。",
            code: "MISSING_FILE_PAYLOAD",
          },
          400,
          corsHeaders
        );
      }

      if (fileBase64.length > MAX_BASE64_CHARS) {
        return jsonResponse(
          {
            error:
              "單檔編碼後體積過大（超過 10MB 限制），請壓縮圖片或拆分 PDF 頁數後重試。",
            code: "PAYLOAD_TOO_LARGE",
          },
          413,
          corsHeaders
        );
      }

      const rawModel =
        typeof body?.model === "string" && body.model.trim()
          ? body.model.trim()
          : DEFAULT_MODEL;
      const model = rawModel.replace(/^models\//, "");

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      // 相容 gemini-3.5-flash-lite：不傳 temperature/topK/topP/penalty，且明確指定 role: "user"
      const generationConfig = {
        responseMimeType: "application/json",
      };
      if (body?.responseSchema && typeof body.responseSchema === "object") {
        generationConfig.responseSchema = body.responseSchema;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

      let geminiRes;
      let rawText;
      try {
        geminiRes = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text:
                      prompt ||
                      "請以繁體中文解析所附醫療單據或保險文件，並輸出合法 JSON。",
                  },
                  {
                    inlineData: {
                      mimeType,
                      data: fileBase64,
                    },
                  },
                ],
              },
            ],
            generationConfig,
          }),
        });
        rawText = await geminiRes.text();
      } catch (fetchErr) {
        if (fetchErr?.name === "AbortError") {
          return jsonResponse(
            {
              error: `中繼端呼叫上游 Gemini API 逾時（超過 ${Math.round(
                UPSTREAM_TIMEOUT_MS / 1000
              )} 秒），建議縮小圖片或拆分 PDF 頁數後重試。`,
              code: "UPSTREAM_TIMEOUT",
            },
            504,
            corsHeaders
          );
        }
        return jsonResponse(
          {
            error: `中繼端無法連線至上游 Gemini API：${fetchErr?.message || "網路異常"}`,
            code: "UPSTREAM_NETWORK_ERROR",
          },
          502,
          corsHeaders
        );
      } finally {
        clearTimeout(timeoutId);
      }

      // 安全驗證上游回傳是否為有效 JSON
      let parsedUpstream;
      try {
        parsedUpstream = JSON.parse(rawText);
      } catch {
        return jsonResponse(
          {
            error: `上游 Gemini API 回傳非預期格式（HTTP ${geminiRes.status}），請稍後重試。`,
            code: "UPSTREAM_NON_JSON",
          },
          geminiRes.ok ? 502 : geminiRes.status,
          corsHeaders
        );
      }

      if (!geminiRes.ok) {
        const upstreamMsg =
          parsedUpstream?.error?.message ||
          parsedUpstream?.error ||
          `HTTP ${geminiRes.status}`;
        return jsonResponse(
          {
            error: `上游 Gemini API 錯誤（HTTP ${geminiRes.status}）：${upstreamMsg}`,
            code: "UPSTREAM_API_ERROR",
            upstreamStatus: geminiRes.status,
          },
          geminiRes.status,
          corsHeaders
        );
      }

      return jsonResponse(parsedUpstream, 200, corsHeaders);
    } catch (unhandledErr) {
      return jsonResponse(
        {
          error: `中繼端發生未預期錯誤：${unhandledErr?.message || "請稍後重試"}`,
          code: "INTERNAL_PROXY_ERROR",
        },
        500,
        corsHeaders
      );
    }
  },
};
