import {
  scanImagesToText,
  type OcrProgressUpdate,
  type OcrQualityMode,
} from "@/lib/ocrScanner";

export interface PdfExtractResult {
  text: string;
  totalPages: number;
  processedPages: number;
  ocrPages: number;
  averageConfidence?: number;
}

/**
 * 100% 瀏覽器本機端 PDF 文字擷取引擎：
 * 1. 文字型 PDF（電子保單、數位照會函）：直接擷取內嵌繁中／英文文字，精準度 100%、秒速完成。
 * 2. 掃描／圖片型 PDF（紙本掃描成 PDF）：自動偵測無文字頁面，轉為高解析度影像並呼叫高精度 OCR 辨識。
 */
export async function extractTextFromPdf(
  file: File,
  options?: {
    ocrMode?: OcrQualityMode;
    geminiApiKey?: string;
    onProgress?: (update: OcrProgressUpdate) => void;
  }
): Promise<PdfExtractResult> {
  const onProgress = options?.onProgress;
  const ocrMode: OcrQualityMode = options?.ocrMode ?? "high";
  const geminiApiKey = options?.geminiApiKey;

  onProgress?.({ statusLabel: "載入本機 PDF 解析引擎...", progress: 5 });

  const pdfjs = await import("pdfjs-dist");
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  pdfjs.GlobalWorkerOptions.workerSrc = `${basePath}/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const MAX_TEXT_PAGES = 40;
  const MAX_OCR_PAGES = 8;
  const pagesToRead = Math.min(totalPages, MAX_TEXT_PAGES);

  const pageTexts: Array<{ pageNum: number; text: string }> = [];
  const scannedPageNumbers: number[] = [];

  // 第一階段：快速讀取所有頁面之內嵌文字
  for (let p = 1; p <= pagesToRead; p++) {
    onProgress?.({
      statusLabel: `正在讀取 PDF 文字（第 ${p}/${pagesToRead} 頁）...`,
      progress: Math.round(10 + (p / pagesToRead) * 45),
    });

    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    let lastY: number | null = null;
    const chunks: string[] = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const str = item.str;
      if (!str) continue;
      const transform = (item as { transform?: number[] }).transform;
      const y = transform ? Math.round(transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        chunks.push("\n");
      }
      chunks.push(str);
      lastY = y;
    }

    const rawPageText = chunks
      .join("")
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (rawPageText.replace(/\s+/g, "").length < 20) {
      scannedPageNumbers.push(p);
      pageTexts.push({ pageNum: p, text: "" });
    } else {
      pageTexts.push({ pageNum: p, text: rawPageText });
    }
  }

  // 第二階段：若有掃描影像型頁面，轉為高解析影像進行高精度 OCR
  let ocrPagesDone = 0;
  let averageConfidence: number | undefined = undefined;

  if (scannedPageNumbers.length > 0 && typeof document !== "undefined") {
    const targetOcrPages = scannedPageNumbers.slice(0, MAX_OCR_PAGES);
    const renderedFiles: File[] = [];

    for (let i = 0; i < targetOcrPages.length; i++) {
      const pageNum = targetOcrPages[i];
      onProgress?.({
        statusLabel: `第 ${pageNum} 頁為掃描影像，正在轉高解析度圖檔（${i + 1}/${targetOcrPages.length}）...`,
        progress: Math.round(55 + (i / targetOcrPages.length) * 10),
      });

      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");

      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png")
        );
        if (blob) {
          renderedFiles.push(
            new File([blob], `pdf-page-${pageNum}.png`, { type: "image/png" })
          );
        }
      }
    }

    if (renderedFiles.length > 0) {
      const ocrRes = await scanImagesToText(renderedFiles, {
        mode: ocrMode,
        geminiApiKey,
        onProgress: (u) => {
          onProgress?.({
            statusLabel: `掃描型 PDF ${u.statusLabel}`,
            progress: Math.round(65 + u.progress * 0.34),
          });
        },
      });
      ocrPagesDone = renderedFiles.length;
      averageConfidence = ocrRes.averageConfidence;

      // 若僅單頁或多頁，將 OCR 結果放回對應位置
      const splitPages = ocrRes.text.split(/--- 第 \d+ 頁掃描結果 ---\n?/);
      const nonEmptyOcrChunks = splitPages.map((s) => s.trim()).filter(Boolean);

      if (nonEmptyOcrChunks.length === targetOcrPages.length) {
        targetOcrPages.forEach((pNum, idx) => {
          const entry = pageTexts.find((x) => x.pageNum === pNum);
          if (entry) entry.text = nonEmptyOcrChunks[idx];
        });
      } else if (ocrRes.text.trim()) {
        pageTexts.push({ pageNum: 9999, text: ocrRes.text.trim() });
      }
    }
  }

  const combined = pageTexts
    .filter((p) => p.text.trim().length > 0)
    .map((p) =>
      pagesToRead > 1 && p.pageNum !== 9999
        ? `【PDF 第 ${p.pageNum} 頁】\n${p.text}`
        : p.text
    )
    .join("\n\n");

  const truncationNote =
    totalPages > pagesToRead
      ? `\n\n（註：本 PDF 共 ${totalPages} 頁，已讀取前 ${pagesToRead} 頁內容。）`
      : scannedPageNumbers.length > MAX_OCR_PAGES
        ? `\n\n（註：掃描影像頁超過 ${MAX_OCR_PAGES} 頁，已優先辨識前 ${MAX_OCR_PAGES} 頁。）`
        : "";

  onProgress?.({ statusLabel: "PDF 匯入完成！", progress: 100 });

  return {
    text: (combined + truncationNote).trim(),
    totalPages,
    processedPages: pagesToRead,
    ocrPages: ocrPagesDone,
    averageConfidence,
  };
}
