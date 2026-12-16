"use client";

import { ArrowRight, FlaskConical, X } from "lucide-react";
import { createPortal } from "react-dom";
import { BUILT_IN_CASES } from "@/data/cases";
import type { BuiltInCase } from "@/types/claim";

interface DemoCasesModalProps {
  open: boolean;
  activeCaseId: string | null;
  onClose: () => void;
  onSelectCase: (item: BuiltInCase) => void;
}

export function DemoCasesModal({
  open,
  activeCaseId,
  onClose,
  onSelectCase,
}: DemoCasesModalProps) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="內建 4 組實戰示範案例"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-brand-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                實戰示範案例（一鍵載入並自動觸發分析）
              </h2>
              <p className="text-[11px] text-slate-500">
                內含模擬個資（姓名、身分證字號、保單號、病歷號、電話、地址），點選即自動帶入並展示完整去識別化與攻防健檢。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            aria-label="關閉示範案例視窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cases Grid */}
        <div className="grid gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {BUILT_IN_CASES.map((item) => {
            const isSelected = activeCaseId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectCase(item);
                  onClose();
                }}
                className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-brand-700 bg-brand-50/70 ring-2 ring-brand-600/20"
                    : "border-slate-200 bg-slate-50/50 hover:border-brand-400 hover:bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-brand-800 px-2 py-0.5 text-[10px] font-bold text-white">
                      {item.code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700">
                      載入並分析
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold leading-snug text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.summary}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
