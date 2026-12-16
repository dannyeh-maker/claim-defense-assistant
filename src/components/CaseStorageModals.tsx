"use client";

import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FolderOpen,
  Pencil,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  downloadCasesAsJson,
  findCaseByName,
  generateDefaultCaseName,
  importCasesFromJsonText,
  makeUniqueCaseName,
  type SavedCaseRecord,
} from "@/lib/caseStorage";

interface SaveCaseModalProps {
  open: boolean;
  savedCases: SavedCaseRecord[];
  initialName?: string;
  onClose: () => void;
  onSave: (name: string, overwriteId?: string) => void;
}

export function SaveCaseModal({
  open,
  savedCases,
  initialName,
  onClose,
  onSave,
}: SaveCaseModalProps) {
  const [caseName, setCaseName] = useState("");

  useEffect(() => {
    if (open) {
      setCaseName(initialName?.trim() || generateDefaultCaseName());
    }
  }, [open, initialName]);

  if (!open || typeof document === "undefined") return null;

  const trimmed = caseName.trim();
  const existingConflict = findCaseByName(savedCases, trimmed);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="儲存目前個案"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Save className="h-4 w-4 text-brand-700" />
            <h2 className="text-sm font-bold text-slate-900">
              儲存目前個案（自訂檔名）
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
            aria-label="關閉儲存視窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p className="leading-relaxed">
              儲存前系統會自動執行 <strong>PII 個資去識別化遮罩</strong>（遮罩姓名、身分證字號、保單號、病歷號、電話、地址），並將目前情境、三欄文字、Vision 辨識摘要與最近一次分析結果存於瀏覽器本機空間。
            </p>
          </div>

          <div>
            <label
              htmlFor="save-case-name-input"
              className="block text-xs font-bold text-slate-800"
            >
              自訂個案檔名
            </label>
            <input
              id="save-case-name-input"
              type="text"
              value={caseName}
              onChange={(e) => setCaseName(e.target.value)}
              placeholder="例如：白內障門診理賠_2026-12-16"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              建議使用「爭議類型＋日期」命名（避免直接寫入保戶真實姓名）。
            </p>
          </div>

          {existingConflict && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                檔名「{existingConflict.name}」已存在
              </div>
              <p className="mt-1 text-[11px] leading-relaxed">
                先前儲存時間：{new Date(existingConflict.savedAt).toLocaleString("zh-TW")}
                。您可以選擇直接<strong>覆蓋舊檔</strong>，或點選<strong>另存新檔</strong>自動加上序號保留兩份。
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            取消
          </button>

          {existingConflict ? (
            <>
              <button
                type="button"
                disabled={!trimmed}
                onClick={() => {
                  const unique = makeUniqueCaseName(savedCases, trimmed);
                  onSave(unique);
                  onClose();
                }}
                className="rounded-xl border border-brand-300 bg-brand-50 px-4 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
              >
                另存新檔（自動加序號）
              </button>
              <button
                type="button"
                disabled={!trimmed}
                onClick={() => {
                  onSave(trimmed, existingConflict.id);
                  onClose();
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50"
              >
                覆蓋舊檔
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!trimmed}
              onClick={() => {
                onSave(trimmed);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-900 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              確認儲存個案
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

interface OpenCasesModalProps {
  open: boolean;
  savedCases: SavedCaseRecord[];
  activeSavedId: string | null;
  onClose: () => void;
  onLoadRecord: (record: SavedCaseRecord) => void;
  onRenameRecord: (id: string, newName: string) => string | undefined;
  onDeleteRecord: (id: string) => void;
  onImportedCases: (allCases: SavedCaseRecord[], importedCount: number) => void;
}

export function OpenCasesModal({
  open,
  savedCases,
  activeSavedId,
  onClose,
  onLoadRecord,
  onRenameRecord,
  onDeleteRecord,
  onImportedCases,
}: OpenCasesModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [modalNotice, setModalNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setModalNotice(null);
    }
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === "string" ? reader.result : "";
        const { importedCount, allCases } = importCasesFromJsonText(text);
        onImportedCases(allCases, importedCount);
        setModalNotice({
          type: "success",
          text: `成功匯入 ${importedCount} 筆個案（已自動去識別化並合併至清單）。`,
        });
      } catch (err) {
        setModalNotice({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "匯入失敗，請確認選擇的是本系統匯出之 .json 備份檔。",
        });
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const handleExportAll = () => {
    if (savedCases.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCasesAsJson(savedCases, `理賠個案備份_${stamp}.json`);
    setModalNotice({
      type: "success",
      text: `已匯出全部 ${savedCases.length} 筆個案為 JSON 備份檔。`,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="開啟舊檔與個案管理清單"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-brand-700" />
            <h2 className="text-sm font-bold text-slate-900">
              開啟舊檔與個案管理（共 {savedCases.length} 筆）
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savedCases.length === 0}
              onClick={handleExportAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              匯出 JSON 檔
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100">
              <Upload className="h-3.5 w-3.5" />
              匯入 JSON 檔
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleImportJson}
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              aria-label="關閉舊檔清單"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 安全與防呆提示 */}
        <div className="border-b border-amber-200 bg-amber-50/80 px-5 py-2.5 text-[11px] leading-relaxed text-amber-950">
          <strong>儲存安全提醒：</strong>
          個案存於目前瀏覽器本機儲存空間（localStorage），清除瀏覽器資料或換裝置時建議先匯出 JSON 備份，且請避免儲存未去識別化的敏感個資。
        </div>

        {modalNotice && (
          <div
            className={`mx-5 mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              modalNotice.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {modalNotice.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{modalNotice.text}</span>
          </div>
        )}

        {/* Saved Cases List */}
        <div className="flex-1 overflow-y-auto p-5">
          {savedCases.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <FolderOpen className="mx-auto h-9 w-9 text-slate-400" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                目前尚無已儲存的個案
              </p>
              <p className="mt-1 text-xs text-slate-500">
                在工作台輸入文件或完成分析後，點擊「儲存個案」即可自訂檔名保存；您也可點上方「匯入 JSON 檔」還原其他裝置的備份。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {savedCases.map((rec) => {
                const isEditing = editingId === rec.id;
                const isActive = activeSavedId === rec.id;
                const isConfirmDelete = confirmDeleteId === rec.id;

                return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-4 transition ${
                      isActive
                        ? "border-brand-500 bg-brand-50/40"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="flex-1 rounded-lg border border-brand-400 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const err = onRenameRecord(rec.id, editingName);
                                if (err) {
                                  setModalNotice({ type: "error", text: err });
                                } else {
                                  setEditingId(null);
                                  setModalNotice({
                                    type: "success",
                                    text: "已更新個案檔名。",
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-brand-800"
                            >
                              <Check className="h-3.5 w-3.5" />
                              儲存名稱
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {rec.name}
                            </h3>
                            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold text-brand-800">
                              {rec.scenarioLabel}
                            </span>
                            {rec.result && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                含完整分析結果
                              </span>
                            )}
                          </div>
                        )}

                        <div className="mt-1 text-[11px] text-slate-500">
                          儲存時間：{new Date(rec.savedAt).toLocaleString("zh-TW")}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          <strong>爭點摘要：</strong>
                          {rec.disputeSummary}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pt-1 sm:pt-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadRecord(rec);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-900"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          載入此個案
                        </button>

                        <button
                          type="button"
                          title="匯出此個案為 JSON 備份檔"
                          onClick={() =>
                            downloadCasesAsJson([rec], `${rec.name}.json`)
                          }
                          className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          title="重新命名"
                          onClick={() => {
                            setEditingId(rec.id);
                            setEditingName(rec.name);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {isConfirmDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRecord(rec.id);
                              setConfirmDeleteId(null);
                              setModalNotice({
                                type: "success",
                                text: `已刪除個案「${rec.name}」。`,
                              });
                            }}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            確認刪除
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="刪除個案"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
