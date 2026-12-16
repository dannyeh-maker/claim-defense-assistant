/**
 * 多模態視覺中繼端點設定（嚴禁於前端程式碼寫死任何真實 API Key）
 *
 * 預設指向已部署之團隊 Cloudflare Worker 中繼端點，
 * GEMINI_API_KEY 僅加密保存於 Cloudflare 伺服器端 Secrets，前端與 Git 皆不包含金鑰。
 */
export const DEFAULT_PROXY_ENDPOINT: string = (
  process.env.NEXT_PUBLIC_PROXY_ENDPOINT ||
  "https://claim-vision-proxy.leoweiyeh.workers.dev"
).trim();

export const HAS_CONFIGURED_PROXY: boolean = DEFAULT_PROXY_ENDPOINT.length > 0;
