"use client";

import {
  AlertTriangle,
  Check,
  Copy,
  FileDown,
  FileText,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AnalyzeResponse } from "@/types/claim";

interface DoctorPrintModalProps {
  open: boolean;
  onClose: () => void;
  result: AnalyzeResponse;
  defaultTab?: "full_report" | "doctor_slip";
}

function buildFullReportPlainText(result: AnalyzeResponse): string {
  const lines: string[] = [
    "==================================================",
    "【理賠攻防與權益健檢助手｜完整分析意見與回饋報告】",
    `情境模式：${result.scenarioLabel}`,
    `分析時間：${new Date(result.analyzedAt).toLocaleString("zh-TW")}`,
    "==================================================",
    "",
    "【步驟 1｜個資去識別化防線摘要】",
    result.redaction.protectionNotice,
    "",
    "【步驟 2｜保單條款優先拆解】",
    ...(result.clauseAnalysis.warningBanner
      ? [`⚠️ ${result.clauseAnalysis.warningBanner}`]
      : []),
    `- 住院／門診場域要件：${result.clauseAnalysis.settingRequirement.label}（${result.clauseAnalysis.settingRequirement.detail}）`,
    `- 手術表／健保支付標準：${result.clauseAnalysis.surgeryStandard.detail}`,
    `- 「手術」定義：${result.clauseAnalysis.explicitDefinitions.surgery}`,
    `- 「化學治療」定義：${result.clauseAnalysis.explicitDefinitions.chemotherapy}`,
    `- 「放射治療／特定處置」定義：${result.clauseAnalysis.explicitDefinitions.radiotherapy}`,
    `- 除外責任提示：${result.clauseAnalysis.explicitDefinitions.exclusions.join(" ")}`,
    "",
    "【步驟 3｜爭點分類、三維度評估與具體意見回饋】",
    `- ${result.evaluation.clauseAlignment.label}：${result.evaluation.clauseAlignment.level}${
      result.evaluation.clauseAlignment.level !== "待補件確認"
        ? `（${result.evaluation.clauseAlignment.score} 分）`
        : ""
    } — ${result.evaluation.clauseAlignment.rationale}`,
    `- ${result.evaluation.medicalEvidence.label}：${result.evaluation.medicalEvidence.level}（${result.evaluation.medicalEvidence.score} 分） — ${result.evaluation.medicalEvidence.rationale}`,
    `- ${result.evaluation.regulatorySupport.label}：${result.evaluation.regulatorySupport.level}（${result.evaluation.regulatorySupport.score} 分） — ${result.evaluation.regulatorySupport.rationale}`,
    "",
    "■ 辨識爭點：",
    ...result.disputes.map(
      (d, i) => `  ${i + 1}. [${d.severity}] ${d.name}：${d.reason}`
    ),
    "",
    "■ 建議攻防與行動策略：",
    ...result.strategies.map(
      (s, i) =>
        `  ${i + 1}. [${s.priority}] ${s.title}\n     行動建議：${s.action}${
          s.legalBasisCodes.length > 0
            ? `\n     參考依據：${s.legalBasisCodes.join("、")}`
            : ""
        }`
    ),
    "",
    "■ 本案引用之核實知識庫依據：",
    ...result.citedKnowledge.map((k, i) => `  ${i + 1}. ${k.code}（${k.title}）`),
    "",
    "【步驟 4A｜給主治醫師的客觀溝通重點清單】",
    result.doctorChecklist.complianceNotice,
    ...result.doctorChecklist.items.map(
      (item, idx) =>
        `  ${idx + 1}. [${item.category}] ${item.question}\n     （確認目的：${item.objectivePurpose}）`
    ),
    "",
    "【步驟 4B｜保險公司談判核心心法】",
    result.negotiationGuide.stanceSummary,
    "",
    "【防呆紅線警示】",
    ...result.redLineWarnings.map(
      (w, i) => `  ${i + 1}. ${w.title}\n     ${w.description}`
    ),
    "",
    "--------------------------------------------------",
    `【免責聲明】${result.disclaimer}`,
  ];
  return lines.join("\n");
}

export function DoctorPrintModal({
  open,
  onClose,
  result,
  defaultTab = "full_report",
}: DoctorPrintModalProps) {
  const [viewMode, setViewMode] = useState<"full_report" | "doctor_slip">(
    defaultTab
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setViewMode(defaultTab);
    }
  }, [open, defaultTab]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add("printing-report");
    return () => {
      document.body.classList.remove("printing-report");
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const handleCopy = async () => {
    const content =
      viewMode === "full_report"
        ? buildFullReportPlainText(result)
        : result.doctorChecklist.plainText;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handlePrintPdf = () => {
    document.body.classList.add("printing-report");
    window.print();
  };

  return createPortal(
    <div
      id="print-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="完整健檢意見報告與門診便條列印檢視"
    >
      <div
        id="print-modal-card"
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Modal Header (hidden on print) */}
        <div className="no-print flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode("full_report")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === "full_report"
                    ? "bg-brand-800 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                完整健檢意見報告（步驟 1～4）
              </button>
              <button
                type="button"
                onClick={() => setViewMode("doctor_slip")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === "doctor_slip"
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                門診溝通便條（給醫師單頁）
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  已複製內容
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  複製文字
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-900"
            >
              <FileDown className="h-3.5 w-3.5" />
              列印 ／ 另存 PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
              aria-label="關閉列印檢視"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Helpful PDF Save Tip (hidden on print) */}
        <div className="no-print flex items-center gap-2 border-b border-brand-100 bg-brand-50/70 px-5 py-2 text-[11px] text-brand-900">
          <Printer className="h-3.5 w-3.5 shrink-0 text-brand-700" />
          <span>
            點選「<strong>列印 ／ 另存 PDF</strong>」後，於印表機目的地選擇「<strong>另存為 PDF（Save as PDF）</strong>」即可直接生成多頁 A4 PDF 檔案保存或傳給保戶。
          </span>
        </div>

        {/* Printable Document Body */}
        <div id="doctor-print-slip" className="overflow-y-auto p-6 text-slate-800">
          {viewMode === "full_report" ? (
            <div className="space-y-5">
              {/* Report Cover Header */}
              <div className="border-b-2 border-brand-900 pb-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-brand-950">
                    理賠攻防與權益健檢｜綜合意見與回饋報告
                  </h2>
                  <span className="rounded-full bg-brand-100 px-3 py-0.5 text-xs font-bold text-brand-900">
                    {result.scenarioLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  依據步驟 1（個資去識別化）→ 步驟 2（條款條件優先拆解）→ 步驟 3（爭點與三維評估）→ 步驟 4（醫病溝通、談判心法與防呆紅線）彙整產出。
                </p>
              </div>

              {/* 步驟 1 摘要 */}
              <div className="print-avoid-break rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-950">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  一、個資去識別化防線確認（步驟 1）
                </div>
                <p className="mt-1 leading-relaxed text-emerald-900">
                  {result.redaction.protectionNotice}
                </p>
              </div>

              {/* 步驟 2 條款拆解 */}
              <div className="print-avoid-break rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <h3 className="text-sm font-bold text-brand-900">
                  二、保單條款優先拆解與意見（步驟 2）
                </h3>
                {!result.clauseAnalysis.hasClauseText &&
                  result.clauseAnalysis.warningBanner && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-50 p-2.5 font-bold text-amber-950">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>{result.clauseAnalysis.warningBanner}</span>
                    </div>
                  )}
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="font-bold text-slate-900">
                      住院／門診場域：{result.clauseAnalysis.settingRequirement.label}
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-600">
                      {result.clauseAnalysis.settingRequirement.detail}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="font-bold text-slate-900">手術表／健保標準與協議條款</div>
                    <p className="mt-1 leading-relaxed text-slate-600">
                      {result.clauseAnalysis.surgeryStandard.detail}
                    </p>
                  </div>
                </div>
                <ul className="mt-2.5 space-y-1 text-slate-700">
                  <li>
                    <strong>「手術」定義：</strong>
                    {result.clauseAnalysis.explicitDefinitions.surgery}
                  </li>
                  <li>
                    <strong>「化學治療」定義：</strong>
                    {result.clauseAnalysis.explicitDefinitions.chemotherapy}
                  </li>
                  <li>
                    <strong>「放射治療／特定處置」定義：</strong>
                    {result.clauseAnalysis.explicitDefinitions.radiotherapy}
                  </li>
                  <li>
                    <strong>除外責任提示：</strong>
                    {result.clauseAnalysis.explicitDefinitions.exclusions.join(" ")}
                  </li>
                </ul>
              </div>

              {/* 步驟 3 三維評估與攻防策略 */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <h3 className="text-sm font-bold text-brand-900">
                  三、爭點辨識、三維度風險評估與攻防回饋（步驟 3）
                </h3>

                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                  {[
                    result.evaluation.clauseAlignment,
                    result.evaluation.medicalEvidence,
                    result.evaluation.regulatorySupport,
                  ].map((dim) => (
                    <div
                      key={dim.label}
                      className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between gap-1 font-bold text-slate-900">
                        <span>{dim.label}</span>
                        <span className="text-brand-800">
                          {dim.level}
                          {dim.level !== "待補件確認" ? `（${dim.score}分）` : ""}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-600">
                        {dim.rationale}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-3.5">
                  <div className="font-bold text-slate-900">辨識之爭點：</div>
                  <ul className="mt-1 space-y-1 text-slate-700">
                    {result.disputes.map((d) => (
                      <li key={d.id}>
                        <strong>
                          [{d.severity}] {d.name}：
                        </strong>
                        {d.reason}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3.5">
                  <div className="font-bold text-slate-900">具體攻防與補件建議：</div>
                  <ol className="mt-1.5 space-y-2">
                    {result.strategies.map((s, idx) => (
                      <li
                        key={`${s.title}-${idx}`}
                        className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                      >
                        <div className="font-bold text-slate-900">
                          {idx + 1}. [{s.priority}] {s.title}
                        </div>
                        <p className="mt-1 leading-relaxed text-slate-700">{s.action}</p>
                        {s.legalBasisCodes.length > 0 && (
                          <div className="mt-1 text-[11px] font-semibold text-brand-800">
                            核實依據：{s.legalBasisCodes.join("、")}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* 步驟 4 行動建議：醫師溝通＋談判心法＋紅線 */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <h3 className="text-sm font-bold text-brand-900">
                  四、實務執行回饋：主治醫師溝通重點與談判方向（步驟 4）
                </h3>

                <div className="print-avoid-break mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-emerald-950">
                  {result.doctorChecklist.complianceNotice}
                </div>

                <ol className="mt-2.5 space-y-2">
                  {result.doctorChecklist.items.map((item, idx) => (
                    <li
                      key={`${item.category}-${idx}`}
                      className="print-avoid-break rounded-lg border border-slate-200 p-2.5"
                    >
                      <div className="font-bold text-emerald-900">
                        {idx + 1}. [{item.category}]
                      </div>
                      <p className="mt-0.5 font-medium text-slate-900">{item.question}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        確認目的：{item.objectivePurpose}
                      </p>
                    </li>
                  ))}
                </ol>

                <div className="print-avoid-break mt-3.5 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3">
                  <div className="font-bold text-indigo-950">保險公司談判核心心法：</div>
                  <p className="mt-1 leading-relaxed text-indigo-900">
                    {result.negotiationGuide.stanceSummary}
                  </p>
                </div>
              </div>

              {/* 防呆紅線 */}
              <div className="print-avoid-break rounded-xl border border-rose-200 bg-rose-50/50 p-4 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-rose-950">
                  <ShieldAlert className="h-4 w-4 text-rose-700" />
                  五、必讀防呆紅線警示
                </div>
                <ul className="mt-2 space-y-1.5 text-rose-950">
                  {result.redLineWarnings.map((w) => (
                    <li key={w.id}>
                      <strong>{w.title}：</strong>
                      {w.description}
                    </li>
                  ))}
                </ul>
              </div>

              {/* 免責聲明 */}
              <div className="print-avoid-break border-t border-slate-300 pt-3 text-[11px] leading-relaxed text-slate-500">
                <strong>【免責聲明】</strong>
                {result.disclaimer}
              </div>
            </div>
          ) : (
            /* 單頁簡潔門診便條（僅給主治醫師參考） */
            <div>
              <div className="border-b-2 border-slate-800 pb-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    就醫客觀資訊確認便條（給主治醫師參考）
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    {result.scenarioLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  用途：整理客觀病況、治療方式與費用明細疑問，協助醫病雙方有效率溝通。
                </p>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p>{result.doctorChecklist.complianceNotice}</p>
              </div>

              <ol className="mt-5 space-y-4">
                {result.doctorChecklist.items.map((item, index) => (
                  <li
                    key={`${item.category}-${index}`}
                    className="print-avoid-break rounded-lg border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <span className="text-xs font-bold tracking-wide text-brand-800">
                        {item.category}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium leading-relaxed text-slate-900">
                      {item.question}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      確認目的：{item.objectivePurpose}
                    </p>
                    <div className="mt-3 border-t border-dashed border-slate-200 pt-2 text-[11px] text-slate-400">
                      醫師回覆筆記：________________________________________________
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-6 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
                <strong>免責聲明：</strong>
                {result.disclaimer}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
