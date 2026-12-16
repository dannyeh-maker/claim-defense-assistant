"use client";

import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  FlaskConical,
  FolderOpen,
  Loader2,
  MessageSquareQuote,
  RotateCcw,
  Save,
  Scale,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { OpenCasesModal, SaveCaseModal } from "@/components/CaseStorageModals";
import { DemoCasesModal } from "@/components/DemoCasesModal";
import { KnowledgeBasePanel } from "@/components/KnowledgeBasePanel";
import { NegotiationPanel } from "@/components/NegotiationPanel";
import { ResultSections } from "@/components/ResultSections";
import { VisionScannerPanel } from "@/components/VisionScannerPanel";
import { SYSTEM_DISCLAIMER } from "@/data/knowledgeBase";
import { analyzeClaim } from "@/lib/analyzer";
import { APP_VERSION_LABEL } from "@/lib/appVersion";
import {
  deleteCaseRecord,
  loadSavedCases,
  renameCaseRecord,
  saveCaseRecord,
  type SavedCaseRecord,
} from "@/lib/caseStorage";
import { redactAllInputs } from "@/lib/piiRedactor";
import type { AnalyzeResponse, BuiltInCase, ScenarioType } from "@/types/claim";
import type { ClassifiedVisionBatch } from "@/types/vision";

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
      "建議優先使用上方 Multimodal Vision 掃描或貼上「1. 保單條款（手術／門診／2-2-7）」與「2. 醫師建議療程或自費估價單」；尚未送件因此第 3 欄可留空。",
    submitLabel: "啟動【就醫／開單前】風險健檢與確認話稿",
    fields: {
      policyClause: {
        label: "1. 保單條款（事前必查・優先拆解）",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入醫療險／手術險／防癌險條款（特別確認是否限住院、有無健保 2-2-7 限制或除外責任）。若未取得可留空...",
      },
      medicalDocs: {
        label: "2. 預計療程／自費項目／初步診斷",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入醫師建議的手術／雷射／放療／自費醫材說明單或門診初步診斷...",
      },
      insurerNotice: {
        label: "3. 業務員／客服事前回覆（選填）",
        badge: "選填可留空",
        badgeTone: "optional",
        placeholder:
          "（本情境可留空）若業務員或客服已有初步口頭／LINE 回覆，可貼上供系統一併檢核...",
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
      "請務必透過上方 Multimodal Vision 上傳或貼上「3. 照會函與同意書全文（檢查有無放棄未來同類給付條款）」及「2. 診斷書與收據明細」，並附上保單條款核對協議空間。",
    submitLabel: "啟動【照會／同意書】紅線健檢與談判話稿",
    fields: {
      policyClause: {
        label: "1. 保單條款（核對協議與雜費限額）",
        badge: "建議提供",
        badgeTone: "recommended",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入住院醫療險／手術險條款，供系統核對「程度相當」協議條款與雜費限額（未取得可先留空）...",
      },
      medicalDocs: {
        label: "2. 診斷證明書與收據明細（核對分項）",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入診斷書與醫療費用收據（系統將自動檢查收據是否分列手術費與自費醫材）...",
      },
      insurerNotice: {
        label: "3. 保險公司照會函／同意書全文（紅線必查）",
        badge: "關鍵必填",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入保險公司照會函、融通通知與「同意書／切結書」條文，系統將優先檢查是否含放棄未來權益陷阱...",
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
          "貼上或由上方 Multimodal Vision 帶入被拒賠險種之條款原文（如化學治療、放射治療、特定處置附表、手術定義）...",
      },
      medicalDocs: {
        label: "2. 診斷書／收據／病歷或放療摘要",
        badge: "優先提供",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入診斷證明書、藥袋明細、放射治療次數摘要、病理報告或費用明細表...",
      },
      insurerNotice: {
        label: "3. 拒賠／核減通知書（拆解對方理由）",
        badge: "關鍵必填",
        badgeTone: "required",
        placeholder:
          "貼上或由上方 Multimodal Vision 帶入保險公司正式核定／拒賠理由書，系統將逐點比對函釋與判例反制...",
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
  const [demoCasesOpen, setDemoCasesOpen] = useState(false);

  const [policyClause, setPolicyClause] = useState("");
  const [medicalDocs, setMedicalDocs] = useState("");
  const [insurerNotice, setInsurerNotice] = useState("");
  const [lastVisionSummary, setLastVisionSummary] = useState("");

  const [savedCases, setSavedCases] = useState<SavedCaseRecord[]>([]);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [activeSavedName, setActiveSavedName] = useState<string>("");
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [openModalOpen, setOpenModalOpen] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);

  const resultAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSavedCases(loadSavedCases());
  }, []);

  const activeScenarioConfig = useMemo(
    () => SCENARIO_OPTIONS.find((opt) => opt.id === scenario) ?? SCENARIO_OPTIONS[1],
    [scenario]
  );

  // 即時本地個資偵測預覽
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

  const handleVisionAutoFillBatch = (batch: ClassifiedVisionBatch) => {
    const summaryParts = [
      batch.policyClause,
      batch.medicalDocs,
      batch.insurerNotice,
    ].filter((s) => s.trim().length > 0);
    if (summaryParts.length > 0) {
      setLastVisionSummary(summaryParts.join("\n\n"));
    }
    if (batch.policyClause.trim()) setPolicyClause(batch.policyClause.trim());
    if (batch.medicalDocs.trim()) setMedicalDocs(batch.medicalDocs.trim());
    if (batch.insurerNotice.trim()) setInsurerNotice(batch.insurerNotice.trim());
  };

  const handleConfirmVisionApplyBatch = (batch: ClassifiedVisionBatch) => {
    const nextPolicy = batch.policyClause.trim() || policyClause;
    const nextMedical = batch.medicalDocs.trim() || medicalDocs;
    const nextNotice = batch.insurerNotice.trim() || insurerNotice;

    const summaryParts = [
      batch.policyClause,
      batch.medicalDocs,
      batch.insurerNotice,
    ].filter((s) => s.trim().length > 0);
    if (summaryParts.length > 0) {
      setLastVisionSummary(summaryParts.join("\n\n"));
    }

    setPolicyClause(nextPolicy);
    setMedicalDocs(nextMedical);
    setInsurerNotice(nextNotice);

    runAnalysis({
      scenario,
      policyClause: nextPolicy,
      medicalDocs: nextMedical,
      insurerNotice: nextNotice,
    });
  };

  const handleLoadCase = (item: BuiltInCase) => {
    setActiveTab("workbench");
    setActiveCaseId(item.id);
    setScenario(item.scenario);
    setPolicyClause(item.policyClause);
    setMedicalDocs(item.medicalDocs);
    setInsurerNotice(item.insurerNotice);
    setErrorMsg(null);
    runAnalysis({
      scenario: item.scenario,
      policyClause: item.policyClause,
      medicalDocs: item.medicalDocs,
      insurerNotice: item.insurerNotice,
    });
  };

  const handleReset = () => {
    setActiveCaseId(null);
    setActiveSavedId(null);
    setActiveSavedName("");
    setPolicyClause("");
    setMedicalDocs("");
    setInsurerNotice("");
    setLastVisionSummary("");
    setResult(null);
    setErrorMsg(null);
    setStorageNotice(null);
  };

  const handleOpenSaveModal = () => {
    setErrorMsg(null);
    if (!policyClause.trim() && !medicalDocs.trim() && !insurerNotice.trim()) {
      setErrorMsg("目前尚無任何已輸入之條款或單據內容，無法儲存空白個案。");
      return;
    }
    setSaveModalOpen(true);
  };

  const handleSaveCase = (name: string, overwriteId?: string) => {
    const { record, allCases, piiMaskedCount } = saveCaseRecord({
      name,
      scenario,
      policyClause,
      medicalDocs,
      insurerNotice,
      visionSummary: lastVisionSummary,
      result,
      overwriteId,
    });
    setSavedCases(allCases);
    setActiveSavedId(record.id);
    setActiveSavedName(record.name);
    setStorageNotice(
      `已儲存個案「${record.name}」${
        piiMaskedCount > 0 ? `（儲存前已自動遮罩 ${piiMaskedCount} 處個資）` : "（已完成個資檢核）"
      }，下次可點「開啟舊檔」一鍵叫出。`
    );
  };

  const handleLoadSavedRecord = (record: SavedCaseRecord) => {
    setActiveTab("workbench");
    setActiveCaseId(null);
    setActiveSavedId(record.id);
    setActiveSavedName(record.name);
    setScenario(record.scenario);
    setPolicyClause(record.policyClause);
    setMedicalDocs(record.medicalDocs);
    setInsurerNotice(record.insurerNotice);
    setLastVisionSummary(record.visionSummary);
    setResult(record.result);
    setErrorMsg(null);
    setStorageNotice(
      `已載入舊檔「${record.name}」${
        record.result ? "（已直接還原最近一次分析結果，您也可修改後重新分析）" : "（已還原輸入欄位）"
      }。`
    );
    if (record.result) {
      setTimeout(() => {
        resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  };

  const handleRenameSavedRecord = (id: string, newName: string) => {
    const { allCases, error } = renameCaseRecord(id, newName);
    if (error) return error;
    setSavedCases(allCases);
    if (activeSavedId === id) {
      setActiveSavedName(newName.trim());
    }
    return undefined;
  };

  const handleDeleteSavedRecord = (id: string) => {
    const next = deleteCaseRecord(id);
    setSavedCases(next);
    if (activeSavedId === id) {
      setActiveSavedId(null);
      setActiveSavedName("");
    }
  };

  const handlePlainTextUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setter(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
  };

  return (
    <div id="app-main-shell" className="min-h-screen pb-14">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-11 w-11 shrink-0 rounded-xl shadow-sm" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  理賠攻防與權益健檢助手
                </h1>
                <span className="rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-800">
                  {APP_VERSION_LABEL}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Multimodal Vision 單據解析 → 個資去識別化 → 條款優先拆解 → 談判話稿與申覆草稿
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
          <KnowledgeBasePanel onLoadCase={handleLoadCase} />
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
                { step: "04", title: "產出、話稿與紅線", sub: "醫病清單＋申覆＋談判話稿" },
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
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    一、選擇目前理賠情境（3 大快速情境）
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    系統將依情境動態連動下方建議文件、攻防策略與談判話稿
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-brand-700" />
                    開啟舊檔（{savedCases.length}）
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenSaveModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <Save className="h-3.5 w-3.5" />
                    儲存個案
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoCasesOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    載入示範案例（4 組）
                  </button>
                </div>
              </div>

              {storageNotice && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{storageNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStorageNotice(null)}
                    className="text-[11px] text-emerald-700 underline hover:text-emerald-900"
                  >
                    關閉
                  </button>
                </div>
              )}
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

            {/* Multimodal Vision AI 單據視覺解析與人工覆核區 */}
            <VisionScannerPanel
              onAutoFillBatch={handleVisionAutoFillBatch}
              onConfirmApplyBatch={handleConfirmVisionApplyBatch}
            />

            {/* 3 Structured Text Input Areas */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    二、案件文件文字主分析區（可由上方 Vision 自動帶入，或直接貼上／匯入 .txt）
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    執行分析前系統皆會再次執行個資去識別化；若尚未取得保單條款可留空，系統將明確標示原則性分析警示。
                  </p>
                </div>

                {livePiiPreview.totalMasked > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    已偵測 {livePiiPreview.totalMasked} 處個資，分析時將自動遮罩
                  </div>
                )}
              </div>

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
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                          >
                            {item.badge}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100">
                            <FileUp className="h-3 w-3" />
                            .txt
                            <input
                              type="file"
                              accept=".txt,.md,.csv"
                              className="hidden"
                              onChange={(e) => handlePlainTextUpload(e, item.setter)}
                            />
                          </label>
                        </div>
                      </div>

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
                <div className="flex flex-wrap items-center gap-2">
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
                    onClick={handleOpenSaveModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <Save className="h-3.5 w-3.5" />
                    儲存個案
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-brand-700" />
                    開啟舊檔（{savedCases.length}）
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() =>
                    runAnalysis({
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

      <DemoCasesModal
        open={demoCasesOpen}
        activeCaseId={activeCaseId}
        onClose={() => setDemoCasesOpen(false)}
        onSelectCase={handleLoadCase}
      />

      <SaveCaseModal
        open={saveModalOpen}
        savedCases={savedCases}
        initialName={activeSavedName || undefined}
        onClose={() => setSaveModalOpen(false)}
        onSave={handleSaveCase}
      />

      <OpenCasesModal
        open={openModalOpen}
        savedCases={savedCases}
        activeSavedId={activeSavedId}
        onClose={() => setOpenModalOpen(false)}
        onLoadRecord={handleLoadSavedRecord}
        onRenameRecord={handleRenameSavedRecord}
        onDeleteRecord={handleDeleteSavedRecord}
        onImportedCases={(allCases, importedCount) => {
          setSavedCases(allCases);
          setStorageNotice(`已匯入 ${importedCount} 筆備份個案至本機清單。`);
        }}
      />
    </div>
  );
}
