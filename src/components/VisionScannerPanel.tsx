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
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ScanEye,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { redactPiiText } from "@/lib/piiRedactor";
import { DEFAULT_PROXY_ENDPOINT, HAS_CONFIGURED_PROXY } from "@/lib/visionConfig";
import {
  MAX_VISION_FILE_BYTES,
  VisionProxyError,
  checkProxyHealth,
  scanMedicalDocumentWithVision,
  validateVisionFile,
  type ProxyHealthStatus,
} from "@/lib/visionScanner";
import {
  DEFAULT_VISION_MODEL,
  MAX_VISION_QUEUE_FILES,
  type ClassifiedVisionBatch,
  type VisionConnectionMode,
  type VisionDocumentType,
  type VisionModelId,
  type VisionQueueItem,
  type VisionTargetField,
} from "@/types/vision";

const SESSION_KEY_API = "claim_vision_session_gemini_key";
const SESSION_KEY_ENDPOINT = "claim_vision_session_endpoint";
const SESSION_KEY_PASSCODE = "claim_vision_session_passcode";
const SESSION_KEY_MODE = "claim_vision_session_mode";
const SESSION_KEY_MODEL = "claim_vision_session_model";

// 逐檔安全佇列（一次 1 檔），避免多張大圖／PDF 同時送出造成中繼端記憶體爆量或逾時
const BATCH_CONCURRENCY = 1;

interface VisionScannerPanelProps {
  onAutoFillBatch: (batch: ClassifiedVisionBatch) => void;
  onConfirmApplyBatch: (batch: ClassifiedVisionBatch) => void;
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

function makeItemId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function classifyDocumentToField(docType: VisionDocumentType): VisionTargetField {
  if (docType === "保單條款") return "policyClause";
  if (docType === "保險公司照會／拒賠函") return "insurerNotice";
  return "medicalDocs";
}

function buildClassifiedBatch(items: VisionQueueItem[]): {
  batch: ClassifiedVisionBatch;
  counts: Record<VisionTargetField, number>;
  totalPiiMasked: number;
} {
  const buckets: Record<VisionTargetField, VisionQueueItem[]> = {
    policyClause: [],
    medicalDocs: [],
    insurerNotice: [],
  };

  for (const item of items) {
    if (item.status !== "done" || !item.result) continue;
    const field =
      item.assignedField ??
      classifyDocumentToField(item.result.structured.documentMeta.documentType);
    buckets[field].push(item);
  }

  let totalPiiMasked = 0;
  const formatBucket = (list: VisionQueueItem[]): string => {
    if (list.length === 0) return "";
    const blocks = list.map((item, idx) => {
      const res = item.result!;
      totalPiiMasked += res.piiMaskedCount;
      const header =
        list.length > 1
          ? `=== 檔案 ${idx + 1}：${res.fileName}（${res.structured.documentMeta.documentType}）===\n`
          : "";
      return `${header}${res.redactedEditableSummary}`;
    });
    const finalRedacted = redactPiiText(blocks.join("\n\n"));
    totalPiiMasked += finalRedacted.totalMasked;
    return finalRedacted.redactedText;
  };

  return {
    batch: {
      policyClause: formatBucket(buckets.policyClause),
      medicalDocs: formatBucket(buckets.medicalDocs),
      insurerNotice: formatBucket(buckets.insurerNotice),
    },
    counts: {
      policyClause: buckets.policyClause.length,
      medicalDocs: buckets.medicalDocs.length,
      insurerNotice: buckets.insurerNotice.length,
    },
    totalPiiMasked,
  };
}

export function VisionScannerPanel({
  onAutoFillBatch,
  onConfirmApplyBatch,
}: VisionScannerPanelProps) {
  const [targetField, setTargetField] = useState<VisionTargetField>("medicalDocs");
  const targetFieldRef = useRef<VisionTargetField>("medicalDocs");
  targetFieldRef.current = targetField;
  const [reviewTab, setReviewTab] = useState<VisionTargetField>("policyClause");
  // 若已設定環境變數 NEXT_PUBLIC_PROXY_ENDPOINT，預設啟用團隊中繼模式（免手動輸入 API Key）
  const [connectionMode, setConnectionMode] = useState<VisionConnectionMode>(
    HAS_CONFIGURED_PROXY ? "proxy_endpoint" : "direct_gemini"
  );
  const [apiKey, setApiKey] = useState("");
  const [proxyEndpoint, setProxyEndpoint] = useState(DEFAULT_PROXY_ENDPOINT);
  const [teamPasscode, setTeamPasscode] = useState("");
  const [model, setModel] = useState<VisionModelId>(DEFAULT_VISION_MODEL);
  // 已設定中繼端時預設收合設定面板，不干擾同事操作
  const [showSettings, setShowSettings] = useState(false);
  const [proxyFailedFallback, setProxyFailedFallback] = useState(false);
  const [proxyHealth, setProxyHealth] = useState<ProxyHealthStatus | null>(null);
  const [isCheckingProxy, setIsCheckingProxy] = useState(false);

  const [queue, setQueue] = useState<VisionQueueItem[]>([]);
  const queueRef = useRef<VisionQueueItem[]>([]);
  queueRef.current = queue;

  const [isDragging, setIsDragging] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [queueWarning, setQueueWarning] = useState<string | null>(null);
  const [classifiedDrafts, setClassifiedDrafts] = useState<ClassifiedVisionBatch>({
    policyClause: "",
    medicalDocs: "",
    insurerNotice: "",
  });
  const [lastAppliedNotice, setLastAppliedNotice] = useState<string | null>(null);

  // 僅從 sessionStorage 讀取暫存設定，並主動清除過去可能殘留在 localStorage 的舊金鑰
  useEffect(() => {
    try {
      window.localStorage.removeItem("claim_assistant_gemini_key");
      const savedKey = window.sessionStorage.getItem(SESSION_KEY_API);
      const savedEndpoint = window.sessionStorage.getItem(SESSION_KEY_ENDPOINT);
      const savedPasscode = window.sessionStorage.getItem(SESSION_KEY_PASSCODE);
      const savedMode = window.sessionStorage.getItem(SESSION_KEY_MODE);
      const savedModel = window.sessionStorage.getItem(SESSION_KEY_MODEL);
      if (savedKey) setApiKey(savedKey);
      if (savedEndpoint) setProxyEndpoint(savedEndpoint);
      if (savedPasscode) setTeamPasscode(savedPasscode);
      if (savedMode === "proxy_endpoint" || savedMode === "direct_gemini") {
        setConnectionMode(savedMode);
      } else if (HAS_CONFIGURED_PROXY || savedEndpoint) {
        setConnectionMode("proxy_endpoint");
      }
      if (savedModel && savedModel.trim()) {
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
      // Ignore storage errors
    }
  }, []);

  // 元件卸載時釋放所有縮圖 ObjectURL
  useEffect(() => {
    return () => {
      for (const item of queueRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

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

  const updateProxyEndpoint = (val: string) => {
    setProxyEndpoint(val);
    setProxyFailedFallback(false);
    try {
      if (val.trim()) {
        window.sessionStorage.setItem(SESSION_KEY_ENDPOINT, val.trim());
      } else {
        window.sessionStorage.removeItem(SESSION_KEY_ENDPOINT);
      }
    } catch {
      // Ignore
    }
  };

  const updateTeamPasscode = (val: string) => {
    setTeamPasscode(val);
    try {
      if (val.trim()) {
        window.sessionStorage.setItem(SESSION_KEY_PASSCODE, val.trim());
      } else {
        window.sessionStorage.removeItem(SESSION_KEY_PASSCODE);
      }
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

  // 以「追加（Append）」方式加入待處理清單，檢查格式、10MB 上限與最多 8 檔限制
  const appendFilesToQueue = (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;
    setQueueWarning(null);
    setLastAppliedNotice(null);

    const warnings: string[] = [];
    const currentCount = queueRef.current.length;
    const remainingSlots = Math.max(0, MAX_VISION_QUEUE_FILES - currentCount);

    if (remainingSlots === 0) {
      setQueueWarning(
        `待處理清單已達上限（最多 ${MAX_VISION_QUEUE_FILES} 個檔案）。請先移除部分檔案或清除清單後再新增。`
      );
      return;
    }

    const validNewItems: VisionQueueItem[] = [];
    for (const file of incomingFiles) {
      if (validNewItems.length >= remainingSlots) {
        warnings.push(
          `「${file.name}」因超出總檔數上限（最多 ${MAX_VISION_QUEUE_FILES} 個）未加入。`
        );
        continue;
      }

      const err = validateVisionFile(file);
      if (err) {
        warnings.push(`「${file.name}」：${err}`);
        continue;
      }

      const previewUrl = file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : null;

      validNewItems.push({
        id: makeItemId(),
        file,
        previewUrl,
        status: "pending",
        result: null,
        errorMessage: null,
      });
    }

    if (validNewItems.length > 0) {
      setQueue((prev) => [...prev, ...validNewItems]);
    }

    if (warnings.length > 0) {
      setQueueWarning(warnings.join(" "));
    }
  };

  const handleRemoveItem = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((item) => item.id !== id);
      const { batch } = buildClassifiedBatch(next);
      setClassifiedDrafts(batch);
      return next;
    });
  };

  const handleClearAll = () => {
    for (const item of queue) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setQueue([]);
    setClassifiedDrafts({ policyClause: "", medicalDocs: "", insurerNotice: "" });
    setQueueWarning(null);
    setLastAppliedNotice(null);
  };

  const handleReassignItemField = (id: string, nextField: VisionTargetField) => {
    setQueue((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, assignedField: nextField } : item
      );
      const { batch } = buildClassifiedBatch(next);
      setClassifiedDrafts(batch);
      return next;
    });
    setReviewTab(nextField);
  };

  const scanSingleQueueItem = async (
    itemId: string
  ): Promise<VisionQueueItem | null> => {
    const currentItem = queueRef.current.find((x) => x.id === itemId);
    if (!currentItem) return null;

    setQueue((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, status: "scanning", errorMessage: null }
          : item
      )
    );

    try {
      const res = await scanMedicalDocumentWithVision(
        currentItem.file,
        targetFieldRef.current,
        {
          connectionMode,
          apiKey,
          proxyEndpoint,
          teamPasscode,
          model: model.trim() || DEFAULT_VISION_MODEL,
        }
      );

      setProxyFailedFallback(false);
      // 依 AI 辨識出的單據類型自動精準歸類至對應欄位（保單條款／醫療單據／照會拒賠函），絕不混在一起
      const autoAssigned = classifyDocumentToField(
        res.structured.documentMeta.documentType
      );
      const updatedItem: VisionQueueItem = {
        ...currentItem,
        status: "done",
        result: res,
        assignedField: autoAssigned,
        errorMessage: null,
      };
      setQueue((prev) => {
        const next = prev.map((item) =>
          item.id === itemId ? updatedItem : item
        );
        const { batch } = buildClassifiedBatch(next);
        setClassifiedDrafts(batch);
        return next;
      });
      return updatedItem;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "多模態視覺解析發生未預期錯誤，請稍後重試。";

      if (err instanceof VisionProxyError) {
        setProxyFailedFallback(true);
        setShowSettings(true);
      }

      setQueue((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, status: "error", errorMessage: message }
            : item
        )
      );
      return null;
    }
  };

  const syncBatchAfterScan = (snapshot: VisionQueueItem[]) => {
    const { batch, counts } = buildClassifiedBatch(snapshot);
    setClassifiedDrafts(batch);

    // 切換覆核分頁至第一個有內容的分類
    if (counts.policyClause > 0) setReviewTab("policyClause");
    else if (counts.medicalDocs > 0) setReviewTab("medicalDocs");
    else if (counts.insurerNotice > 0) setReviewTab("insurerNotice");

    const hasAny =
      batch.policyClause || batch.medicalDocs || batch.insurerNotice;
    if (hasAny) {
      onAutoFillBatch(batch);
      const summaryParts: string[] = [];
      if (counts.policyClause > 0) summaryParts.push(`1. 保單條款（${counts.policyClause} 檔）`);
      if (counts.medicalDocs > 0) summaryParts.push(`2. 診斷書／收據（${counts.medicalDocs} 檔）`);
      if (counts.insurerNotice > 0) summaryParts.push(`3. 照會／拒賠函（${counts.insurerNotice} 檔）`);
      setLastAppliedNotice(
        `已完成自動分類並分別填入下方對應方格：${summaryParts.join("、")}（彼此獨立不混雜；若個別檔案需改分類，可於左側檔案卡調整「歸類至」）。`
      );
    }
  };

  // 逐檔安全批次佇列（一次 1 檔）：單檔失敗僅標記失敗，不中斷其餘檔案
  const handleStartBatchScan = async () => {
    if (queue.length === 0) {
      setQueueWarning("請先選擇圖片／PDF 或使用手機拍照加入至少 1 個檔案。");
      return;
    }

    if (connectionMode === "proxy_endpoint" && !proxyEndpoint.trim()) {
      setShowSettings(true);
      setQueueWarning(
        "尚未設定團隊中繼端點網址（NEXT_PUBLIC_PROXY_ENDPOINT），請於上方填入中繼端網址，或切換「備援：手動輸入 API Key」模式。"
      );
      return;
    }

    if (connectionMode === "direct_gemini" && !apiKey.trim()) {
      setShowSettings(true);
      setQueueWarning(
        "尚未設定團隊中繼端點，亦尚未輸入備援 Gemini API Key。請先於上方設定面板貼入免費金鑰（僅暫存於 sessionStorage）或填入團隊中繼端網址。"
      );
      return;
    }

    const targets = queue.filter(
      (item) => item.status === "pending" || item.status === "error"
    );
    if (targets.length === 0) {
      setQueueWarning("清單中所有檔案皆已完成解析。若需新增其他頁面請點「繼續新增檔案」。");
      return;
    }

    setQueueWarning(null);
    setLastAppliedNotice(null);
    setIsBatchRunning(true);

    try {
      const pendingIds = targets.map((t) => t.id);
      const updatedMap = new Map<string, VisionQueueItem>();
      let cursor = 0;

      const worker = async () => {
        while (cursor < pendingIds.length) {
          const nextId = pendingIds[cursor];
          cursor += 1;
          const resItem = await scanSingleQueueItem(nextId);
          if (resItem) {
            updatedMap.set(nextId, resItem);
          }
        }
      };

      const workerCount = Math.min(BATCH_CONCURRENCY, pendingIds.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      const finalSnapshot = queueRef.current.map(
        (item) => updatedMap.get(item.id) ?? item
      );
      syncBatchAfterScan(finalSnapshot);
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleRetrySingle = async (itemId: string) => {
    if (connectionMode === "direct_gemini" && !apiKey.trim()) {
      setShowSettings(true);
      setQueueWarning("請先貼入 Gemini API Key 後再重試。");
      return;
    }
    setQueueWarning(null);
    setIsBatchRunning(true);
    try {
      const resItem = await scanSingleQueueItem(itemId);
      const finalSnapshot = queueRef.current.map((item) =>
        item.id === itemId && resItem ? resItem : item
      );
      syncBatchAfterScan(finalSnapshot);
    } finally {
      setIsBatchRunning(false);
    }
  };

  const stats = useMemo(() => {
    const total = queue.length;
    const pending = queue.filter((i) => i.status === "pending").length;
    const scanning = queue.filter((i) => i.status === "scanning").length;
    const done = queue.filter((i) => i.status === "done").length;
    const error = queue.filter((i) => i.status === "error").length;
    const totalPiiMasked = queue.reduce(
      (sum, item) => sum + (item.result?.piiMaskedCount ?? 0),
      0
    );
    return { total, pending, scanning, done, error, totalPiiMasked };
  }, [queue]);

  const doneItems = useMemo(
    () => queue.filter((item) => item.status === "done" && item.result),
    [queue]
  );

  const hasActiveProxy =
    connectionMode === "proxy_endpoint" && Boolean(proxyEndpoint.trim());

  const isConfigured = hasActiveProxy || Boolean(apiKey.trim());

  const handleCheckProxyHealth = async () => {
    setIsCheckingProxy(true);
    setProxyHealth(null);
    try {
      const status = await checkProxyHealth(proxyEndpoint);
      setProxyHealth(status);
      if (status.reachable && status.hasGeminiKey) {
        setProxyFailedFallback(false);
      }
    } finally {
      setIsCheckingProxy(false);
    }
  };

  const bucketCounts = useMemo(() => {
    const counts: Record<VisionTargetField, number> = {
      policyClause: 0,
      medicalDocs: 0,
      insurerNotice: 0,
    };
    for (const item of doneItems) {
      const f =
        item.assignedField ??
        classifyDocumentToField(item.result!.structured.documentMeta.documentType);
      counts[f] += 1;
    }
    return counts;
  }, [doneItems]);

  const handleConfirmClassifiedApply = (triggerAnalysis: boolean) => {
    const safeBatch: ClassifiedVisionBatch = {
      policyClause: redactPiiText(classifiedDrafts.policyClause.trim()).redactedText,
      medicalDocs: redactPiiText(classifiedDrafts.medicalDocs.trim()).redactedText,
      insurerNotice: redactPiiText(classifiedDrafts.insurerNotice.trim()).redactedText,
    };

    if (
      !safeBatch.policyClause &&
      !safeBatch.medicalDocs &&
      !safeBatch.insurerNotice
    ) {
      setQueueWarning("目前沒有可帶入的辨識內容，請先完成至少 1 份檔案解析。");
      return;
    }

    setClassifiedDrafts(safeBatch);
    if (triggerAnalysis) {
      onConfirmApplyBatch(safeBatch);
      setLastAppliedNotice(
        "已依分類各自帶入下方「1. 保單條款」、「2. 診斷書／收據」、「3. 照會／拒賠函」（已去識別化、絕不混雜）並立即啟動理賠攻防分析！"
      );
    } else {
      onAutoFillBatch(safeBatch);
      setLastAppliedNotice(
        "已依分類各自填入下方對應方格（尚未執行分析，您可繼續補充或修改）。"
      );
    }
  };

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
                Multimodal Vision AI 批次單據視覺解析（多圖／多 PDF＋手機拍照＋人工覆核）
              </h2>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
                支援複選與分次追加
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              可一次多選或分次連續拍照加入多頁保單、多張收據與診斷書，採逐檔安全佇列解析（單檔失敗不中斷其餘檔案）並一鍵合併帶入分析。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            hasActiveProxy && !proxyFailedFallback
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              : isConfigured
                ? "border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100"
                : "border-indigo-300 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
          }`}
        >
          {hasActiveProxy && !proxyFailedFallback ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5" />
              團隊中繼已連線（免輸入金鑰）
            </>
          ) : isConfigured ? (
            <>
              <Settings2 className="h-3.5 w-3.5" />
              備援 API Key 已就緒（{model || DEFAULT_VISION_MODEL}）
            </>
          ) : (
            <>
              <KeyRound className="h-3.5 w-3.5" />
              連線設定（中繼端點／備援 API Key）
            </>
          )}
        </button>
      </div>

      {/* 中繼端點未設定或失效時之友善備援提示 */}
      {proxyFailedFallback && (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <p className="leading-relaxed">
            <strong>中繼端點目前無法連線或驗證未通過：</strong>
            已自動展開下方備援設定面板，請確認「團隊存取暗號」是否正確，或點選切換為「<strong>備援：手動輸入個人 API Key</strong>」即可立即繼續解析。
          </p>
        </div>
      )}

      {/* 個資安全提醒橫幅 */}
      <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="leading-relaxed">
          <strong>個資安全提醒：</strong>
          上傳或拍照前建議先遮蔽姓名與身分證字號。每份檔案解析回傳後及合併帶入分析前，系統皆會自動執行{" "}
          <strong>PII 個資去識別化遮罩</strong>（遮罩姓名、身分證字號、病歷號、保單號、電話、地址）。
        </p>
      </div>

      {/* 團隊中繼端點 / 備援 API Key (sessionStorage) 設定面板 */}
      {(showSettings || (!isConfigured && !hasActiveProxy)) && (
        <div className="mt-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs text-indigo-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-indigo-900">
              多模態視覺連線設定（團隊中繼免金鑰模式 ／ 個人 API Key 備援模式）
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-indigo-700 underline hover:text-indigo-900"
            >
              前往 Google AI Studio 免費取得備援 Gemini API Key ↗
            </a>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateConnectionMode("proxy_endpoint")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                connectionMode === "proxy_endpoint"
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              團隊中繼後端（免輸入 API Key・推薦）
            </button>
            <button
              type="button"
              onClick={() => updateConnectionMode("direct_gemini")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                connectionMode === "direct_gemini"
                  ? "border-indigo-700 bg-indigo-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              備援：手動輸入個人 API Key（僅暫存 sessionStorage）
            </button>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {connectionMode === "proxy_endpoint" ? (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-indigo-900">
                    中繼端點網址（由伺服器端帶入 GEMINI_API_KEY）
                  </label>
                  <input
                    type="text"
                    value={proxyEndpoint}
                    onChange={(e) => updateProxyEndpoint(e.target.value)}
                    placeholder="例如：https://your-worker.workers.dev"
                    className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-indigo-900">
                    團隊存取暗號（選填・防外部濫用）
                  </label>
                  <input
                    type="password"
                    value={teamPasscode}
                    onChange={(e) => updateTeamPasscode(e.target.value)}
                    placeholder="若中繼端有設暗號請輸入（X-Team-Passcode）"
                    className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </>
            ) : (
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-indigo-900">
                  備援 Gemini API Key（僅暫存於本次分頁 sessionStorage，關閉即自動清除，絕不寫入 localStorage 或 Git）
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => updateApiKey(e.target.value)}
                  placeholder="貼上您的 Gemini API Key（例如：AIzaSy...）"
                  className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-indigo-900">
                視覺解析模型（預設 {DEFAULT_VISION_MODEL}）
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

          {proxyHealth && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-[11px] font-semibold ${
                proxyHealth.reachable && proxyHealth.hasGeminiKey
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-amber-300 bg-amber-50 text-amber-950"
              }`}
            >
              {proxyHealth.message}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {connectionMode === "proxy_endpoint" ? (
              <button
                type="button"
                disabled={isCheckingProxy || !proxyEndpoint.trim()}
                onClick={() => void handleCheckProxyHealth()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
              >
                {isCheckingProxy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    正在檢測中繼狀態...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    測試中繼連線與密鑰狀態
                  </>
                )}
              </button>
            ) : (
              <span />
            )}

            {isConfigured && (
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
              >
                完成並收合設定
              </button>
            )}
          </div>
        </div>
      )}

      {/* 步驟 A：選擇解析提示重點（系統仍會依單據類型自動分欄，不混雜） */}
      <div className="mt-4">
        <div className="text-xs font-bold text-slate-800">
          步驟 A｜選擇主要掃描類型（若同批混傳保單＋診斷書＋收據，系統會自動分流至各自方格）：
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {TARGET_FIELD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setTargetField(opt.id);
                targetFieldRef.current = opt.id;
              }}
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

      {/* 步驟 B：多檔拖曳／複選／手機拍照（每次皆追加不覆蓋） */}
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
            const dropped = Array.from(e.dataTransfer.files ?? []);
            appendFilesToQueue(dropped);
          }}
          className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
            isDragging
              ? "border-indigo-500 bg-indigo-50"
              : "border-slate-300 bg-slate-50/70 hover:border-indigo-300"
          }`}
        >
          <div className="flex flex-col items-center">
            <UploadCloud className="h-8 w-8 text-indigo-600" />
            <p className="mt-2 text-sm font-bold text-slate-800">
              拖曳多個檔案至此，或點選下方按鈕「複選檔案 / 分次手機拍照」
            </p>
            <p className="mt-1 text-xs text-slate-500">
              支援 JPG、PNG、WebP 圖片與 PDF（單檔上限{" "}
              {Math.round(MAX_VISION_FILE_BYTES / (1024 * 1024))} MB、單批最多{" "}
              {MAX_VISION_QUEUE_FILES} 個檔案；每次新增皆自動追加至清單，不覆蓋已選檔案）
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <label
                className={`inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition ${
                  isBatchRunning
                    ? "cursor-not-allowed opacity-50"
                    : "cursor-pointer hover:bg-indigo-800"
                }`}
              >
                <FileText className="h-4 w-4" />
                選擇圖片 / PDF（可複選）
                <input
                  type="file"
                  multiple
                  disabled={isBatchRunning}
                  accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    appendFilesToQueue(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>

              <label
                className={`inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-bold text-indigo-800 shadow-sm transition ${
                  isBatchRunning
                    ? "cursor-not-allowed opacity-50"
                    : "cursor-pointer hover:bg-indigo-50"
                }`}
              >
                <Camera className="h-4 w-4" />
                手機拍照（可連續多拍）
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  disabled={isBatchRunning}
                  className="hidden"
                  onChange={(e) => {
                    appendFilesToQueue(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* 警告／錯誤提示 */}
      {queueWarning && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{queueWarning}</span>
        </div>
      )}

      {/* 多檔佇列管理與預覽清單 */}
      {queue.length > 0 && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-700" />
              <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                已加入檔案清單（共 {stats.total} / {MAX_VISION_QUEUE_FILES} 個）
              </h3>
              <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                {stats.pending > 0 && (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">
                    待解析 {stats.pending}
                  </span>
                )}
                {stats.scanning > 0 && (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-800">
                    解析中 {stats.scanning}
                  </span>
                )}
                {stats.done > 0 && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                    完成 {stats.done}
                  </span>
                )}
                {stats.error > 0 && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                    失敗 {stats.error}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {stats.total < MAX_VISION_QUEUE_FILES && (
                <label
                  className={`inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 transition ${
                    isBatchRunning
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer hover:bg-indigo-50"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  繼續新增檔案
                  <input
                    type="file"
                    multiple
                    disabled={isBatchRunning}
                    accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      appendFilesToQueue(Array.from(e.target.files ?? []));
                      e.target.value = "";
                    }}
                  />
                </label>
              )}

              <button
                type="button"
                disabled={isBatchRunning}
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                全部清除
              </button>

              <button
                type="button"
                disabled={isBatchRunning || (stats.pending === 0 && stats.error === 0)}
                onClick={() => void handleStartBatchScan()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isBatchRunning ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    批次解析中（{stats.done}/{stats.total}）...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    開始批次解析（{stats.pending + stats.error} 個）
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 單筆檔案佇列卡片 */}
          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            {queue.map((item, idx) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border bg-white p-3 transition ${
                  item.status === "scanning"
                    ? "border-indigo-400 ring-2 ring-indigo-500/15"
                    : item.status === "done"
                      ? "border-emerald-200"
                      : item.status === "error"
                        ? "border-rose-300 bg-rose-50/40"
                        : "border-slate-200"
                }`}
              >
                {/* 縮圖或 PDF 標示 */}
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {item.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-rose-50 text-rose-700">
                      <FileText className="h-5 w-5" />
                      <span className="mt-0.5 text-[9px] font-bold">PDF</span>
                    </div>
                  )}
                  <span className="absolute left-0.5 top-0.5 rounded bg-slate-900/75 px-1 text-[9px] font-bold text-white">
                    #{idx + 1}
                  </span>
                </div>

                {/* 檔名、大小、狀態與錯誤 */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {item.file.name}
                    </div>
                    <button
                      type="button"
                      disabled={item.status === "scanning"}
                      onClick={() => handleRemoveItem(item.id)}
                      className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-40"
                      aria-label={`移除 ${item.file.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">
                      {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                    </span>
                    {item.status === "pending" && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        待解析
                      </span>
                    )}
                    {item.status === "scanning" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        解析中...
                      </span>
                    )}
                    {item.status === "done" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        完成（{item.result?.structured.documentMeta.documentType}）
                      </span>
                    )}
                    {item.status === "error" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                        <AlertCircle className="h-3 w-3" />
                        失敗
                      </span>
                    )}
                  </div>

                  {item.status === "error" && item.errorMessage && (
                    <div className="mt-1.5 flex flex-col gap-1.5">
                      <p className="text-[11px] leading-snug text-rose-700">
                        {item.errorMessage}
                      </p>
                      <button
                        type="button"
                        disabled={isBatchRunning}
                        onClick={() => void handleRetrySingle(item.id)}
                        className="inline-flex w-fit items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        單檔重試
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 步驟 C：逐檔解析結果卡片 ＋ 一鍵合併覆核區 */}
      {doneItems.length > 0 && (
        <div className="mt-5 border-t border-indigo-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                步驟 C｜逐檔結構化解析結果與合併人工覆核區（已完成 {doneItems.length} 份）
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              累計已自動遮罩 {stats.totalPiiMasked} 處個資
            </span>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* 左側：逐檔結構化重點卡片與視覺模糊警示 */}
            <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1 text-xs">
              {doneItems.map((item, idx) => {
                const res = item.result!;
                const s = res.structured;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-brand-800 px-2 py-0.5 text-[10px] font-bold text-white">
                          檔案 {idx + 1}：{s.documentMeta.documentType}
                        </span>
                        <span className="max-w-[180px] truncate font-semibold text-slate-700">
                          {res.fileName}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.documentMeta.hasOfficialStamp
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        <Stamp className="h-3 w-3" />
                        {s.documentMeta.hasOfficialStamp ? "有關防／醫師章" : "未見印章"}
                      </span>
                    </div>

                    {/* 單檔歸類選擇器：可隨時微調該檔案要送入 1 / 2 / 3 哪一格 */}
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="font-bold text-slate-600">歸類至：</span>
                      {(
                        [
                          ["policyClause", "1. 保單條款"],
                          ["medicalDocs", "2. 診斷書／收據"],
                          ["insurerNotice", "3. 照會／拒賠函"],
                        ] as const
                      ).map(([fId, fLabel]) => {
                        const currentAssigned =
                          item.assignedField ??
                          classifyDocumentToField(s.documentMeta.documentType);
                        const active = currentAssigned === fId;
                        return (
                          <button
                            key={fId}
                            type="button"
                            onClick={() => handleReassignItemField(item.id, fId)}
                            className={`rounded-md border px-2 py-0.5 font-bold transition ${
                              active
                                ? "border-indigo-700 bg-indigo-700 text-white"
                                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {fLabel}
                          </button>
                        );
                      })}
                    </div>

                    {/* 該檔視覺模糊風險黃色警示 */}
                    {s.qualityAndVerification.visualBlurWarnings.length > 0 && (
                      <div className="mt-2 rounded-lg border border-amber-400 bg-amber-50 p-2.5 text-[11px] text-amber-950">
                        <div className="flex items-center gap-1 font-bold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          視覺模糊風險：
                        </div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {s.qualityAndVerification.visualBlurWarnings.map((w, wi) => (
                            <li key={wi}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-2 space-y-1 text-slate-700">
                      {s.documentMeta.hospitalName && (
                        <div>
                          <strong>院所／科別：</strong>
                          {s.documentMeta.hospitalName}
                          {s.documentMeta.department ? `（${s.documentMeta.department}）` : ""}
                        </div>
                      )}
                      {s.documentMeta.visitOrAdmissionDate && (
                        <div>
                          <strong>日期：</strong>
                          {s.documentMeta.visitOrAdmissionDate}
                        </div>
                      )}
                      {s.diagnosisInfo.diagnosisName && (
                        <div>
                          <strong>診斷：</strong>
                          {s.diagnosisInfo.diagnosisName}
                        </div>
                      )}
                      {s.diagnosisInfo.doctorOrders && (
                        <div className="whitespace-pre-wrap">
                          <strong>醫囑：</strong>
                          {s.diagnosisInfo.doctorOrders}
                        </div>
                      )}
                    </div>

                    {/* 若含收據金額則顯示勾稽與簡表 */}
                    {(s.receiptInfo.totalAmount !== null ||
                      s.receiptInfo.selfPayAmount !== null ||
                      s.receiptInfo.itemizedBreakdown.length > 0) && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-2.5">
                        <div className="flex flex-wrap gap-3 text-[11px] font-bold">
                          {s.receiptInfo.totalAmount !== null && (
                            <span>總額：${s.receiptInfo.totalAmount.toLocaleString()}</span>
                          )}
                          {s.receiptInfo.selfPayAmount !== null && (
                            <span className="text-rose-700">
                              自費：${s.receiptInfo.selfPayAmount.toLocaleString()}
                            </span>
                          )}
                          {s.receiptInfo.nhiAmount !== null && (
                            <span className="text-emerald-700">
                              健保：${s.receiptInfo.nhiAmount.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-1.5 flex items-start gap-1 text-[11px] ${
                            s.qualityAndVerification.mathCheckPassed
                              ? "text-emerald-800"
                              : "text-rose-700"
                          }`}
                        >
                          {s.qualityAndVerification.mathCheckPassed ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{s.qualityAndVerification.mathCheckNote}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 右側：分欄獨立人工覆核修正區 ＋ 依分類一鍵帶入分析 */}
            <div className="flex flex-col rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <div className="text-xs font-bold text-indigo-950">
                分欄人工覆核修正區（已依單據類型自動分開，絕不混雜）
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600">
                切換下方分頁可分別檢視與編修各欄位文字（皆已去識別化），點綠鍵即各自帶入對應方格並啟動分析。
              </p>

              {/* 三分類檢視切換分頁 */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(
                  [
                    ["policyClause", `1. 保單條款（${bucketCounts.policyClause} 檔）`],
                    ["medicalDocs", `2. 診斷書／收據（${bucketCounts.medicalDocs} 檔）`],
                    ["insurerNotice", `3. 照會／拒賠函（${bucketCounts.insurerNotice} 檔）`],
                  ] as const
                ).map(([tabId, tabLabel]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setReviewTab(tabId)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      reviewTab === tabId
                        ? "border-brand-800 bg-brand-800 text-white shadow-sm"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {tabLabel}
                  </button>
                ))}
              </div>

              <textarea
                id="vision-batch-merged-review"
                rows={13}
                value={classifiedDrafts[reviewTab]}
                onChange={(e) => {
                  const val = e.target.value;
                  setClassifiedDrafts((prev) => ({ ...prev, [reviewTab]: val }));
                }}
                placeholder={`目前「${
                  TARGET_FIELD_OPTIONS.find((t) => t.id === reviewTab)?.label
                }」尚無歸類檔案（可於左側檔案卡調整「歸類至」按鈕）。`}
                className="mt-2.5 w-full flex-1 resize-y rounded-xl border border-indigo-300 bg-white p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />

              {lastAppliedNotice && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{lastAppliedNotice}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmClassifiedApply(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-300 bg-white px-4 py-2 text-xs font-bold text-brand-800 hover:bg-brand-50"
                >
                  僅依分類填入下方各格
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmClassifiedApply(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  <ArrowRightCircle className="h-4 w-4" />
                  依分類帶入各欄並立即分析
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
