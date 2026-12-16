"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRightCircle,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  KeyRound,
  Loader2,
  ScanEye,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  MAX_VISION_FILE_BYTES,
  scanMedicalDocumentWithVision,
  validateVisionFile,
} from "@/lib/visionScanner";
import {
  DEFAULT_VISION_MODEL,
  type VisionConnectionMode,
  type VisionModelId,
  type VisionScanResult,
  type VisionTargetField,
} from "@/types/vision";

const SESSION_KEY_API = "claim_vision_session_gemini_key";
const SESSION_KEY_ENDPOINT = "claim_vision_session_endpoint";
const SESSION_KEY_MODE = "claim_vision_session_mode";
const SESSION_KEY_MODEL = "claim_vision_session_model";

interface VisionScannerPanelProps {
  onAutoFill: (targetField: VisionTargetField, redactedText: string) => void;
  onConfirmApply: (targetField: VisionTargetField, editedRedactedText: string) => void;
}

const TARGET_FIELD_OPTIONS: Array<{
  id: VisionTargetField;
  label: string;
  shortDesc: string;
}> = [
  {
    id: "medicalDocs",
    label: "2. 診斷書／收據／醫囑",
    shortDesc: "診斷證明書、醫療收據、處方箋、出院病摘",
  },
  {
    id: "policyClause",
    label: "1. 保單條款",
    shortDesc: "紙本或電子保單條款、手術／特定處置附表",
  },
  {
    id: "insurerNotice",
    label: "3. 保險公司照會／拒賠函",
    shortDesc: "理賠照會函、協議同意書、核減／拒賠通知書",
  },
];

export function VisionScannerPanel({
  onAutoFill,
  onConfirmApply,
}: VisionScannerPanelProps) {
  const [targetField, setTargetField] = useState<VisionTargetField>("medicalDocs");
  const [connectionMode, setConnectionMode] =
    useState<VisionConnectionMode>("direct_gemini");
  const [apiKey, setApiKey] = useState("");
  const [customEndpoint, setCustomEndpoint] = useState("/api/scan-document");
  const [model, setModel] = useState<VisionModelId>(DEFAULT_VISION_MODEL);
  const [showSettings, setShowSettings] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [scanResult, setScanResult] = useState<VisionScanResult | null>(null);
  const [editableSummary, setEditableSummary] = useState("");

  // 僅從 sessionStorage 讀取暫存設定，並主動清除過去可能殘留在 localStorage 的舊金鑰
  useEffect(() => {
    try {
      window.localStorage.removeItem("claim_assistant_gemini_key");
      const savedKey = window.sessionStorage.getItem(SESSION_KEY_API);
      const savedEndpoint = window.sessionStorage.getItem(SESSION_KEY_ENDPOINT);
      const savedMode = window.sessionStorage.getItem(SESSION_KEY_MODE);
      const savedModel = window.sessionStorage.getItem(SESSION_KEY_MODEL);
      if (savedKey) setApiKey(savedKey);
      if (savedEndpoint) setCustomEndpoint(savedEndpoint);
      if (savedMode === "direct_gemini" || savedMode === "custom_endpoint") {
        setConnectionMode(savedMode);
      }
      if (savedModel && savedModel.trim()) {
        // 若先前分頁殘留已停用之舊模型名稱，自動遷移至預設 gemini-3.5-flash-lite
        const migrated =
          savedModel.trim() === "gemini-2.5-flash"
            ? DEFAULT_VISION_MODEL
            : savedModel.trim();
        setModel(migrated);
        if (migrated !== savedModel.trim()) {
          window.sessionStorage.setItem(SESSION_KEY_MODEL, migrated);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    if (selectedFile.type.startsWith("image/")) {
      const url = URL.createObjectURL(selectedFile);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [selectedFile]);

  const updateApiKey = (val: string) => {
    setApiKey(val);
    try {
      if (val.trim()) {
        window.sessionStorage.setItem(SESSION_KEY_API, val.trim());
      } else {
        window.sessionStorage.removeItem(SESSION_KEY_API);
      }
    } catch {
      // Ignore
    }
  };

  const updateConnectionMode = (next: VisionConnectionMode) => {
    setConnectionMode(next);
    try {
      window.sessionStorage.setItem(SESSION_KEY_MODE, next);
    } catch {
      // Ignore
    }
  };

  const updateCustomEndpoint = (val: string) => {
    setCustomEndpoint(val);
    try {
      window.sessionStorage.setItem(SESSION_KEY_ENDPOINT, val);
    } catch {
      // Ignore
    }
  };

  const updateModel = (next: VisionModelId) => {
    setModel(next);
    try {
      window.sessionStorage.setItem(SESSION_KEY_MODEL, next);
    } catch {
      // Ignore
    }
  };

  const handleFilePicked = (file: File | null) => {
    if (!file) return;
    setScanError(null);
    const validationErr = validateVisionFile(file);
    if (validationErr) {
      setScanError(validationErr);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    setScanResult(null);
    setEditableSummary("");
  };

  const handleStartVisionScan = async () => {
    if (!selectedFile) {
      setScanError("請先拖曳、選擇或拍照上傳單據檔案（JPG、PNG、WebP 或 PDF）。");
      return;
    }
    if (connectionMode === "direct_gemini" && !apiKey.trim()) {
      setShowSettings(true);
      setScanError(
        "請先於上方設定面板貼入您的 Gemini API Key（僅暫存於本次分頁 sessionStorage，關閉即自動清除）。"
      );
      return;
    }

    setScanError(null);
    setIsScanning(true);
    try {
      const res = await scanMedicalDocumentWithVision(selectedFile, targetField, {
        connectionMode,
        apiKey,
        customEndpoint,
        model: model.trim() || DEFAULT_VISION_MODEL,
      });
      setScanResult(res);
      setEditableSummary(res.redactedEditableSummary);
      // 解析完成後立即自動填入下方「三、案件文件文字主分析區」對應欄位
      onAutoFill(targetField, res.redactedEditableSummary);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "多模態視覺解析發生未預期錯誤，請稍後重試。"
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setScanResult(null);
    setEditableSummary("");
    setScanError(null);
  };

  const isConfigured =
    connectionMode === "custom_endpoint"
      ? Boolean(customEndpoint.trim())
      : Boolean(apiKey.trim());

  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-indigo-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 rounded-xl bg-indigo-700 p-2 text-white shadow-sm">
            <ScanEye className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Multimodal Vision AI 醫療單據視覺解析（圖片／PDF 直讀＋人工覆核）
              </h2>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
                Structured JSON
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              直接以多模態視覺模型看懂直式診斷書、收據表格、手寫醫囑、醫院關防與民國年換算，不再使用陽春 OCR。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            isConfigured
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              : "border-indigo-300 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
          }`}
        >
          {isConfigured ? (
            <>
              <Settings2 className="h-3.5 w-3.5" />
              Vision 設定（已就緒：{model}）
            </>
          ) : (
            <>
              <KeyRound className="h-3.5 w-3.5" />
              設定 Vision API 金鑰 / 端點
            </>
          )}
        </button>
      </div>

      {/* 個資安全提醒橫幅 */}
      <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="leading-relaxed">
          <strong>個資安全提醒：</strong>
          上傳或拍照前建議先用手或便條紙<strong>遮蔽姓名與身分證字號</strong>。模型回傳解析結果後、進入理賠分析前，系統亦會再次自動執行{" "}
          <strong>PII 個資去識別化遮罩</strong>（遮罩姓名、身分證字號、病歷號、保單號、電話、地址）。
        </p>
      </div>

      {/* API Key (sessionStorage) / Custom Endpoint 設定面板 */}
      {showSettings && (
        <div className="mt-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs text-indigo-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-indigo-900">
              多模態視覺 API 連線設定（雙模式相容：靜態部署 / 全端路由）
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-indigo-700 underline hover:text-indigo-900"
            >
              前往 Google AI Studio 免費取得 Gemini API Key ↗
            </a>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateConnectionMode("direct_gemini")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                connectionMode === "direct_gemini"
                  ? "border-indigo-700 bg-indigo-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              靜態部署直連 Google Vision API（sessionStorage 暫存）
            </button>
            <button
              type="button"
              onClick={() => updateConnectionMode("custom_endpoint")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                connectionMode === "custom_endpoint"
                  ? "border-indigo-700 bg-indigo-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              自訂後端 API Endpoint（如 /api/scan-document）
            </button>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {connectionMode === "direct_gemini" ? (
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-indigo-900">
                  Gemini API Key（僅暫存於本次分頁 sessionStorage，關閉分頁即自動清除，不寫入 localStorage）
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => updateApiKey(e.target.value)}
                  placeholder="貼上您的 Gemini API Key（例如：AIzaSy...）"
                  className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            ) : (
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-indigo-900">
                  自訂後端代理端點 URL（全端部署時後端以環境變數 GEMINI_API_KEY 轉發）
                </label>
                <input
                  type="text"
                  value={customEndpoint}
                  onChange={(e) => updateCustomEndpoint(e.target.value)}
                  placeholder="/api/scan-document"
                  className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-indigo-900">
                視覺解析模型（可自行輸入覆寫，預設 {DEFAULT_VISION_MODEL}）
              </label>
              <input
                type="text"
                list="vision-model-presets"
                value={model}
                onChange={(e) => updateModel(e.target.value)}
                placeholder={DEFAULT_VISION_MODEL}
                className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
              <datalist id="vision-model-presets">
                <option value="gemini-3.5-flash-lite" />
                <option value="gemini-2.5-pro" />
                <option value="gemini-1.5-pro" />
              </datalist>
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
            >
              收合設定
            </button>
          </div>
        </div>
      )}

      {/* 選擇目標帶入欄位 */}
      <div className="mt-4">
        <div className="text-xs font-bold text-slate-800">
          步驟 A｜選擇解析完成後要帶入的欄位：
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {TARGET_FIELD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTargetField(opt.id)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                targetField === opt.id
                  ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20"
                  : "border-slate-200 bg-slate-50/60 hover:bg-slate-100"
              }`}
            >
              <div className="text-xs font-bold text-slate-900">{opt.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{opt.shortDesc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 拖曳上傳 / 手機拍照上傳與預覽 */}
      <div className="mt-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            handleFilePicked(dropped);
          }}
          className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
            isDragging
              ? "border-indigo-500 bg-indigo-50"
              : "border-slate-300 bg-slate-50/70 hover:border-indigo-300"
          }`}
        >
          {!selectedFile ? (
            <div className="flex flex-col items-center">
              <UploadCloud className="h-9 w-9 text-indigo-600" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                拖曳單據至此，或點選下方按鈕拍照／選擇檔案
              </p>
              <p className="mt-1 text-xs text-slate-500">
                支援 JPG、PNG、WebP 圖片與 PDF 檔案（單檔上限{" "}
                {Math.round(MAX_VISION_FILE_BYTES / (1024 * 1024))} MB）
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-800">
                  <Camera className="h-4 w-4" />
                  手機拍照上傳
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      handleFilePicked(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-bold text-indigo-800 shadow-sm transition hover:bg-indigo-50">
                  <FileText className="h-4 w-4" />
                  選擇圖片或 PDF 檔案
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      handleFilePicked(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:text-left">
              {/* 縮圖預覽 */}
              <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="單據縮圖預覽"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-rose-50 text-rose-700">
                    <FileText className="h-8 w-8" />
                    <span className="mt-1 text-[10px] font-bold">PDF 文件</span>
                  </div>
                )}
              </div>

              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span className="text-sm font-bold text-slate-900">
                    {selectedFile.name}
                  </span>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  將直接傳送完整影像／PDF 至多模態視覺模型（{model}）解析版面表格、醫囑與金額明細。
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => void handleStartVisionScan()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-800 disabled:opacity-60"
                  >
                    {isScanning ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        多模態視覺解析中...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        開始多模態視覺解析
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={handleClearFile}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    更換檔案
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 解析中進度提示 */}
      {isScanning && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-900">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-700" />
          <span>
            多模態視覺解析中... 正在辨識單據版面結構、醫師手寫字跡、關防印章、民國年換算與收據金額勾稽（約 3～12 秒）。
          </span>
        </div>
      )}

      {/* 明確錯誤訊息 */}
      {scanError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{scanError}</span>
        </div>
      )}

      {/* 結構化解析結果 ＋ 人工覆核修正閉環區 */}
      {scanResult && (
        <div className="mt-5 border-t border-indigo-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                步驟 B｜結構化解析結果與人工覆核修正區
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                回傳後已自動遮罩 {scanResult.piiMaskedCount} 處個資
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-bold ${
                  scanResult.structured.qualityAndVerification.confidenceLevel === "high"
                    ? "bg-emerald-100 text-emerald-800"
                    : scanResult.structured.qualityAndVerification.confidenceLevel ===
                        "medium"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-rose-100 text-rose-800"
                }`}
              >
                視覺信心度：
                {scanResult.structured.qualityAndVerification.confidenceLevel === "high"
                  ? "高"
                  : scanResult.structured.qualityAndVerification.confidenceLevel ===
                      "medium"
                    ? "中"
                    : "低（建議人工核對）"}
              </span>
            </div>
          </div>

          {/* 視覺模糊風險黃色警示標籤 */}
          {scanResult.structured.qualityAndVerification.visualBlurWarnings.length > 0 && (
            <div className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                視覺模糊風險警示（請優先人工覆核以下欄位）：
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {scanResult.structured.qualityAndVerification.visualBlurWarnings.map(
                  (w, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {w}
                    </li>
                  )
                )}
              </ul>
            </div>
          )}

          {/* 並列顯示：左側關鍵欄位卡片 ＋ 右側可編輯結構化摘要 */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* 左側：單據關鍵欄位卡片 */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              {/* 基本資訊 documentMeta */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-brand-800 px-2 py-0.5 text-[11px] font-bold text-white">
                    {scanResult.structured.documentMeta.documentType}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      scanResult.structured.documentMeta.hasOfficialStamp
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    <Stamp className="h-3 w-3" />
                    {scanResult.structured.documentMeta.hasOfficialStamp
                      ? "已辨識醫院關防／醫師章"
                      : "未見明顯印章"}
                  </span>
                </div>
                <div className="mt-2 grid gap-1.5 text-slate-700">
                  <div>
                    <strong>醫療院所／科別：</strong>
                    {scanResult.structured.documentMeta.hospitalName || "（未載明）"}
                    {scanResult.structured.documentMeta.department
                      ? ` ／ ${scanResult.structured.documentMeta.department}`
                      : ""}
                  </div>
                  <div>
                    <strong>就診／住院／手術日：</strong>
                    {scanResult.structured.documentMeta.visitOrAdmissionDate || "（未載明）"}
                  </div>
                </div>
              </div>

              {/* 診斷與醫囑 diagnosisInfo */}
              {(scanResult.structured.diagnosisInfo.diagnosisName ||
                scanResult.structured.diagnosisInfo.doctorOrders) && (
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="font-bold text-brand-900">診斷病名與醫囑關鍵字</div>
                  {scanResult.structured.diagnosisInfo.diagnosisName && (
                    <p className="mt-1.5 text-slate-800">
                      <strong>病名：</strong>
                      {scanResult.structured.diagnosisInfo.diagnosisName}
                    </p>
                  )}
                  {scanResult.structured.diagnosisInfo.doctorOrders && (
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-700">
                      <strong>醫囑：</strong>
                      {scanResult.structured.diagnosisInfo.doctorOrders}
                    </p>
                  )}
                </div>
              )}

              {/* 收據金額與明細 receiptInfo */}
              {(scanResult.structured.receiptInfo.totalAmount !== null ||
                scanResult.structured.receiptInfo.selfPayAmount !== null ||
                scanResult.structured.receiptInfo.itemizedBreakdown.length > 0) && (
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-brand-900">
                      醫療收據金額與自費／健保明細
                    </span>
                    {scanResult.structured.receiptInfo.paymentCategory && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {scanResult.structured.receiptInfo.paymentCategory}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-slate-50 p-2">
                      <div className="text-[10px] text-slate-500">總金額</div>
                      <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                        {scanResult.structured.receiptInfo.totalAmount !== null
                          ? `$${scanResult.structured.receiptInfo.totalAmount.toLocaleString()}`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-rose-50 p-2">
                      <div className="text-[10px] text-rose-700">自費合計</div>
                      <div className="mt-0.5 text-sm font-extrabold text-rose-800">
                        {scanResult.structured.receiptInfo.selfPayAmount !== null
                          ? `$${scanResult.structured.receiptInfo.selfPayAmount.toLocaleString()}`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-2">
                      <div className="text-[10px] text-emerald-700">健保給付</div>
                      <div className="mt-0.5 text-sm font-extrabold text-emerald-800">
                        {scanResult.structured.receiptInfo.nhiAmount !== null
                          ? `$${scanResult.structured.receiptInfo.nhiAmount.toLocaleString()}`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* 金額勾稽結果 */}
                  <div
                    className={`mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] ${
                      scanResult.structured.qualityAndVerification.mathCheckPassed
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                        : "border-rose-300 bg-rose-50 text-rose-900"
                    }`}
                  >
                    {scanResult.structured.qualityAndVerification.mathCheckPassed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    )}
                    <span>{scanResult.structured.qualityAndVerification.mathCheckNote}</span>
                  </div>

                  {/* 明細表格 */}
                  {scanResult.structured.receiptInfo.itemizedBreakdown.length > 0 && (
                    <div className="mt-2.5 max-h-48 overflow-y-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-100 text-slate-700">
                          <tr>
                            <th className="px-2 py-1.5">項目（類別）</th>
                            <th className="px-2 py-1.5 text-right">自費</th>
                            <th className="px-2 py-1.5 text-right">健保</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {scanResult.structured.receiptInfo.itemizedBreakdown.map(
                            (row, idx) => (
                              <tr key={idx} className="bg-white">
                                <td className="px-2 py-1.5">
                                  <div className="font-semibold text-slate-800">
                                    {row.itemName}
                                    {row.isHighCostMaterial && (
                                      <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-800">
                                        高價自費醫材
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    [{row.category}] {row.note}
                                  </div>
                                </td>
                                <td className="px-2 py-1.5 text-right font-semibold text-rose-700">
                                  {row.selfPay.toLocaleString()}
                                </td>
                                <td className="px-2 py-1.5 text-right text-slate-600">
                                  {row.nhiPay.toLocaleString()}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 右側：可編輯的結構化摘要文字框（已自動遮罩個資） */}
            <div className="flex flex-col rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <label
                htmlFor="vision-editable-review"
                className="text-xs font-bold text-indigo-950"
              >
                人工覆核修正區（已自動遮罩個資，可直接修改任何字詞或金額）
              </label>
              <p className="mt-0.5 text-[11px] text-slate-600">
                解析內容已自動填入下方「
                {TARGET_FIELD_OPTIONS.find((t) => t.id === targetField)?.label}
                」欄位；您可在此微調字詞或金額後，點擊「確認帶入理賠分析」同步覆寫並立即啟動攻防分析。
              </p>
              <textarea
                id="vision-editable-review"
                rows={13}
                value={editableSummary}
                onChange={(e) => setEditableSummary(e.target.value)}
                className="mt-2.5 w-full flex-1 resize-y rounded-xl border border-indigo-300 bg-white p-3 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onConfirmApply(targetField, editableSummary);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  <ArrowRightCircle className="h-4 w-4" />
                  確認帶入理賠分析
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
