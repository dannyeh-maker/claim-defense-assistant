"use client";

import { Crop, RotateCw, ScanText, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface ImageCropScanModalProps {
  file: File | null;
  engineLabel: string;
  isAiEngine: boolean;
  onCancel: () => void;
  onConfirm: (processedFile: File) => void;
}

export function ImageCropScanModal({
  file,
  engineLabel,
  isAiEngine,
  onCancel,
  onConfirm,
}: ImageCropScanModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState<number>(0); // 0, 90, 180, 270
  // 上下左右裁切百分比 (0 ~ 40%)
  const [cropTop, setCropTop] = useState(0);
  const [cropBottom, setCropBottom] = useState(0);
  const [cropLeft, setCropLeft] = useState(0);
  const [cropRight, setCropRight] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setRotation(0);
    setCropTop(0);
    setCropBottom(0);
    setCropLeft(0);
    setCropRight(0);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!file || !previewUrl || typeof document === "undefined") return null;

  const hasTransform =
    rotation !== 0 ||
    cropTop > 0 ||
    cropBottom > 0 ||
    cropLeft > 0 ||
    cropRight > 0;

  const handleConfirm = async () => {
    if (!hasTransform) {
      onConfirm(file);
      return;
    }

    setIsExporting(true);
    try {
      const bitmap = await createImageBitmap(file);
      const isSwapped = rotation === 90 || rotation === 270;
      const rotW = isSwapped ? bitmap.height : bitmap.width;
      const rotH = isSwapped ? bitmap.width : bitmap.height;

      const rotCanvas = document.createElement("canvas");
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rotCtx = rotCanvas.getContext("2d");
      if (!rotCtx) {
        bitmap.close();
        onConfirm(file);
        return;
      }

      rotCtx.fillStyle = "#ffffff";
      rotCtx.fillRect(0, 0, rotW, rotH);
      rotCtx.translate(rotW / 2, rotH / 2);
      rotCtx.rotate((rotation * Math.PI) / 180);
      rotCtx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
      bitmap.close();

      // 套用上下左右裁切
      const sx = Math.round((cropLeft / 100) * rotW);
      const sy = Math.round((cropTop / 100) * rotH);
      const sw = Math.max(50, Math.round(((100 - cropLeft - cropRight) / 100) * rotW));
      const sh = Math.max(50, Math.round(((100 - cropTop - cropBottom) / 100) * rotH));

      const outCanvas = document.createElement("canvas");
      outCanvas.width = sw;
      outCanvas.height = sh;
      const outCtx = outCanvas.getContext("2d");
      if (!outCtx) {
        onConfirm(file);
        return;
      }

      outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), "image/png")
      );

      if (blob) {
        onConfirm(
          new File([blob], `cropped-${file.name.replace(/\.[^.]+$/, "")}.png`, {
            type: "image/png",
          })
        );
      } else {
        onConfirm(file);
      }
    } catch {
      onConfirm(file);
    } finally {
      setIsExporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="拍攝影像轉正與裁切預覽"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-brand-700" />
            <span className="text-sm font-bold text-slate-900">
              辨識前確認：轉正方向與裁切雜訊背景
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
            aria-label="取消掃描"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Image Preview with Crop Overlay */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                isAiEngine
                  ? "bg-indigo-100 text-indigo-800"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {isAiEngine ? <Sparkles className="h-3 w-3" /> : <ScanText className="h-3 w-3" />}
              使用引擎：{engineLabel}
            </span>

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCw className="h-3.5 w-3.5" />
              向右旋轉 90°（目前 {rotation}°）
            </button>
          </div>

          <div className="relative mx-auto flex max-h-[44vh] items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-slate-900/90 p-2">
            <div className="relative inline-block max-h-[40vh] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="預覽掃描文件"
                className="max-h-[40vh] max-w-full object-contain transition-transform duration-200"
                style={{ transform: `rotate(${rotation}deg)` }}
              />
              {/* 裁切框視覺預覽（僅在 0 度時顯示精準遮罩） */}
              {rotation === 0 && (
                <div
                  className="pointer-events-none absolute border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.52)]"
                  style={{
                    top: `${cropTop}%`,
                    bottom: `${cropBottom}%`,
                    left: `${cropLeft}%`,
                    right: `${cropRight}%`,
                  }}
                />
              )}
            </div>
          </div>

          {/* Mobile-friendly Crop Sliders */}
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>裁切多餘桌面／邊緣（框出純文字區可大幅提升辨識度）</span>
              {hasTransform && (
                <button
                  type="button"
                  onClick={() => {
                    setRotation(0);
                    setCropTop(0);
                    setCropBottom(0);
                    setCropLeft(0);
                    setCropRight(0);
                  }}
                  className="text-[11px] font-semibold text-brand-700 hover:underline"
                >
                  重設全圖
                </button>
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-[11px] text-slate-600">
              <label className="flex flex-col gap-1">
                <span>上方裁切：{cropTop}%</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={cropTop}
                  onChange={(e) => setCropTop(Number(e.target.value))}
                  className="accent-brand-700"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>下方裁切：{cropBottom}%</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={cropBottom}
                  onChange={(e) => setCropBottom(Number(e.target.value))}
                  className="accent-brand-700"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>左側裁切：{cropLeft}%</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={cropLeft}
                  onChange={(e) => setCropLeft(Number(e.target.value))}
                  className="accent-brand-700"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>右側裁切：{cropRight}%</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={cropRight}
                  onChange={(e) => setCropRight(Number(e.target.value))}
                  className="accent-brand-700"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            取消
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-900 disabled:opacity-60"
          >
            <ScanText className="h-3.5 w-3.5" />
            {isExporting ? "處理影像中..." : "開始精準辨識文字"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
