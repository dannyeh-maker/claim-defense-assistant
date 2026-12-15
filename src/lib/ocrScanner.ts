export interface OcrProgressUpdate {
  statusLabel: string;
  progress: number; // 0 - 100
}

/**
 * 將手機拍照或掃描圖檔進行輕量前處理（縮放至適合解析度＋灰階對比強化），
 * 提升繁體中文與英文數字（如 2-2-7、Tamoxifen、VMAT、身分證字號）辨識率並避免手機記憶體不足。
 */
async function preprocessImageForOcr(file: File): Promise<Blob | File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const MAX_DIM = 2000;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // 輕度灰階與對比強化，讓紙本文件／收據文字更清晰
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        const contrast = 1.22;
        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const adjusted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
          data[i] = adjusted;
          data[i + 1] = adjusted;
          data[i + 2] = adjusted;
        }
        ctx.putImageData(imageData, 0, 0);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve(blob ?? file);
          },
          "image/jpeg",
          0.92
        );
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

function mapTesseractStatus(rawStatus: string): string {
  switch (rawStatus) {
    case "loading tesseract core":
      return "載入本機 OCR 辨識核心...";
    case "initializing tesseract":
      return "初始化辨識引擎...";
    case "loading language traineddata":
      return "載入繁體中文＋英文語言包（首次約 5～10 秒）...";
    case "initializing api":
      return "準備影像辨識...";
    case "recognizing text":
      return "正在辨識文件文字...";
    default:
      return "處理文件中...";
  }
}

/**
 * 100% 瀏覽器端（On-Device）繁體中文＋英文 OCR 文字辨識
 * 影像完全留在用戶手機／電腦本機運算，不傳送至任何外部伺服器。
 */
export async function scanImagesToText(
  files: File[],
  onProgress?: (update: OcrProgressUpdate) => void
): Promise<string> {
  if (files.length === 0) return "";

  const { createWorker } = await import("tesseract.js");

  onProgress?.({ statusLabel: "啟動本機繁中＋英文 OCR 引擎...", progress: 5 });

  let currentFileIndex = 0;
  const totalFiles = files.length;

  const worker = await createWorker("chi_tra+eng", 1, {
    logger: (m) => {
      if (typeof m.progress === "number") {
        const fileBase = (currentFileIndex / totalFiles) * 100;
        const fileSpan = 100 / totalFiles;
        const pct = Math.min(
          99,
          Math.max(5, Math.round(fileBase + m.progress * fileSpan))
        );
        const prefix = totalFiles > 1 ? `（第 ${currentFileIndex + 1}/${totalFiles} 頁）` : "";
        onProgress?.({
          statusLabel: `${prefix}${mapTesseractStatus(m.status)}`,
          progress: pct,
        });
      }
    },
  });

  try {
    const results: string[] = [];
    for (let i = 0; i < files.length; i++) {
      currentFileIndex = i;
      const preprocessed = await preprocessImageForOcr(files[i]);
      const { data } = await worker.recognize(preprocessed);
      // 清理繁體中文 OCR 常見的中文字間多餘空白
      const cleaned = data.text
        .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
        .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (cleaned) {
        results.push(
          totalFiles > 1 ? `--- 第 ${i + 1} 頁掃描結果 ---\n${cleaned}` : cleaned
        );
      }
    }

    onProgress?.({ statusLabel: "文字辨識完成！", progress: 100 });
    return results.join("\n\n");
  } finally {
    await worker.terminate();
  }
}
