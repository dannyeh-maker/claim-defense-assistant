"use client";

import {
  AlertOctagon,
  AlertTriangle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileCheck2,
  FileText,
  Gavel,
  Info,
  Landmark,
  MessageSquareQuote,
  PhoneCall,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { DoctorPrintModal } from "@/components/DoctorPrintModal";
import type {
  AnalyzeResponse,
  AssessmentLevel,
  EvaluationDimension,
  VerificationCategory,
  VerificationReference,
} from "@/types/claim";

interface ResultSectionsProps {
  result: AnalyzeResponse;
}

function levelBadgeStyle(level: AssessmentLevel): string {
  switch (level) {
    case "高":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "中":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "低":
      return "bg-rose-50 text-rose-800 border-rose-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-300";
  }
}

function barColor(level: AssessmentLevel): string {
  switch (level) {
    case "高":
      return "bg-emerald-600";
    case "中":
      return "bg-amber-500";
    case "低":
      return "bg-rose-600";
    default:
      return "bg-slate-400";
  }
}

function DimensionCard({ dim }: { dim: EvaluationDimension }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-900">{dim.label}</span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${levelBadgeStyle(
            dim.level
          )}`}
        >
          {dim.level}
          {dim.level !== "待補件確認" ? `（${dim.score} 分）` : ""}
        </span>
      </div>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor(dim.level)}`}
          style={{ width: `${dim.level === "待補件確認" ? 0 : dim.score}%` }}
        />
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{dim.rationale}</p>
    </div>
  );
}

const VERIFICATION_CATEGORY_META: Array<{
  id: VerificationCategory;
  label: string;
  badgeClass: string;
  buttonClass: string;
  icon: typeof Scale;
}> = [
  {
    id: "court",
    label: "法院判決／判例",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
    buttonClass:
      "border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-100",
    icon: Gavel,
  },
  {
    id: "law",
    label: "保險法／消保法／金保法",
    badgeClass: "bg-brand-100 text-brand-900 border-brand-200",
    buttonClass:
      "border-brand-300 bg-brand-50/70 text-brand-950 hover:bg-brand-100",
    icon: Scale,
  },
  {
    id: "ruling",
    label: "金管會／公會函釋",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-200",
    buttonClass:
      "border-emerald-300 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100",
    icon: Landmark,
  },
  {
    id: "ombudsman",
    label: "金融消費評議見解",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-200",
    buttonClass:
      "border-indigo-300 bg-indigo-50/70 text-indigo-950 hover:bg-indigo-100",
    icon: BookOpenCheck,
  },
  {
    id: "medical",
    label: "醫療與健保標準指引",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-200",
    buttonClass:
      "border-teal-300 bg-teal-50/70 text-teal-950 hover:bg-teal-100",
    icon: Stethoscope,
  },
];

export function ResultSections({ result }: ResultSectionsProps) {
  const [showRedactedPreview, setShowRedactedPreview] = useState(false);
  const [copiedDoctor, setCopiedDoctor] = useState(false);
  const [copiedAppeal, setCopiedAppeal] = useState(false);
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printModalTab, setPrintModalTab] = useState<"full_report" | "doctor_slip">(
    "full_report"
  );

  const openPrintView = (tab: "full_report" | "doctor_slip") => {
    setPrintModalTab(tab);
    setPrintModalOpen(true);
  };

  const handleCopy = async (text: string, target: "doctor" | "appeal") => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "doctor") {
        setCopiedDoctor(true);
        setTimeout(() => setCopiedDoctor(false), 2000);
      } else {
        setCopiedAppeal(true);
        setTimeout(() => setCopiedAppeal(false), 2000);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyScript = async (scriptId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScriptId(scriptId);
      setTimeout(() => setCopiedScriptId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyRef = async (ref: VerificationReference) => {
    try {
      await navigator.clipboard.writeText(ref.searchQuery);
      setCopiedRefId(ref.id);
      setTimeout(() => setCopiedRefId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* 結果區塊快速跳轉列（含醒目的談判話稿快捷按鈕） */}
      <div className="sticky top-[68px] z-20 flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
        <span className="px-2 text-[11px] font-bold text-slate-500">快速跳轉：</span>
        {[
          { href: "#sec-pii", label: "1. 個資遮罩", highlight: false },
          { href: "#sec-clause", label: "2. 條款拆解", highlight: false },
          { href: "#sec-dispute", label: "3. 風險與策略", highlight: false },
          { href: "#sec-verify", label: "核實依據連結", highlight: false },
          { href: "#sec-doctor", label: "4A. 醫師清單", highlight: false },
          { href: "#sec-appeal", label: "4B. 申覆草稿", highlight: false },
          { href: "#sec-negotiation", label: "★ 4C. 談判教學與話稿", highlight: true },
          { href: "#sec-redline", label: "防呆紅線", highlight: false },
        ].map((nav) => (
          <a
            key={nav.href}
            href={nav.href}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              nav.highlight
                ? "bg-indigo-700 text-white shadow-sm hover:bg-indigo-800"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {nav.label}
          </a>
        ))}
        <button
          type="button"
          onClick={() => openPrintView("full_report")}
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-brand-900"
        >
          <Printer className="h-3.5 w-3.5" />
          完整報告列印／生成 PDF
        </button>
      </div>

      {/* 1. 個資去識別化防線 */}
      <section id="sec-pii" className="scroll-mt-32 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-emerald-600 p-2 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-emerald-950">
                  步驟 1｜個資去識別化防線（PII Redaction）
                </h2>
                <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  已自動遮罩 {result.redaction.totalMasked} 處個資
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-emerald-900">
                {result.redaction.protectionNotice}
              </p>
              {result.redaction.summaryByCategory.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {result.redaction.summaryByCategory.map((item) => (
                    <span
                      key={item.category}
                      className="rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                    >
                      {item.category}：{item.count} 處 → {item.placeholder}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRedactedPreview((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 transition hover:bg-emerald-100"
          >
            {showRedactedPreview ? (
              <>
                收合去識別化原文
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                檢視去識別化原文
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        {showRedactedPreview && (
          <div className="mt-4 grid gap-3 border-t border-emerald-200 pt-4 md:grid-cols-3">
            {[
              { label: "保單條款（去識別化）", text: result.redaction.policyClause.redactedText },
              { label: "診斷書／收據／醫囑（去識別化）", text: result.redaction.medicalDocs.redactedText },
              { label: "保險公司照會／拒賠說明（去識別化）", text: result.redaction.insurerNotice.redactedText },
            ].map((block) => (
              <div
                key={block.label}
                className="rounded-xl border border-emerald-200 bg-white p-3"
              >
                <div className="text-[11px] font-bold text-emerald-900">{block.label}</div>
                <pre className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-600">
                  {block.text.trim() || "（未輸入此欄內容）"}
                </pre>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. 條款條件優先拆解 */}
      <section id="sec-clause" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
          <FileCheck2 className="h-5 w-5 text-brand-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              步驟 2｜條款條件優先拆解（Clause-First）
            </h2>
            <p className="text-xs text-slate-500">
              所有理賠攻防均以保單條款原文為第一優先判準，絕不擅自假設未提供之條款。
            </p>
          </div>
        </div>

        {!result.clauseAnalysis.hasClauseText && result.clauseAnalysis.warningBanner && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-bold">{result.clauseAnalysis.warningBanner}</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                系統偵測到您尚未輸入保單條款文字。以下分析僅能就一般法規與常見爭議脈絡提供原則性方向，請補齊實際保單條款（特別是名詞定義、手術表與除外責任）後再次健檢。
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-xs font-semibold text-slate-500">住院／門診場域要件</div>
            <div className="mt-1 text-sm font-bold text-brand-900">
              {result.clauseAnalysis.settingRequirement.label}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {result.clauseAnalysis.settingRequirement.detail}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-xs font-semibold text-slate-500">手術表／健保支付標準與協議條款</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {result.clauseAnalysis.surgeryStandard.hasNhi227 && (
                <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                  限健保 2-2-7 手術篇
                </span>
              )}
              {result.clauseAnalysis.surgeryStandard.hasNhi226 && (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  提及 2-2-6 處置區分
                </span>
              )}
              {result.clauseAnalysis.surgeryStandard.hasSpecificTable && (
                <span className="rounded-md bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-800">
                  具附表／特定處置表
                </span>
              )}
              {result.clauseAnalysis.surgeryStandard.hasEquivalenceClause && (
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  具「程度相當」協議條款
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {result.clauseAnalysis.surgeryStandard.detail}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="text-xs font-bold text-slate-800">「手術」定義檢核</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {result.clauseAnalysis.explicitDefinitions.surgery}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="text-xs font-bold text-slate-800">「化學治療」定義檢核</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {result.clauseAnalysis.explicitDefinitions.chemotherapy}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="text-xs font-bold text-slate-800">「放射治療／特定處置」檢核</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {result.clauseAnalysis.explicitDefinitions.radiotherapy}
            </p>
          </div>
        </div>

        {result.clauseAnalysis.explicitDefinitions.exclusions.length > 0 && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <span className="font-bold text-slate-900">除外責任提示：</span>
            {result.clauseAnalysis.explicitDefinitions.exclusions.join(" ")}
          </div>
        )}
      </section>

      {/* 3. 爭點與風險卡片 + 三維評估 + 攻防策略 + 引用知識庫 */}
      <section id="sec-dispute" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Scale className="h-5 w-5 text-brand-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                步驟 3｜爭點分類、三維度風險評估與攻防策略
              </h2>
              <p className="text-xs text-slate-500">
                情境模式：{result.scenarioLabel}
              </p>
            </div>
          </div>
        </div>

        {/* 三維度評估 */}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <DimensionCard dim={result.evaluation.clauseAlignment} />
          <DimensionCard dim={result.evaluation.medicalEvidence} />
          <DimensionCard dim={result.evaluation.regulatorySupport} />
        </div>

        {/* 辨識之爭點 */}
        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900">辨識之核心與潛在爭點</h3>
          <div className="mt-2.5 grid gap-3 md:grid-cols-2">
            {result.disputes.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{d.name}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      d.severity === "核心爭點"
                        ? "bg-rose-100 text-rose-800"
                        : d.severity === "次要爭點"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {d.severity}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{d.reason}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 攻防策略 */}
        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900">建議攻防與行動策略</h3>
          <div className="mt-2.5 space-y-2.5">
            {result.strategies.map((s, idx) => (
              <div
                key={`${s.title}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      s.priority === "優先"
                        ? "bg-brand-700 text-white"
                        : s.priority === "防禦"
                          ? "bg-amber-600 text-white"
                          : "bg-slate-600 text-white"
                    }`}
                  >
                    {s.priority}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{s.title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{s.action}</p>
                {s.legalBasisCodes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {s.legalBasisCodes.map((code) => (
                      <span
                        key={code}
                        className="rounded-md border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800"
                      >
                        依據：{code}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 本案比對之核實知識庫依據 */}
        <div className="mt-5">
          <div className="flex items-center gap-1.5">
            <BookOpenCheck className="h-4 w-4 text-brand-700" />
            <h3 className="text-sm font-bold text-slate-900">
              本案引用之內建實務知識庫摘要（{result.citedKnowledge.length} 筆）
            </h3>
          </div>
          <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
            {result.citedKnowledge.map((k) => (
              <div
                key={k.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
              >
                <div className="font-bold text-brand-800">{k.code}</div>
                <div className="mt-0.5 font-semibold text-slate-800">{k.title}</div>
                <p className="mt-1 leading-relaxed text-slate-600">{k.summary}</p>
                {k.caution && (
                  <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                    注意：{k.caution}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3B. 核實依據（分類可點擊官方檢索按鍵群組 ＋ 一鍵複製字號） */}
      {result.verificationRefs && result.verificationRefs.length > 0 && (
        <section
          id="sec-verify"
          className="scroll-mt-32 rounded-2xl border-2 border-brand-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Landmark className="h-5 w-5 text-brand-700" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  核實依據｜官方檢索入口與字號一鍵核對（共 {result.verificationRefs.length} 筆）
                </h2>
                <p className="text-xs text-slate-500">
                  依「法院判決／判例」、「保險法／消保法／金保法」、「金管會／公會函釋」與「評議／醫療指引」分類整理，點擊即於新分頁開啟官方查詢入口。
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              <strong>核實提醒：</strong>
              核實時請留意裁判字號、函釋文號與個案保單條款適用範圍，並以主管機關或司法機關最新公告為準。點擊按鍵會開啟對應之<strong>官方檢索入口</strong>，建議先點右側「<strong>複製字號</strong>」再直接貼上查詢核對。
            </p>
          </div>

          <div className="mt-4 space-y-4">
            {VERIFICATION_CATEGORY_META.map((cat) => {
              const items = result.verificationRefs.filter(
                (ref) => ref.category === cat.id
              );
              if (items.length === 0) return null;
              const CatIcon = cat.icon;

              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${cat.badgeClass}`}
                    >
                      <CatIcon className="h-3.5 w-3.5" />
                      {cat.label}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      共 {items.length} 項
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                    {items.map((ref) => (
                      <div
                        key={ref.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                      >
                        <div>
                          <div className="text-xs font-extrabold text-slate-900">
                            {ref.citationCode}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                            {ref.title}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {ref.officialPortalUrl ? (
                            <a
                              href={ref.officialPortalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`開啟 ${ref.portalLabel}（建議以字號「${ref.searchQuery}」查詢核對）`}
                              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition ${cat.buttonClass}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{ref.portalLabel}</span>
                            </a>
                          ) : (
                            <span className="inline-flex flex-1 items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                              {ref.portalLabel}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleCopyRef(ref)}
                            title={`複製查詢字號：${ref.searchQuery}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            {copiedRefId === ref.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                已複製字號
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                複製字號
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. 給主治醫師的溝通重點清單 */}
      <section id="sec-doctor" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Stethoscope className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                步驟 4A｜給主治醫師的客觀溝通重點清單
              </h2>
              <p className="text-xs text-slate-500">
                僅針對客觀醫療事實、適應症、診療經過、處置方式與醫令／藥物名稱提出確認。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(result.doctorChecklist.plainText, "doctor")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {copiedDoctor ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  已複製清單
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  一鍵複製
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => openPrintView("full_report")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-900"
            >
              <Printer className="h-3.5 w-3.5" />
              完整報告列印／生成 PDF
            </button>
            <button
              type="button"
              onClick={() => openPrintView("doctor_slip")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" />
              門診便條（單頁）
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <p>{result.doctorChecklist.complianceNotice}</p>
        </div>

        <ol className="mt-4 space-y-3">
          {result.doctorChecklist.items.map((item, idx) => (
            <li
              key={`${item.category}-${idx}`}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                <span className="text-xs font-bold text-emerald-900">{item.category}</span>
              </div>
              <p className="mt-2 text-sm font-medium leading-relaxed text-slate-900">
                {item.question}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                客觀確認目的：{item.objectivePurpose}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* 5. 理賠申覆／再議草稿 */}
      <section id="sec-appeal" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-brand-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                步驟 4B｜{result.appealDraft.subject}
              </h2>
              <p className="text-xs text-slate-500">
                已整合契約條款拆解、客觀醫療事實、核實法規與函釋，並採去識別化占位格式供您填入後寄出。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(result.appealDraft.content, "appeal")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800"
          >
            {copiedAppeal ? (
              <>
                <Check className="h-3.5 w-3.5" />
                已複製草稿
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                一鍵複製草稿
              </>
            )}
          </button>
        </div>

        <pre className="mt-4 max-h-[520px] overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-7 text-slate-800">
          {result.appealDraft.content}
        </pre>
      </section>

      {/* 5C. 保險公司談判實戰教學與溝通話稿 */}
      <section id="sec-negotiation" className="scroll-mt-32 rounded-2xl border-2 border-indigo-300 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-indigo-100 pb-3.5">
          <MessageSquareQuote className="h-5 w-5 text-indigo-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              步驟 4C｜保險公司談判實戰教學與溝通話稿
            </h2>
            <p className="text-xs text-slate-500">
              一步步教您如何與理賠承辦談判、拆解常見推託話術，並提供可直接照唸或複製的電話／文字話稿。
            </p>
          </div>
        </div>

        {/* 談判核心定位 */}
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs leading-relaxed text-indigo-950">
          <div className="font-bold text-indigo-900">本案談判核心心法</div>
          <p className="mt-1">{result.negotiationGuide.stanceSummary}</p>
        </div>

        {/* 四階段談判步驟教學 */}
        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900">一、四階段談判實戰步驟</h3>
          <div className="mt-2.5 grid gap-3 md:grid-cols-2">
            {result.negotiationGuide.steps.map((step) => (
              <div
                key={step.stepNumber}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-700 text-xs font-bold text-white">
                    {step.stepNumber}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{step.phase}</span>
                </div>
                <p className="mt-2 text-xs font-semibold text-indigo-900">
                  目標：{step.goal}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  {step.howToDo}
                </p>
                <div className="mt-2.5 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-[11px] text-slate-600">
                  <strong className="text-indigo-800">實戰小撇步：</strong>
                  {step.tip}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 可直接照唸／複製的溝通話稿 */}
        <div className="mt-6">
          <div className="flex items-center gap-1.5">
            <PhoneCall className="h-4 w-4 text-indigo-700" />
            <h3 className="text-sm font-bold text-slate-900">
              二、客製化溝通話稿（可直接照唸或一鍵複製）
            </h3>
          </div>
          <div className="mt-2.5 space-y-3">
            {result.negotiationGuide.scripts.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        s.channel === "電話口語"
                          ? "bg-brand-100 text-brand-800"
                          : s.channel === "僵局升級"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {s.channel}
                    </span>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">{s.title}</h4>
                    <p className="text-[11px] text-slate-500">適用時機：{s.whenToUse}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyScript(s.id, s.script)}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100 sm:self-center"
                  >
                    {copiedScriptId === s.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        已複製話稿
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        一鍵複製話稿
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs leading-6 text-slate-800">
                  {s.script}
                </pre>
              </div>
            ))}
          </div>
        </div>

        {/* 常見推託話術反制對照表 */}
        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-900">
            三、保險公司常見推託話術 → 你的反制回應
          </h3>
          <div className="mt-2.5 grid gap-3 md:grid-cols-2">
            {result.negotiationGuide.counterScripts.map((cs, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs"
              >
                <div className="font-bold text-rose-800">對方可能說：{cs.insurerLine}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  背後陷阱：{cs.hiddenTrap}
                </div>
                <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 leading-relaxed text-emerald-950">
                  <strong className="text-emerald-900">建議回應：</strong>
                  {cs.yourReply}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 談判現場 Do's & Don'ts */}
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              談判加分守則（建議做到）
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-emerald-950">
              {result.negotiationGuide.dosAndDonts.dos.map((d, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-emerald-600">✓</span>
                  <span className="leading-relaxed">{d}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
              <XCircle className="h-4 w-4 text-rose-600" />
              談判避坑禁忌（切勿踩雷）
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-rose-950">
              {result.negotiationGuide.dosAndDonts.donts.map((d, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-rose-600">✕</span>
                  <span className="leading-relaxed">{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 6. 防呆紅線警示 */}
      <section id="sec-redline" className="scroll-mt-32 rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-rose-200/70 pb-3">
          <ShieldAlert className="h-5 w-5 text-rose-700" />
          <h2 className="text-base font-bold text-rose-950">
            防呆紅線警示與權益風險提醒
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          {result.redLineWarnings.map((w) => {
            const style =
              w.level === "critical"
                ? "border-rose-300 bg-white text-rose-950"
                : w.level === "warning"
                  ? "border-amber-300 bg-amber-50/70 text-amber-950"
                  : "border-slate-200 bg-white text-slate-800";
            const Icon =
              w.level === "critical"
                ? AlertOctagon
                : w.level === "warning"
                  ? AlertTriangle
                  : Info;
            return (
              <div key={w.id} className={`rounded-xl border p-4 ${style}`}>
                <div className="flex items-start gap-2.5">
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      w.level === "critical"
                        ? "text-rose-600"
                        : w.level === "warning"
                          ? "text-amber-600"
                          : "text-brand-600"
                    }`}
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold">{w.title}</h3>
                      {w.triggered && w.level === "critical" && (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          本案高度相關
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed opacity-90">
                      {w.description}
                    </p>
                    {w.basis && (
                      <p className="mt-1.5 text-[11px] font-semibold opacity-75">
                        參考依據：{w.basis}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. 輸出區塊免責聲明 */}
      <div className="rounded-xl border border-slate-300 bg-slate-100/90 px-4 py-3.5 text-xs leading-relaxed text-slate-700">
        <strong className="text-slate-900">【免責聲明】</strong>
        {result.disclaimer}
      </div>

      <DoctorPrintModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        result={result}
        defaultTab={printModalTab}
      />
    </div>
  );
}
