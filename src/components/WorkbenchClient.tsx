"use client";

import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileUp,
  Loader2,
  RotateCcw,
  Scale,
  Shield,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { KnowledgeBasePanel } from "@/components/KnowledgeBasePanel";
import { ResultSections } from "@/components/ResultSections";
import { BUILT_IN_CASES } from "@/data/cases";
import { SYSTEM_DISCLAIMER } from "@/data/knowledgeBase";
import { analyzeClaim } from "@/lib/analyzer";
import { redactAllInputs } from "@/lib/piiRedactor";
import type { AnalyzeResponse, BuiltInCase, ScenarioType } from "@/types/claim";

const SCENARIO_OPTIONS: Array<{
  id: ScenarioType;
  label: string;
  desc: string;
  icon: typeof Stethoscope;
}> = [
  {
    id: "pre_visit",
    label: "【就醫／開單前健檢】",
    desc: "事前核對條款與 2-2-7 限制，降低自費後拒賠風險",
    icon: Stethoscope,
  },
  {
    id: "inquiry_consent",
    label: "【收到照會／要求簽同意書】",
    desc: "檢視照會補件與同意書放棄未來給付之紅線陷阱",
    icon: ClipboardCheck,
  },
  {
    id: "denied_reduced",
    label: "【已被拒賠／核減申覆】",
    desc: "拆解拒賠理由、比對函釋判決並產出正式申覆草稿",
    icon: Scale,
  },
];

export function WorkbenchClient() {
  const [activeTab, setActiveTab] = useState<"workbench" | "knowledge">("workbench");
  const [scenario, setScenario] = useState<ScenarioType>("inquiry_consent");
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);

  const [policyClause, setPolicyClause] = useState("");
  const [medicalDocs, setMedicalDocs] = useState("");
  const [insurerNotice, setInsurerNotice] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);

  const resultAnchorRef = useRef<HTMLDivElement | null>(null);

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

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setter(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  return (
    <div className="min-h-screen pb-14">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 text-white shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                理賠攻防與權益健檢助手
              </h1>
              <p className="text-[11px] text-slate-500">
                個資去識別化防線 → 條款優先拆解 → 核實知識庫比對 → 客觀醫病溝通與申覆草稿
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("workbench")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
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
              onClick={() => setActiveTab("knowledge")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === "knowledge"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              實務知識庫檢索
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {activeTab === "knowledge" ? (
          <KnowledgeBasePanel />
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
                      onClick={() => setScenario(opt.id)}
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
                    三、貼上或上傳案件文件（支援 .txt / .md 純文字匯入）
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    分析前系統會自動執行個資去識別化；若尚未取得保單條款，可直接留空，系統將自動標示「尚未提供條款文字」原則性警示。
                  </p>
                </div>

                {livePiiPreview.totalMasked > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    已偵測 {livePiiPreview.totalMasked} 處個資，分析時將自動遮罩
                  </div>
                )}
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                {/* Input 1: Policy Clause */}
                <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="policy-clause-input"
                      className="text-xs font-bold text-slate-900"
                    >
                      1. 保單條款（優先拆解）
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                      <FileUp className="h-3 w-3" />
                      匯入文字檔
                      <input
                        type="file"
                        accept=".txt,.md,.csv"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, setPolicyClause)}
                      />
                    </label>
                  </div>
                  <textarea
                    id="policy-clause-input"
                    rows={8}
                    value={policyClause}
                    onChange={(e) => setPolicyClause(e.target.value)}
                    placeholder="貼上住院醫療險、防癌險或手術險條款（是否限住院、有無 2-2-7 限制、手術／化療／放療定義與除外責任）。若未提供可留空..."
                    className="mt-2 w-full flex-1 resize-y rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                {/* Input 2: Medical Docs */}
                <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="medical-docs-input"
                      className="text-xs font-bold text-slate-900"
                    >
                      2. 診斷書／收據／醫囑
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                      <FileUp className="h-3 w-3" />
                      匯入文字檔
                      <input
                        type="file"
                        accept=".txt,.md,.csv"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, setMedicalDocs)}
                      />
                    </label>
                  </div>
                  <textarea
                    id="medical-docs-input"
                    rows={8}
                    value={medicalDocs}
                    onChange={(e) => setMedicalDocs(e.target.value)}
                    placeholder="貼上診斷名稱、治療經過、手術／雷射／放療次數、用藥名稱（如 Tamoxifen）及收據自費項目明細..."
                    className="mt-2 w-full flex-1 resize-y rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                {/* Input 3: Insurer Notice */}
                <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="insurer-notice-input"
                      className="text-xs font-bold text-slate-900"
                    >
                      3. 保險公司照會／拒賠說明
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                      <FileUp className="h-3 w-3" />
                      匯入文字檔
                      <input
                        type="file"
                        accept=".txt,.md,.csv"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, setInsurerNotice)}
                      />
                    </label>
                  </div>
                  <textarea
                    id="insurer-notice-input"
                    rows={8}
                    value={insurerNotice}
                    onChange={(e) => setInsurerNotice(e.target.value)}
                    placeholder="貼上理賠照會函、要求簽署同意書內容、核減或拒賠理由書（若為就醫前健檢可留空）..."
                    className="mt-2 w-full flex-1 resize-y rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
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
                      啟動個資去識別化與理賠攻防健檢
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
    </div>
  );
}
