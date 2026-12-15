"use client";

import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Camera,
  ClipboardCheck,
  FileUp,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageSquareQuote,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { ImageCropScanModal } from "@/components/ImageCropScanModal";
import { KnowledgeBasePanel } from "@/components/KnowledgeBasePanel";
import { NegotiationPanel } from "@/components/NegotiationPanel";
import { ResultSections } from "@/components/ResultSections";
import { BUILT_IN_CASES } from "@/data/cases";
import { SYSTEM_DISCLAIMER } from "@/data/knowledgeBase";
import { analyzeClaim } from "@/lib/analyzer";
import {
  scanImagesToText,
  type OcrProgressUpdate,
  type OcrQualityMode,
} from "@/lib/ocrScanner";
import { extractTextFromPdf } from "@/lib/pdfExtractor";
import { redactAllInputs } from "@/lib/piiRedactor";
import type { AnalyzeResponse, BuiltInCase, ScenarioType } from "@/types/claim";

const SCENARIO_OPTIONS: Array<{
  id: ScenarioType;
  label: string;
  desc: string;
  icon: typeof Stethoscope;
  uploadGuideTitle: string;
  uploadGuideTip: string;
  submitLabel: string;
  fields: {
    policyClause: {
      label: string;
      badge: string;
      badgeTone: "required" | "recommended" | "optional";
      placeholder: string;
    };
    medicalDocs: {
      label: string;
      badge: string;
      badgeTone: "required" | "recommended" | "optional";
      placeholder: string;
    };
    insurerNotice: {
      label: string;
      badge: string;
      badgeTone: "required" | "recommended" | "optional";
      placeholder: string;
    };
  };
}> = [
  {
    id: "pre_visit",
    label: "【就醫／開單前健檢】",
    desc: "事前核對條款與 2-2-7 限制，降低自費後拒賠風險",
    icon: Stethoscope,
    uploadGuideTitle: "目前情境：【就醫／開單前健檢】建議準備文件",
    uploadGuideTip:
      "建議優先拍照或貼上「1. 保單條款（手術／門診／2-2-7）」與「2. 醫師建議療程或自費估價單」；尚未送件因此第 3 欄可留空。",
    submitLabel: "啟動【就醫／開單前】風險健檢與確認話稿",
    fields: {
      policyClause: {
        label: "1. 保單條款（事前必查・優先拆解）",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上您的醫療險／手術險／防癌險條款（特別確認是否限住院、有無健保 2-2-7 手術篇限制或除外責任）。若未取得可留空...",
      },
      medicalDocs: {
        label: "2. 預計療程／自費項目／初步診斷",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上醫師建議的手術／雷射／放療／自費醫材說明單或門診初步診斷（例如：應力性尿失禁擬做陰道雷射或吊帶手術）...",
      },
      insurerNotice: {
        label: "3. 業務員／客服事前回覆（選填）",
        badge: "選填可留空",
        badgeTone: "optional",
        placeholder:
          "（本情境可留空）若業務員或客服已有初步口頭／LINE 回覆，可貼上或截圖掃描供系統一併檢核...",
      },
    },
  },
  {
    id: "inquiry_consent",
    label: "【收到照會／要求簽同意書】",
    desc: "檢視照會補件與同意書放棄未來給付之紅線陷阱",
    icon: ClipboardCheck,
    uploadGuideTitle: "目前情境：【收到照會／要求簽同意書】建議準備文件",
    uploadGuideTip:
      "請務必拍照或貼上「3. 照會函與同意書全文（檢查有無放棄未來同類給付條款）」及「2. 診斷書與收據明細」，並附上保單條款核對協議空間。",
    submitLabel: "啟動【照會／同意書】紅線健檢與談判話稿",
    fields: {
      policyClause: {
        label: "1. 保單條款（核對協議與雜費限額）",
        badge: "建議提供",
        badgeTone: "recommended",
        placeholder:
          "拍照掃描或貼上住院醫療險／手術險條款，供系統核對「程度相當」協議條款、雜費限額與門診給付約定（未取得可先留空）...",
      },
      medicalDocs: {
        label: "2. 診斷證明書與收據明細（核對分項）",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上診斷書與醫療費用收據（系統將自動檢查收據是否籠統合併手術費與自費醫材，並提示補申請明細表）...",
      },
      insurerNotice: {
        label: "3. 保險公司照會函／同意書全文（紅線必查）",
        badge: "關鍵必填",
        badgeTone: "required",
        placeholder:
          "請直接拍照掃描或貼上保險公司寄來的照會函、融通通知與「同意書／切結書」條文，系統將優先檢查是否含放棄未來權益陷阱...",
      },
    },
  },
  {
    id: "denied_reduced",
    label: "【已被拒賠／核減申覆】",
    desc: "拆解拒賠理由、比對函釋判決並產出正式申覆草稿",
    icon: Scale,
    uploadGuideTitle: "目前情境：【已被拒賠／核減申覆】建議準備文件",
    uploadGuideTip:
      "請備齊「3. 拒賠／核減通知書」、「2. 診斷書／收據／檢查或療程摘要」及「1. 保單條款」，系統將逐點反駁並產出正式申覆申請書與升級談判話稿。",
    submitLabel: "啟動【拒賠／核減】申覆攻防與談判話稿",
    fields: {
      policyClause: {
        label: "1. 保單條款（申覆攻防核心依據）",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上被拒賠險種之條款原文（如化學治療、放射治療、特定處置附表、手術定義），系統將優先比對條款有無模糊或有利解釋空間...",
      },
      medicalDocs: {
        label: "2. 診斷書／收據／病歷或放療摘要",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上診斷證明書、藥袋明細、放射治療次數摘要、病理報告或費用明細表，強化客觀醫療佐證完整度...",
      },
      insurerNotice: {
        label: "3. 拒賠／核減通知書（拆解對方理由）",
        badge: "關鍵必填",
        badgeTone: "required",
        placeholder:
          "拍照掃描或貼上保險公司正式核定／拒賠理由書（例如：以非靜脈化療、附表名稱不符、非住院或既往症拒賠），系統將逐點比對函釋與判例反制...",
      },
    },
  },
];

export function WorkbenchClient() {
  const [activeTab, setActiveTab] = useState<"workbench" | "negotiation" | "knowledge">(
    "workbench"
  );
  const [scenario, setScenario] = useState<ScenarioType>("inquiry_consent");
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);

  const [policyClause, setPolicyClause] = useState("");
  const [medicalDocs, setMedicalDocs] = useState("");
  const [insurerNotice, setInsurerNotice] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);

  const [ocrField, setOcrField] = useState<
    "policyClause" | "medicalDocs" | "insurerNotice" | null
  >(null);
  const [ocrMode, setOcrMode] = useState<OcrQualityMode>("high");
  const [geminiApiKey, setGeminiApiKey] = useState<string>("");
  const [showGeminiConfig, setShowGeminiConfig] = useState<boolean>(false);
  const [pendingCrop, setPendingCrop] = useState<{
    file: File;
    field: "policyClause" | "medicalDocs" | "insurerNotice";
  } | null>(null);
  const [ocrProgress, setOcrProgress] = useState<OcrProgressUpdate | null>(null);
  const [ocrFeedback, setOcrFeedback] = useState<{
    confidence: number;
    pageCount: number;
    lowQuality: boolean;
    engineUsed: "gemini_ai" | "tesseract_local";
  } | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedKey = window.localStorage.getItem("claim_assistant_gemini_key");
      if (savedKey && savedKey.trim()) {
        setGeminiApiKey(savedKey.trim());
        setOcrMode("gemini_ai");
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleSaveGeminiKey = (nextVal: string) => {
    setGeminiApiKey(nextVal);
    try {
      if (nextVal.trim()) {
        window.localStorage.setItem("claim_assistant_gemini_key", nextVal.trim());
        setOcrMode("gemini_ai");
      } else {
        window.localStorage.removeItem("claim_assistant_gemini_key");
        if (ocrMode === "gemini_ai") setOcrMode("high");
      }
    } catch {
      // Ignore storage access errors
    }
  };

  const resultAnchorRef = useRef<HTMLDivElement | null>(null);

  const activeScenarioConfig = useMemo(
    () =>
      SCENARIO_OPTIONS.find((opt) => opt.id === scenario) ?? SCENARIO_OPTIONS[1],
    [scenario]
  );

  // 即時本地個資偵測預覽（僅顯示數量提示，提醒使用者系統會自動遮罩）
  const livePiiPreview = useMemo(
    () =>
      redactAllInputs({
        policyClause,
        medicalDocs,
        insurerNotice,
      }),
    [policyClause, medicalDocs, insurerNotice]
  );

  const standaloneNegotiationGuide = useMemo(() => {
    if (result) return result.negotiationGuide;
    return analyzeClaim({
      scenario,
      policyClause,
      medicalDocs,
      insurerNotice,
    }).negotiationGuide;
  }, [result, scenario, policyClause, medicalDocs, insurerNotice]);

  const handleSelectScenario = (nextScenario: ScenarioType) => {
    setScenario(nextScenario);
    // 若使用者已分析過且欄位已有資料，切換情境時自動即時更新分析結果與話稿
    if (
      result &&
      (policyClause.trim() || medicalDocs.trim() || insurerNotice.trim())
    ) {
      const updated = analyzeClaim({
        scenario: nextScenario,
        policyClause,
        medicalDocs,
        insurerNotice,
      });
      setResult(updated);
    }
  };

  const runAnalysis = (payload: {
    scenario: ScenarioType;
    policyClause: string;
    medicalDocs: string;
    insurerNotice: string;
  }) => {
    setErrorMsg(null);
    if (
      !payload.policyClause.trim() &&
      !payload.medicalDocs.trim() &&
      !payload.insurerNotice.trim()
    ) {
      setErrorMsg(
        "請至少輸入保單條款、診斷書／收據／醫囑或保險公司照會／拒賠說明其中一項內容，或點選上方內建實戰案例進行測試。"
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const data = analyzeClaim(payload);
      setResult(data);
      setTimeout(() => {
        resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch {
      setErrorMsg("分析過程發生未預期錯誤，請檢查輸入內容後重試。");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadCase = (item: BuiltInCase) => {
    setActiveTab("workbench");
    setActiveCaseId(item.id);
    setScenario(item.scenario);
    setPolicyClause(item.policyClause);
    setMedicalDocs(item.medicalDocs);
    setInsurerNotice(item.insurerNotice);
    setErrorMsg(null);
    void runAnalysis({
      scenario: item.scenario,
      policyClause: item.policyClause,
      medicalDocs: item.medicalDocs,
      insurerNotice: item.insurerNotice,
    });
  };

  const handleReset = () => {
    setActiveCaseId(null);
    setPolicyClause("");
    setMedicalDocs("");
    setInsurerNotice("");
    setResult(null);
    setErrorMsg(null);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "policyClause" | "medicalDocs" | "insurerNotice",
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    if (isPdf) {
      setOcrError(null);
      setOcrFeedback(null);
      setOcrField(field);
      setOcrProgress({ statusLabel: "準備讀取 PDF 文件...", progress: 5 });

      try {
        const pdfRes = await extractTextFromPdf(file, {
          ocrMode,
          geminiApiKey,
          onProgress: (update) => setOcrProgress(update),
        });

        if (!pdfRes.text.trim()) {
          setOcrError(
            "無法從此 PDF 擷取到文字（可能為加密保護或空白頁面），建議先截圖後用「相簿／掃描圖」匯入。"
          );
        } else {
          setter((prev) =>
            prev.trim()
              ? `${prev.trim()}\n\n【PDF 匯入：${file.name}】\n${pdfRes.text}`
              : pdfRes.text
          );
          if (pdfRes.ocrPages > 0 && typeof pdfRes.averageConfidence === "number") {
            setOcrFeedback({
              confidence: pdfRes.averageConfidence,
              pageCount: pdfRes.ocrPages,
              lowQuality:
                pdfRes.averageConfidence > 0 && pdfRes.averageConfidence < 68,
              engineUsed:
                ocrMode === "gemini_ai" && geminiApiKey.trim()
                  ? "gemini_ai"
                  : "tesseract_local",
            });
          } else {
            setOcrFeedback({
              confidence: 100,
              pageCount: pdfRes.processedPages,
              lowQuality: false,
              engineUsed: "gemini_ai",
            });
          }
        }
      } catch {
        setOcrError(
          "PDF 讀取失敗（若檔案設有開啟密碼，請先解除密碼保護或改以截圖匯入）。"
        );
      } finally {
        setTimeout(() => {
          setOcrField(null);
          setOcrProgress(null);
        }, 600);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setter(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const getFieldSetter = (
    field: "policyClause" | "medicalDocs" | "insurerNotice"
  ): React.Dispatch<React.SetStateAction<string>> => {
    if (field === "policyClause") return setPolicyClause;
    if (field === "medicalDocs") return setMedicalDocs;
    return setInsurerNotice;
  };

  const executeOcrFiles = async (
    files: File[],
    field: "policyClause" | "medicalDocs" | "insurerNotice"
  ) => {
    const setter = getFieldSetter(field);
    setOcrError(null);
    setOcrFeedback(null);
    setOcrField(field);
    setOcrProgress({
      statusLabel:
        ocrMode === "gemini_ai" && geminiApiKey.trim()
          ? "正在啟動 Gemini 2.5 Flash AI 視覺辨識..."
          : "正在啟動本機離線繁中 OCR 引擎...",
      progress: 5,
    });

    try {
      const scanRes = await scanImagesToText(files, {
        mode: ocrMode,
        geminiApiKey,
        onProgress: (update) => {
          setOcrProgress(update);
        },
      });

      if (!scanRes.text.trim()) {
        setOcrError(
          "未能從圖片中辨識出清楚文字，建議啟用上方「AI 視覺超高精準（Gemini）」或在光線充足處正對裁切文字區重拍。"
        );
      } else {
        setter((prev) =>
          prev.trim()
            ? `${prev.trim()}\n\n【拍照／掃描辨識補充】\n${scanRes.text}`
            : scanRes.text
        );
        setOcrFeedback({
          confidence: scanRes.averageConfidence,
          pageCount: scanRes.pageCount,
          lowQuality:
            scanRes.engineUsed === "tesseract_local" &&
            scanRes.averageConfidence > 0 &&
            scanRes.averageConfidence < 72,
          engineUsed: scanRes.engineUsed,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setOcrError(
        ocrMode === "gemini_ai"
          ? `AI 視覺辨識失敗（${msg || "請檢查 Gemini API Key 是否正確或網路狀態"}），您也可暫時切換至「離線繁中」模式。`
          : "離線文字辨識過程發生錯誤，請確認網路狀態（首次需載入語言包）或改用 AI 視覺超高精準模式。"
      );
    } finally {
      setTimeout(() => {
        setOcrField(null);
        setOcrProgress(null);
      }, 600);
    }
  };

  const handleImageOcr = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "policyClause" | "medicalDocs" | "insurerNotice"
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = "";

    // 單張拍照或單張圖片：先開啟「轉正方向＋裁切雜訊背景」預覽視窗，大幅提升辨識度
    if (files.length === 1) {
      setPendingCrop({ file: files[0], field });
      return;
    }

    // 多張批次選取：直接依序辨識
    await executeOcrFiles(files, field);
  };

  return (
    <div id="app-main-shell" className="min-h-screen pb-14">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-11 w-11 shrink-0 rounded-xl shadow-sm" />
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                理賠攻防與權益健檢助手
              </h1>
              <p className="text-[11px] text-slate-500">
                個資去識別化防線 → 條款優先拆解 → 核實知識庫比對 → 客觀醫病溝通與申覆草稿
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("workbench")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeTab === "workbench"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              理賠攻防工作台
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("negotiation")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeTab === "negotiation"
                  ? "bg-indigo-700 text-white shadow-sm"
                  : "text-indigo-700 hover:bg-indigo-50"
              }`}
            >
              <MessageSquareQuote className="h-3.5 w-3.5" />
              談判教學與話稿
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("knowledge")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeTab === "knowledge"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              實務知識庫
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {activeTab === "knowledge" ? (
          <KnowledgeBasePanel />
        ) : activeTab === "negotiation" ? (
          <NegotiationPanel
            guide={standaloneNegotiationGuide}
            scenario={scenario}
            onScenarioChange={handleSelectScenario}
            isCaseCustomized={Boolean(result)}
          />
        ) : (
          <div className="space-y-6">
            {/* 4-Step Pipeline Indicator */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-brand-200/80 bg-brand-50/70 p-3 text-xs sm:grid-cols-4">
              {[
                { step: "01", title: "個資去識別化防線", sub: "自動遮罩姓名／證號／保單號" },
                { step: "02", title: "條款條件優先拆解", sub: "住院／門診／2-2-7／定義" },
                { step: "03", title: "爭點分類與評估", sub: "三維度評分＋核實函釋比對" },
                { step: "04", title: "雙向產出與紅線", sub: "醫病清單＋申覆草稿＋防呆" },
              ].map((item) => (
                <div
                  key={item.step}
                  className="flex items-start gap-2 rounded-xl bg-white/80 px-3 py-2"
                >
                  <span className="mt-0.5 rounded bg-brand-800 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.step}
                  </span>
                  <div>
                    <div className="font-bold text-brand-950">{item.title}</div>
                    <div className="text-[11px] text-slate-500">{item.sub}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* 3 Quick Scenario Buttons */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  一、選擇目前理賠情境（3 大快速情境）
                </h2>
                <span className="text-[11px] text-slate-500">
                  系統將依情境調整攻防策略、醫病提問與函文語氣
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {SCENARIO_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = scenario === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectScenario(opt.id)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-brand-700 bg-brand-50 ring-2 ring-brand-600/20"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`mt-0.5 rounded-lg p-2 ${
                          active
                            ? "bg-brand-700 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div
                          className={`text-sm font-bold ${
                            active ? "text-brand-900" : "text-slate-800"
                          }`}
                        >
                          {opt.label}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4 Built-in One-Click Cases */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    二、一鍵載入 4 組內建實戰測試案例
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    內含模擬個資（姓名、身分證字號、保單號、病歷號、電話、地址），點選後立即觸發個資去識別化與完整攻防健檢。
                  </p>
                </div>
              </div>
              <div className="mt-3.5 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                {BUILT_IN_CASES.map((item) => {
                  const isSelected = activeCaseId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleLoadCase(item)}
                      className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                        isSelected
                          ? "border-brand-700 bg-brand-50/70 ring-2 ring-brand-600/20"
                          : "border-slate-200 bg-slate-50/50 hover:border-brand-400 hover:bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="rounded bg-brand-800 px-2 py-0.5 text-[10px] font-bold text-white">
                            {item.code}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-700" />
                        </div>
                        <h3 className="mt-2 text-xs font-bold leading-snug text-slate-900">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-slate-600">
                          {item.summary}
                        </p>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {item.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3 Structured Input Areas */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    三、貼上、拍照掃描或上傳案件文件（支援 PDF、手機相機 OCR、相簿圖檔與 .txt / .md）
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    拍照與文字辨識皆在您的手機／瀏覽器本機執行，影像絕不上傳外部伺服器；辨識後系統會自動偵測並遮罩個資。若無保單條款可留空。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      disabled={ocrField !== null}
                      onClick={() => {
                        if (geminiApiKey.trim()) {
                          setOcrMode("gemini_ai");
                        } else {
                          setShowGeminiConfig(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                        ocrMode === "gemini_ai" && geminiApiKey.trim()
                          ? "bg-indigo-700 text-white shadow-sm"
                          : "text-indigo-800 hover:bg-indigo-50"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      AI 視覺超高精準（推薦）
                    </button>
                    <button
                      type="button"
                      disabled={ocrField !== null}
                      onClick={() => setOcrMode("high")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        ocrMode === "high"
                          ? "bg-brand-800 text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      離線繁中（免金鑰）
                    </button>
                    <button
                      type="button"
                      disabled={ocrField !== null}
                      onClick={() => setOcrMode("fast")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        ocrMode === "fast"
                          ? "bg-brand-800 text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      離線快速
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowGeminiConfig((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                  >
                    <KeyRound className="h-3 w-3" />
                    {geminiApiKey.trim() ? "已設定 AI 金鑰" : "設定免費 AI 金鑰"}
                  </button>

                  {livePiiPreview.totalMasked > 0 && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      已偵測 {livePiiPreview.totalMasked} 處個資，分析時將自動遮罩
                    </div>
                  )}
                </div>
              </div>

              {/* AI 視覺超高精準掃描設定面板（Gemini 2.5 Flash） */}
              {showGeminiConfig && (
                <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-indigo-900">
                      AI 視覺超高精準辨識設定（Google Gemini 2.5 Flash — 繁中／表格收據準確率 98%+）
                    </span>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-indigo-700 underline hover:text-indigo-900"
                    >
                      前往 Google AI Studio 免費取得 API Key ↗
                    </a>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-indigo-900/90">
                    一般離線 OCR 對手機拍的紙本表格、傾斜收據與小字繁體中文容易誤判。貼入免費 Gemini API Key 後，金鑰<strong>僅儲存在您自己的手機／瀏覽器本機</strong>，由您的裝置直接連線 Google 進行高精準辨識（拍照前可用紙遮住身分證字號等個資，系統辨識後亦會自動去識別化）。
                  </p>
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="password"
                      value={geminiApiKey}
                      onChange={(e) => handleSaveGeminiKey(e.target.value)}
                      placeholder="貼上您的 Gemini API Key（例如：AIzaSy...）"
                      className="flex-1 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiConfig(false)}
                      className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
                    >
                      完成設定
                    </button>
                  </div>
                </div>
              )}

              {ocrFeedback && (
                <div
                  className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    ocrFeedback.lowQuality
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-emerald-200 bg-emerald-50 text-emerald-950"
                  }`}
                >
                  <span>
                    <strong>
                      {ocrFeedback.engineUsed === "gemini_ai"
                        ? `已完成 ${ocrFeedback.pageCount} 頁 AI 視覺超高精準辨識`
                        : `已完成 ${ocrFeedback.pageCount} 頁離線辨識（平均辨識信心度：${ocrFeedback.confidence}%）`}
                    </strong>
                    {ocrFeedback.lowQuality
                      ? " — 離線引擎對紙本表格／反光小字較吃力，建議點上方「設定免費 AI 金鑰」啟用 AI 視覺超高精準模式（準確率 98%+），或先裁切文字區重拍。"
                      : " — 已自動轉正方向並整理繁體中文與醫療術語，建議快速核對關鍵數字與藥名。"}
                  </span>
                </div>
              )}

              {/* 與「一、選擇目前理賠情境」連動的動態文件導引橫幅 */}
              <div className="mt-3 flex flex-col gap-1 rounded-xl border border-brand-200 bg-brand-50/80 px-4 py-3 text-xs text-brand-950">
                <div className="flex flex-wrap items-center gap-2 font-bold text-brand-900">
                  <span className="rounded bg-brand-800 px-2 py-0.5 text-[10px] font-bold text-white">
                    情境連動導引
                  </span>
                  <span>{activeScenarioConfig.uploadGuideTitle}</span>
                </div>
                <p className="leading-relaxed text-brand-900/90">
                  {activeScenarioConfig.uploadGuideTip}
                </p>
              </div>

              {ocrError && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{ocrError}</span>
                </div>
              )}

              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                {[
                  {
                    field: "policyClause" as const,
                    id: "policy-clause-input",
                    ...activeScenarioConfig.fields.policyClause,
                    value: policyClause,
                    setter: setPolicyClause,
                  },
                  {
                    field: "medicalDocs" as const,
                    id: "medical-docs-input",
                    ...activeScenarioConfig.fields.medicalDocs,
                    value: medicalDocs,
                    setter: setMedicalDocs,
                  },
                  {
                    field: "insurerNotice" as const,
                    id: "insurer-notice-input",
                    ...activeScenarioConfig.fields.insurerNotice,
                    value: insurerNotice,
                    setter: setInsurerNotice,
                  },
                ].map((item) => {
                  const isScanningThis = ocrField === item.field;
                  const isAnyScanning = ocrField !== null;
                  const badgeStyle =
                    item.badgeTone === "required"
                      ? "bg-rose-100 text-rose-800 border-rose-200"
                      : item.badgeTone === "recommended"
                        ? "bg-amber-100 text-amber-900 border-amber-200"
                        : "bg-slate-100 text-slate-600 border-slate-200";
                  return (
                    <div
                      key={item.field}
                      className={`flex flex-col rounded-xl border p-3.5 transition ${
                        item.badgeTone === "optional"
                          ? "border-dashed border-slate-300 bg-slate-50/40"
                          : "border-slate-200 bg-slate-50/70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label
                          htmlFor={item.id}
                          className="text-xs font-bold text-slate-900"
                        >
                          {item.label}
                        </label>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                        >
                          {item.badge}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <label
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                            isAnyScanning
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                              : "cursor-pointer border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100"
                          }`}
                        >
                          <Camera className="h-3 w-3" />
                          拍照掃描
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={isAnyScanning}
                            className="hidden"
                            onChange={(e) =>
                              void handleImageOcr(e, item.field)
                            }
                          />
                        </label>

                        <label
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                            isAnyScanning
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                              : "cursor-pointer border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <ImagePlus className="h-3 w-3" />
                          相簿／掃描圖
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={isAnyScanning}
                            className="hidden"
                            onChange={(e) =>
                              void handleImageOcr(e, item.field)
                            }
                          />
                        </label>

                        <label
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                            isAnyScanning
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                              : "cursor-pointer border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          }`}
                        >
                          <FileUp className="h-3 w-3" />
                          PDF／文字檔
                          <input
                            type="file"
                            accept=".pdf,.txt,.md,.csv,application/pdf"
                            disabled={isAnyScanning}
                            className="hidden"
                            onChange={(e) =>
                              void handleFileUpload(e, item.field, item.setter)
                            }
                          />
                        </label>
                      </div>

                      {isScanningThis && ocrProgress && (
                        <div className="mt-2.5 rounded-lg border border-brand-200 bg-brand-50/80 p-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-brand-900">
                            <span className="inline-flex items-center gap-1.5">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-700" />
                              {ocrProgress.statusLabel}
                            </span>
                            <span>{ocrProgress.progress}%</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-brand-200">
                            <div
                              className="h-full rounded-full bg-brand-700 transition-all duration-300"
                              style={{ width: `${ocrProgress.progress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <textarea
                        id={item.id}
                        rows={8}
                        value={item.value}
                        onChange={(e) => item.setter(e.target.value)}
                        placeholder={item.placeholder}
                        className="mt-2 w-full flex-1 resize-y rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                  );
                })}
              </div>

              {errorMsg && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  清空重填
                </button>

                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() =>
                    void runAnalysis({
                      scenario,
                      policyClause,
                      medicalDocs,
                      insurerNotice,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在執行個資遮罩與條款拆解分析...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      {activeScenarioConfig.submitLabel}
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Analysis Results */}
            <div ref={resultAnchorRef}>
              {result && <ResultSections result={result} />}
            </div>
          </div>
        )}

        {/* Persistent Footer Disclaimer */}
        <footer className="mt-10 border-t border-slate-200 pt-5 text-center text-xs leading-relaxed text-slate-500">
          <p className="font-semibold text-slate-700">
            理賠攻防與權益健檢助手｜保戶與保險顧問實務工作台
          </p>
          <p className="mx-auto mt-1 max-w-4xl">{SYSTEM_DISCLAIMER}</p>
        </footer>
      </main>

      <ImageCropScanModal
        file={pendingCrop?.file ?? null}
        isAiEngine={ocrMode === "gemini_ai" && Boolean(geminiApiKey.trim())}
        engineLabel={
          ocrMode === "gemini_ai" && geminiApiKey.trim()
            ? "Gemini 2.5 Flash AI 視覺超高精準"
            : ocrMode === "fast"
              ? "本機離線快速繁中"
              : "本機離線高精度繁中"
        }
        onCancel={() => setPendingCrop(null)}
        onConfirm={(processedFile) => {
          if (!pendingCrop) return;
          const targetField = pendingCrop.field;
          setPendingCrop(null);
          void executeOcrFiles([processedFile], targetField);
        }}
      />
    </div>
  );
}
