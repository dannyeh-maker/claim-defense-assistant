export type OcrQualityMode = "high" | "fast";

export interface OcrProgressUpdate {
  statusLabel: string;
  progress: number; // 0 - 100
}

export interface OcrScanResult {
  text: string;
  averageConfidence: number; // 0 - 100
  pageCount: number;
}

const LANG_PATH_BY_MODE: Record<OcrQualityMode, string> = {
  high: "https://tessdata.projectnaptha.com/4.0.0_best",
  fast: "https://tessdata.projectnaptha.com/4.0.0_fast",
};

/**
 * 文件掃描級影像前處理管線：
 * 1. 智慧縮放（低解析度截圖適度放大、高像素手機照縮至 2600px 內兼顧細節與記憶體）
 * 2. 局部光照均衡（Background Illumination Normalization）：消除手機拍攝陰影與黃光色偏
 * 3. 百分位對比拉伸（2% ~ 92%）：讓白紙更純白、黑字更深黑
 * 4. 輕度銳化濾波（Unsharp Mask）：強化繁體中文細小筆畫邊緣
 * 5. 無失真 PNG 輸出（避免 JPEG 壓縮雜訊破壞字形）
 */
async function preprocessDocumentImage(file: File): Promise<Blob | File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const MAX_DIM = 2600;
        const MIN_LONG_EDGE = 1800;
        let { width, height } = img;
        const longEdge = Math.max(width, height);

        if (longEdge > MAX_DIM) {
          const ratio = MAX_DIM / longEdge;
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        } else if (longEdge < MIN_LONG_EDGE && longEdge > 200) {
          // 適度放大偏小的截圖或遠拍圖，讓繁中細筆畫有足夠像素供 LSTM 辨識
          const ratio = Math.min(2, MIN_LONG_EDGE / longEdge);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const pixels = imgData.data;
        const totalPixels = width * height;

        // Step 1: 轉灰階陣列
        const gray = new Float32Array(totalPixels);
        for (let i = 0; i < totalPixels; i++) {
          const idx = i * 4;
          gray[i] =
            0.299 * pixels[idx] +
            0.587 * pixels[idx + 1] +
            0.114 * pixels[idx + 2];
        }

        // Step 2: 降採樣估計局部背景亮度（消除手機陰影與不均勻光線）
        const bgScale = Math.max(12, Math.round(Math.min(width, height) / 36));
        const bgW = Math.max(1, Math.ceil(width / bgScale));
        const bgH = Math.max(1, Math.ceil(height / bgScale));
        const bgCanvas = document.createElement("canvas");
        bgCanvas.width = bgW;
        bgCanvas.height = bgH;
        const bgCtx = bgCanvas.getContext("2d", { willReadFrequently: true });

        let normalized = gray;
        if (bgCtx) {
          bgCtx.imageSmoothingEnabled = true;
          bgCtx.drawImage(canvas, 0, 0, bgW, bgH);
          const bgSmall = bgCtx.getImageData(0, 0, bgW, bgH).data;

          // 將背景圖平滑放大回原尺寸做局部除法均衡
          const bgUpCanvas = document.createElement("canvas");
          bgUpCanvas.width = width;
          bgUpCanvas.height = height;
          const bgUpCtx = bgUpCanvas.getContext("2d", { willReadFrequently: true });
          if (bgUpCtx) {
            // 先對小背景圖取每格灰階亮度
            const smallImg = bgCtx.createImageData(bgW, bgH);
            for (let i = 0; i < bgW * bgH; i++) {
              const p = i * 4;
              const v = Math.max(
                45,
                Math.round(
                  0.299 * bgSmall[p] +
                    0.587 * bgSmall[p + 1] +
                    0.114 * bgSmall[p + 2]
                )
              );
              smallImg.data[p] = v;
              smallImg.data[p + 1] = v;
              smallImg.data[p + 2] = v;
              smallImg.data[p + 3] = 255;
            }
            bgCtx.putImageData(smallImg, 0, 0);
            bgUpCtx.imageSmoothingEnabled = true;
            bgUpCtx.imageSmoothingQuality = "high";
            bgUpCtx.drawImage(bgCanvas, 0, 0, width, height);
            const bgFull = bgUpCtx.getImageData(0, 0, width, height).data;

            normalized = new Float32Array(totalPixels);
            for (let i = 0; i < totalPixels; i++) {
              const bgVal = Math.max(45, bgFull[i * 4]);
              normalized[i] = Math.min(255, (gray[i] / bgVal) * 238);
            }
          }
        }

        // Step 3: 百分位對比拉伸（2% ~ 90%）讓墨水清晰、紙張純白
        const hist = new Uint32Array(256);
        for (let i = 0; i < totalPixels; i++) {
          hist[Math.max(0, Math.min(255, Math.round(normalized[i])))]++;
        }
        let lowCut = 0;
        let highCut = 255;
        let acc = 0;
        const lowTarget = totalPixels * 0.02;
        const highTarget = totalPixels * 0.90;
        for (let v = 0; v < 256; v++) {
          acc += hist[v];
          if (lowCut === 0 && acc >= lowTarget) lowCut = v;
          if (acc >= highTarget) {
            highCut = v;
            break;
          }
        }
        const span = Math.max(25, highCut - lowCut);
        const stretched = new Float32Array(totalPixels);
        for (let i = 0; i < totalPixels; i++) {
          const val = ((normalized[i] - lowCut) / span) * 255;
          stretched[i] = Math.max(0, Math.min(255, val));
        }

        // Step 4: 輕度 3x3 銳化（Unsharp Mask），凸顯中文筆畫
        const sharpAmount = 0.55;
        for (let y = 1; y < height - 1; y++) {
          const row = y * width;
          for (let x = 1; x < width - 1; x++) {
            const i = row + x;
            const center = stretched[i];
            const neighbors =
              (stretched[i - 1] +
                stretched[i + 1] +
                stretched[i - width] +
                stretched[i + width]) *
              0.25;
            const sharpened = Math.max(
              0,
              Math.min(255, Math.round(center + sharpAmount * (center - neighbors)))
            );
            const p = i * 4;
            pixels[p] = sharpened;
            pixels[p + 1] = sharpened;
            pixels[p + 2] = sharpened;
            pixels[p + 3] = 255;
          }
        }

        ctx.putImageData(imgData, 0, 0);

        // Step 5: 輸出無失真 PNG 供 OCR 辨識
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          resolve(blob ?? file);
        }, "image/png");
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * 台灣保險理賠與醫療文件專屬 OCR 後處理：
 * 清理繁體中文 OCR 常見的中文字間空白與高頻形近誤判字詞。
 */
function postProcessInsuranceOcrText(raw: string): string {
  let text = raw
    .replace(/\r\n/g, "\n")
    // 消除中文之間被誤插的半形空白（重複兩次以涵蓋連續單字）
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
    // 消除中文與全形標點間多餘空白
    .replace(/([\u4e00-\u9fff])\s+([，。、；：！？（）「」])/g, "$1$2")
    .replace(/([，。、；：！？（）「」])\s+([\u4e00-\u9fff])/g, "$1$2");

  // 常見保險／醫療形近錯字保守校正
  const commonFixes: Array<[RegExp, string]> = [
    [/保卓/g, "保單"],
    [/條教/g, "條款"],
    [/理貼/g, "理賠"],
    [/診斯/g, "診斷"],
    [/住完/g, "住院"],
    [/門彭/g, "門診"],
    [/手衛/g, "手術"],
    [/自贊/g, "自費"],
    [/水品體/g, "水晶體"],
    [/化舉治療/g, "化學治療"],
    [/放討治療/g, "放射治療"],
    [/身分證宇號/g, "身分證字號"],
    [/病壓號/g, "病歷號"],
    [/2\s*[-–—]\s*2\s*[-–—]\s*7/g, "2-2-7"],
    [/2\s*[-–—]\s*2\s*[-–—]\s*6/g, "2-2-6"],
  ];

  for (const [pattern, replacement] of commonFixes) {
    text = text.replace(pattern, replacement);
  }

  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function mapTesseractStatus(rawStatus: string, mode: OcrQualityMode): string {
  switch (rawStatus) {
    case "loading tesseract core":
      return "載入本機 OCR 辨識核心...";
    case "initializing tesseract":
      return "初始化辨識引擎...";
    case "loading language traineddata":
      return mode === "high"
        ? "下載高精度繁中＋英文語言包（首次約 10～15 秒，之後本機快取）..."
        : "載入快速繁中＋英文語言包...";
    case "initializing api":
      return "套用 300 DPI 文件辨識參數...";
    case "recognizing text":
      return "正在高精度辨識文件文字...";
    default:
      return "處理影像中...";
  }
}

/**
 * 100% 瀏覽器端（On-Device）高精度繁體中文＋英文 OCR 文字辨識
 */
export async function scanImagesToText(
  files: File[],
  options?: {
    mode?: OcrQualityMode;
    onProgress?: (update: OcrProgressUpdate) => void;
  }
): Promise<OcrScanResult> {
  if (files.length === 0) {
    return { text: "", averageConfidence: 0, pageCount: 0 };
  }

  const mode: OcrQualityMode = options?.mode ?? "high";
  const onProgress = options?.onProgress;

  const { createWorker, PSM } = await import("tesseract.js");

  onProgress?.({
    statusLabel:
      mode === "high"
        ? "啟動高精度繁中 OCR 引擎（含去陰影與銳化）..."
        : "啟動快速繁中 OCR 引擎...",
    progress: 5,
  });

  let currentFileIndex = 0;
  const totalFiles = files.length;

  const worker = await createWorker("chi_tra+eng", 1, {
    langPath: LANG_PATH_BY_MODE[mode],
    logger: (m) => {
      if (typeof m.progress === "number") {
        const fileBase = (currentFileIndex / totalFiles) * 100;
        const fileSpan = 100 / totalFiles;
        const pct = Math.min(
          99,
          Math.max(5, Math.round(fileBase + m.progress * fileSpan))
        );
        const prefix =
          totalFiles > 1 ? `（第 ${currentFileIndex + 1}/${totalFiles} 頁）` : "";
        onProgress?.({
          statusLabel: `${prefix}${mapTesseractStatus(m.status, mode)}`,
          progress: pct,
        });
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "0",
      user_defined_dpi: "300",
    });

    const results: string[] = [];
    const confidences: number[] = [];

    for (let i = 0; i < files.length; i++) {
      currentFileIndex = i;
      onProgress?.({
        statusLabel:
          totalFiles > 1
            ? `（第 ${i + 1}/${totalFiles} 頁）正在去除陰影與銳化文字...`
            : "正在去除陰影與銳化文件文字...",
        progress: Math.min(95, Math.round((i / totalFiles) * 100) + 8),
      });

      const preprocessed = await preprocessDocumentImage(files[i]);
      const { data } = await worker.recognize(preprocessed);
      const cleaned = postProcessInsuranceOcrText(data.text);

      if (typeof data.confidence === "number" && !Number.isNaN(data.confidence)) {
        confidences.push(data.confidence);
      }

      if (cleaned) {
        results.push(
          totalFiles > 1 ? `--- 第 ${i + 1} 頁掃描結果 ---\n${cleaned}` : cleaned
        );
      }
    }

    const averageConfidence =
      confidences.length > 0
        ? Math.round(
            confidences.reduce((sum, c) => sum + c, 0) / confidences.length
          )
        : 0;

    onProgress?.({ statusLabel: "高精度文字辨識完成！", progress: 100 });

    return {
      text: results.join("\n\n"),
      averageConfidence,
      pageCount: files.length,
    };
  } finally {
    await worker.terminate();
  }
}
