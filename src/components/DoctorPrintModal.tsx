"use client";

import { Check, Copy, Printer, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import type { AnalyzeResponse } from "@/types/claim";

interface DoctorPrintModalProps {
  open: boolean;
  onClose: () => void;
  checklist: AnalyzeResponse["doctorChecklist"];
  disclaimer: string;
  scenarioLabel: string;
}

export function DoctorPrintModal({
  open,
  onClose,
  checklist,
  disclaimer,
  scenarioLabel,
}: DoctorPrintModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checklist.plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="給主治醫師的溝通便條檢視"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header (hidden on print) */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-brand-700" />
            <span className="text-sm font-semibold text-slate-800">
              門診溝通便條／簡潔列印檢視
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  已複製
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
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-800"
            >
              <Printer className="h-3.5 w-3.5" />
              列印便條
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
              aria-label="關閉便條檢視"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Slip Body */}
        <div id="doctor-print-slip" className="overflow-y-auto p-6 text-slate-800">
          <div className="border-b-2 border-slate-800 pb-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                就醫客觀資訊確認便條（給主治醫師參考）
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {scenarioLabel}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              用途：整理客觀病況、治療方式與費用明細疑問，協助醫病雙方有效率溝通。
            </p>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p>{checklist.complianceNotice}</p>
          </div>

          <ol className="mt-5 space-y-4">
            {checklist.items.map((item, index) => (
              <li
                key={`${item.category}-${index}`}
                className="rounded-lg border border-slate-200 bg-white p-3.5"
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
            {disclaimer}
          </div>
        </div>
      </div>
    </div>
  );
}
