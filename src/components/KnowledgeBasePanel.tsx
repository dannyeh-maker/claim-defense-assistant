"use client";

import { ArrowRight, BookOpen, FileText, FlaskConical, Gavel, Scale, Search, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { BUILT_IN_CASES } from "@/data/cases";
import { COMMON_DISPUTE_TOPICS, KNOWLEDGE_BASE } from "@/data/knowledgeBase";
import type { BuiltInCase, KnowledgeItemType } from "@/types/claim";

const TYPE_META: Record<
  KnowledgeItemType,
  { label: string; badgeClass: string; icon: typeof Scale }
> = {
  statute: {
    label: "核心法規",
    badgeClass: "bg-brand-50 text-brand-800 border-brand-200",
    icon: Scale,
  },
  letter: {
    label: "主管機關／公會函釋",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    icon: FileText,
  },
  ruling: {
    label: "法院判決",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    icon: Gavel,
  },
  ombudsman: {
    label: "評議見解脈絡",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    icon: BookOpen,
  },
  topic: {
    label: "常見爭點",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    icon: Tag,
  },
};

interface KnowledgeBasePanelProps {
  onLoadCase?: (item: BuiltInCase) => void;
}

export function KnowledgeBasePanel({ onLoadCase }: KnowledgeBasePanelProps) {
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | KnowledgeItemType>("all");

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KNOWLEDGE_BASE.filter((item) => {
      if (filterType !== "all" && item.type !== filterType) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [query, filterType]);

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMON_DISPUTE_TOPICS;
    return COMMON_DISPUTE_TOPICS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.coreIssue.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <div className="space-y-6">
      {/* 4 組實戰示範案例（從首頁移入，支援一鍵載入工作台分析） */}
      {onLoadCase && (
        <section className="rounded-2xl border border-brand-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-brand-700" />
            <h2 className="text-base font-bold text-slate-900">
              內建 4 組實戰示範案例（點擊一鍵載入工作台並自動分析）
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            內含模擬個資與真實爭議情境，方便顧問教學與功能演練。
          </p>
          <div className="mt-3.5 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {BUILT_IN_CASES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onLoadCase(item)}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-left transition hover:border-brand-400 hover:bg-white"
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
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              內建實務知識庫（核實法規、函釋、判例與常見爭點）
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              本系統所有分析引用均嚴格限定於此核實知識庫，絕不編造未收錄之文號或判例。
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋法條、函釋文號、病名或關鍵字..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["all", "全部依據"],
              ["statute", "核心法規"],
              ["letter", "主管機關與公會函釋"],
              ["ruling", "法院判決"],
              ["ombudsman", "評議見解脈絡"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterType(key)}
              className={`rounded-full border px-3.5 py-1 text-xs font-medium transition ${
                filterType === key
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Knowledge Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredItems.map((item) => {
          const meta = TYPE_META[item.type];
          const Icon = meta.icon;
          return (
            <article
              key={item.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                >
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-bold text-brand-900">{item.code}</h3>
              <p className="mt-0.5 text-xs font-semibold text-slate-700">{item.title}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.summary}</p>
              <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                {item.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                    <span className="leading-relaxed">{pt}</span>
                  </li>
                ))}
              </ul>
              {item.caution && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <strong>適用提醒：</strong>
                  {item.caution}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Common Dispute Topics */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">
          高頻理賠爭點清單（共 {filteredTopics.length} 項）
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          涵蓋白內障、癌症門診藥物／放療、尿失禁雷射、剖腹產、鼻中隔彎曲、靜脈曲張、痔瘡、腋下多汗症、牙科手術、門診息肉切除、羊膜基質與 PRP。
        </p>
        <div className="mt-4 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {filteredTopics.map((topic) => (
            <div
              key={topic.id}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <h4 className="text-sm font-bold text-slate-900">{topic.name}</h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {topic.coreIssue}
              </p>
              <ul className="mt-2.5 space-y-1 border-t border-slate-200/80 pt-2 text-[11px] text-slate-700">
                {topic.evidenceFocus.map((ev, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-brand-600">•</span>
                    <span>{ev}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
