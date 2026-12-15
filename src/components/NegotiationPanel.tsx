"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  MessageSquareQuote,
  PhoneCall,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type { NegotiationGuide, ScenarioType } from "@/types/claim";

interface NegotiationPanelProps {
  guide: NegotiationGuide;
  scenario: ScenarioType;
  onScenarioChange?: (next: ScenarioType) => void;
  isCaseCustomized: boolean;
}

const SCENARIO_PILLS: Array<{ id: ScenarioType; label: string }> = [
  { id: "pre_visit", label: "【就醫／開單前健檢】" },
  { id: "inquiry_consent", label: "【收到照會／同意書】" },
  { id: "denied_reduced", label: "【已被拒賠／核減申覆】" },
];

export function NegotiationPanel({
  guide,
  scenario,
  onScenarioChange,
  isCaseCustomized,
}: NegotiationPanelProps) {
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);

  const handleCopyScript = async (scriptId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScriptId(scriptId);
      setTimeout(() => setCopiedScriptId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-indigo-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <MessageSquareQuote className="h-5 w-5 text-indigo-700" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                保險公司談判實戰教學與溝通話稿
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isCaseCustomized
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {isCaseCustomized ? "已依目前分析案件客製" : "通用情境實戰版"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              直接依下方步驟與話稿和理賠承辦溝通；若先於「理賠攻防工作台」載入案例或上傳文件，話稿會自動針對您的案件客製。
            </p>
          </div>
        </div>

        {onScenarioChange && (
          <div className="flex flex-wrap gap-1.5">
            {SCENARIO_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => onScenarioChange(pill.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  scenario === pill.id
                    ? "border-indigo-700 bg-indigo-700 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 談判核心定位 */}
      <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs leading-relaxed text-indigo-950">
        <div className="font-bold text-indigo-900">談判核心心法</div>
        <p className="mt-1">{guide.stanceSummary}</p>
      </div>

      {/* 四階段談判步驟教學 */}
      <div className="mt-5">
        <h3 className="text-sm font-bold text-slate-900">一、四階段談判實戰步驟</h3>
        <div className="mt-2.5 grid gap-3 md:grid-cols-2">
          {guide.steps.map((step) => (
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
            二、可直接照唸／複製的實戰溝通話稿
          </h3>
        </div>
        <div className="mt-2.5 space-y-3">
          {guide.scripts.map((s) => (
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
          {guide.counterScripts.map((cs, idx) => (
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
            {guide.dosAndDonts.dos.map((d, i) => (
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
            {guide.dosAndDonts.donts.map((d, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-0.5 text-rose-600">✕</span>
                <span className="leading-relaxed">{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
