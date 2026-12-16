/**
 * 多模態視覺中繼端點設定（嚴禁於前端程式碼寫死任何真實 API Key）
 *
 * 部署時若設定環境變數 `NEXT_PUBLIC_PROXY_ENDPOINT`（例如 Cloudflare Worker / Netlify Function / 自架後端網址），
 * 同事開啟網頁後即可直接使用「團隊中繼模式」，無須自行輸入 Gemini API Key。
 */
export const DEFAULT_PROXY_ENDPOINT: string =
  (process.env.NEXT_PUBLIC_PROXY_ENDPOINT || "").trim();

export const HAS_CONFIGURED_PROXY: boolean = DEFAULT_PROXY_ENDPOINT.length > 0;
