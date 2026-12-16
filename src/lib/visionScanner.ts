import { redactPiiText } from "@/lib/piiRedactor";
import {
  DEFAULT_VISION_MODEL,
  type ReceiptBreakdownItem,
  type ReceiptItemCategory,
  type StructuredMedicalScan,
  type VisionDocumentType,
  type VisionScanConfig,
  type VisionScanResult,
  type VisionTargetField,
} from "@/types/vision";

export const MAX_VISION_FILE_BYTES = 10 * 1024 * 1024; // 10MB

export class VisionProxyError extends Error {
  readonly isAuthError: boolean;
  constructor(message: string, isAuthError = false) {
    super(message);
    this.name = "VisionProxyError";
    this.isAuthError = isAuthError;
  }
}

export const ALLOWED_VISION_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const VALID_DOC_TYPES = new Set<VisionDocumentType>([
  "診斷證明書",
  "醫療費用收據",
  "處方箋",
  "出院病摘",
  "保單條款",
  "保險公司照會／拒賠函",
  "其他醫療單據",
]);

const VALID_RECEIPT_CATEGORIES = new Set<ReceiptItemCategory>([
  "診察費",
  "手術費",
  "藥費",
  "特殊材料費",
  "病房費",
  "處置費",
  "其他",
]);

export interface ProxyHealthStatus {
  reachable: boolean;
  hasGeminiKey: boolean;
  requiresPasscode: boolean;
  modelDefault?: string;
  message: string;
}

export async function checkProxyHealth(
  proxyEndpoint: string
): Promise<ProxyHealthStatus> {
  const endpoint = proxyEndpoint.trim();
  if (!endpoint) {
    return {
      reachable: false,
      hasGeminiKey: false,
      requiresPasscode: false,
      message: "尚未填入中繼端點網址。",
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(endpoint, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        reachable: false,
        hasGeminiKey: false,
        requiresPasscode: false,
        message: `中繼端點回應異常（HTTP ${res.status}）。`,
      };
    }
    const data = (await res.json()) as {
      hasGeminiKey?: boolean;
      requiresPasscode?: boolean;
      modelDefault?: string;
    };
    const hasKey = Boolean(data?.hasGeminiKey);
    const reqPass = Boolean(data?.requiresPasscode);
    return {
      reachable: true,
      hasGeminiKey: hasKey,
      requiresPasscode: reqPass,
      modelDefault: data?.modelDefault,
      message: hasKey
        ? `中繼端點連線正常且已設定伺服器密鑰（預設模型：${data?.modelDefault || DEFAULT_VISION_MODEL}${reqPass ? "｜需輸入團隊存取暗號" : "｜免暗號直接可用"}）。`
        : "中繼端點連線正常，但伺服器尚未設定 GEMINI_API_KEY 密鑰（請執行 scripts/set-proxy-secret.ps1 或至 Cloudflare 後台新增 Secret；或先切換下方備援個人 API Key）。",
    };
  } catch {
    return {
      reachable: false,
      hasGeminiKey: false,
      requiresPasscode: false,
      message: "無法連線至中繼端點（可能網址錯誤、逾時或 CORS 未開通）。",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

const HIGH_COST_MATERIAL_REGEX =
  /水晶體|人工水晶體|達文西|標靶|免疫|化療|荷爾蒙|Tamoxifen|自費藥|骨粉|再生膜|凝集儀|止血|導引|模具|支架|人工關節|雷射|羊膜|PRP|靜脈膠/i;

export function validateVisionFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const inferredMime =
    file.type ||
    (lower.endsWith(".pdf")
      ? "application/pdf"
      : lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
          ? "image/webp"
          : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
            ? "image/jpeg"
            : "");

  if (!ALLOWED_VISION_MIME_TYPES.has(inferredMime)) {
    return "檔案格式不支援。請上傳 JPG、PNG、WebP 圖片或 PDF 檔案。";
  }

  if (file.size > MAX_VISION_FILE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `檔案大小為 ${sizeMb} MB，超過單檔上限 10 MB，請壓縮圖片或拆分 PDF 頁數後再上傳。`;
  }

  return null;
}

export function resolveFileMimeType(file: File): string {
  if (file.type && ALLOWED_VISION_MIME_TYPES.has(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      // 嚴格移除 data:...;base64, 前綴，僅保留純 Base64 字串
      const base64 = result.replace(/^data:[^;]+;base64,/, "").trim();
      if (!base64) {
        reject(new Error("無法讀取檔案內容，請重新選擇檔案。"));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("讀取本機檔案失敗，請重試。"));
    reader.readAsDataURL(file);
  });
}

function buildMultimodalPrompt(targetField: VisionTargetField): string {
  const fieldHint =
    targetField === "policyClause"
      ? "使用者預計將本文件帶入「保單條款」欄位，請完整忠實還原條款條次、名詞定義、手術／化療／放療／2-2-7 限制與除外責任至 generalContent。"
      : targetField === "insurerNotice"
        ? "使用者預計將本文件帶入「保險公司照會／拒賠說明」欄位，請完整還原拒賠或核減理由、照會補件項目及同意書／切結書關鍵文字（特別是有無放棄未來給付字樣）至 generalContent。"
        : "使用者預計將本文件帶入「診斷書／收據／醫囑」欄位，請精準解析診斷證明書、醫療費用收據表格（自費 vs. 健保明細）、處方箋或出院病摘。";

  return [
    "你是台灣保險理賠與醫療單據多模態視覺解析專家。請直接閱讀所附圖片或 PDF 的完整版面結構、表格欄位、醫師手寫字跡與醫院關防印章，並嚴格輸出合法 JSON。",
    fieldHint,
    "",
    "【嚴格解析規則】",
    "1. documentMeta：",
    "   - documentType 僅限：\"診斷證明書\" | \"醫療費用收據\" | \"處方箋\" | \"出院病摘\" | \"保單條款\" | \"保險公司照會／拒賠函\" | \"其他醫療單據\"。",
    "   - hospitalName：從抬頭或關防印章辨識醫療院所名稱（非醫療單據可留空字串）。",
    "   - department：科別（如眼科、骨科、婦產科、腫瘤科等）。",
    "   - visitOrAdmissionDate：就診日、住院起訖日或手術日。務必將民國年（民國 N 年 = 西元 N+1911 年）自動換算為西元 YYYY-MM-DD，並在括號保留原文備註，例如：\"2026-09-12（原件：民國115年9月12日）\"。",
    "   - hasOfficialStamp：是否看到醫院關防、機構章或醫師印章（布林值 true/false）。",
    "2. diagnosisInfo（診斷證明書／病摘適用）：",
    "   - diagnosisName：完整病名與診斷結果（含左右側別、期別、ICD 碼若有）。",
    "   - doctorOrders：完整還原醫囑，特別精準擷取「手術名稱」、「處置方式」、「門診／住院天數」、「需專人看護天數」、「宜休養天數」、「用藥名稱與療程次數」等理賠關鍵字眼。",
    "3. receiptInfo（醫療費用收據適用）：",
    "   - paymentCategory：健保身分／自費身分／健保併部分自費。",
    "   - totalAmount、selfPayAmount、nhiAmount：純數字（非收據填 null）。",
    "   - itemizedBreakdown：逐列還原收據表格所有費用項目，category 僅限：\"診察費\" | \"手術費\" | \"藥費\" | \"特殊材料費\" | \"病房費\" | \"處置費\" | \"其他\"。若屬高價自費醫材（人工水晶體、達文西耗材、自費標靶藥、骨粉、再生膜、定位模具等），請於 note 明確標註。",
    "4. generalContent：若為保單條款、保險公司照會／拒賠函或單據內有重要補充文字，請完整忠實轉錄於此欄位。",
    "5. qualityAndVerification（視覺品質與勾稽驗證）：",
    "   - confidenceLevel：\"high\" | \"medium\" | \"low\"。",
    "   - visualBlurWarnings：陣列。若遇到手寫草書、反光、摺痕、紅印遮字或解析度不足，務必明確指出「哪一個欄位有視覺模糊風險」（例如：\"自費材料費細項數字受紅印遮蓋，依總額減項推算\"），嚴禁因局部模糊而回傳空白或亂碼。",
    "   - mathCheckPassed：收據明細加總與總金額是否相符（非收據填 true）。",
    "   - mathCheckNote：說明驗算結果或差異原因。",
  ].join("\n");
}

const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    documentMeta: {
      type: "OBJECT",
      properties: {
        documentType: { type: "STRING" },
        hospitalName: { type: "STRING" },
        department: { type: "STRING" },
        visitOrAdmissionDate: { type: "STRING" },
        hasOfficialStamp: { type: "BOOLEAN" },
      },
      required: [
        "documentType",
        "hospitalName",
        "department",
        "visitOrAdmissionDate",
        "hasOfficialStamp",
      ],
    },
    diagnosisInfo: {
      type: "OBJECT",
      properties: {
        diagnosisName: { type: "STRING" },
        doctorOrders: { type: "STRING" },
      },
      required: ["diagnosisName", "doctorOrders"],
    },
    receiptInfo: {
      type: "OBJECT",
      properties: {
        paymentCategory: { type: "STRING" },
        totalAmount: { type: "NUMBER", nullable: true },
        selfPayAmount: { type: "NUMBER", nullable: true },
        nhiAmount: { type: "NUMBER", nullable: true },
        itemizedBreakdown: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              itemName: { type: "STRING" },
              category: { type: "STRING" },
              selfPay: { type: "NUMBER" },
              nhiPay: { type: "NUMBER" },
              note: { type: "STRING" },
            },
            required: ["itemName", "category", "selfPay", "nhiPay", "note"],
          },
        },
      },
      required: [
        "paymentCategory",
        "totalAmount",
        "selfPayAmount",
        "nhiAmount",
        "itemizedBreakdown",
      ],
    },
    generalContent: { type: "STRING" },
    qualityAndVerification: {
      type: "OBJECT",
      properties: {
        confidenceLevel: { type: "STRING" },
        visualBlurWarnings: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
        mathCheckPassed: { type: "BOOLEAN" },
        mathCheckNote: { type: "STRING" },
      },
      required: [
        "confidenceLevel",
        "visualBlurWarnings",
        "mathCheckPassed",
        "mathCheckNote",
      ],
    },
  },
  required: [
    "documentMeta",
    "diagnosisInfo",
    "receiptInfo",
    "generalContent",
    "qualityAndVerification",
  ],
};

function sanitizeAndVerifyStructured(raw: unknown): {
  structured: StructuredMedicalScan;
  piiMaskedCount: number;
} {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const metaRaw = (obj.documentMeta ?? {}) as Record<string, unknown>;
  const diagRaw = (obj.diagnosisInfo ?? {}) as Record<string, unknown>;
  const recRaw = (obj.receiptInfo ?? {}) as Record<string, unknown>;
  const qualRaw = (obj.qualityAndVerification ?? {}) as Record<string, unknown>;

  let piiMaskedCount = 0;
  const redactField = (val: unknown): string => {
    if (typeof val !== "string" || !val.trim()) return "";
    const res = redactPiiText(val);
    piiMaskedCount += res.totalMasked;
    return res.redactedText;
  };

  const docTypeCandidate = String(metaRaw.documentType ?? "其他醫療單據") as VisionDocumentType;
  const documentType: VisionDocumentType = VALID_DOC_TYPES.has(docTypeCandidate)
    ? docTypeCandidate
    : "其他醫療單據";

  const breakdownRaw = Array.isArray(recRaw.itemizedBreakdown)
    ? recRaw.itemizedBreakdown
    : [];

  const itemizedBreakdown: ReceiptBreakdownItem[] = breakdownRaw.map((row) => {
    const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
    const catCandidate = String(r.category ?? "其他") as ReceiptItemCategory;
    const category: ReceiptItemCategory = VALID_RECEIPT_CATEGORIES.has(catCandidate)
      ? catCandidate
      : "其他";
    const itemName = redactField(r.itemName);
    const note = redactField(r.note);
    const selfPay = Number.isFinite(Number(r.selfPay)) ? Number(r.selfPay) : 0;
    const nhiPay = Number.isFinite(Number(r.nhiPay)) ? Number(r.nhiPay) : 0;
    const isHighCostMaterial =
      (category === "特殊材料費" && selfPay >= 3000) ||
      (category === "藥費" && selfPay >= 2000 && HIGH_COST_MATERIAL_REGEX.test(`${itemName} ${note}`)) ||
      (selfPay >= 5000 && HIGH_COST_MATERIAL_REGEX.test(`${itemName} ${note}`));

    return {
      itemName: itemName || "未具名項目",
      category,
      selfPay,
      nhiPay,
      note,
      isHighCostMaterial,
    };
  });

  const toNullableNumber = (v: unknown): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const totalAmount = toNullableNumber(recRaw.totalAmount);
  const selfPayAmount = toNullableNumber(recRaw.selfPayAmount);
  const nhiAmount = toNullableNumber(recRaw.nhiAmount);

  // 前端獨立雙重金額勾稽驗算
  let mathCheckPassed = Boolean(qualRaw.mathCheckPassed ?? true);
  let mathCheckNote = redactField(qualRaw.mathCheckNote);

  if (itemizedBreakdown.length > 0 && totalAmount !== null) {
    const sumSelf = itemizedBreakdown.reduce((s, item) => s + item.selfPay, 0);
    const sumNhi = itemizedBreakdown.reduce((s, item) => s + item.nhiPay, 0);
    const sumCombined = sumSelf + sumNhi;

    const matchesCombined = Math.abs(sumCombined - totalAmount) <= 1;
    const matchesSelfOnly = Math.abs(sumSelf - totalAmount) <= 1;

    if (matchesCombined || matchesSelfOnly) {
      mathCheckPassed = true;
      if (!mathCheckNote) {
        mathCheckNote = `前端勾稽相符：明細合計（自費 ${sumSelf.toLocaleString()} 元、健保 ${sumNhi.toLocaleString()} 元）與收據總額 ${totalAmount.toLocaleString()} 元一致。`;
      }
    } else {
      mathCheckPassed = false;
      const diff = totalAmount - sumCombined;
      mathCheckNote = `【金額勾稽提醒】明細合計（自費 ${sumSelf.toLocaleString()} + 健保 ${sumNhi.toLocaleString()} = ${sumCombined.toLocaleString()} 元）與收據總額 ${totalAmount.toLocaleString()} 元相差 ${diff.toLocaleString()} 元。${mathCheckNote ? `（模型備註：${mathCheckNote}）` : "請人工核對模糊或被印章遮蓋之欄位。"}`;
    }
  } else if (!mathCheckNote) {
    mathCheckNote =
      documentType === "醫療費用收據"
        ? "收據未列出完整細項金額，建議向醫院申請「費用明細表」以利核對自費醫材。"
        : "本單據非費用收據，不適用收據金額加總勾稽。";
  }

  const confidenceCandidate = String(qualRaw.confidenceLevel ?? "medium");
  const confidenceLevel: "high" | "medium" | "low" =
    confidenceCandidate === "high" ||
    confidenceCandidate === "medium" ||
    confidenceCandidate === "low"
      ? confidenceCandidate
      : "medium";

  const visualBlurWarnings = Array.isArray(qualRaw.visualBlurWarnings)
    ? qualRaw.visualBlurWarnings
        .map((w) => redactField(w))
        .filter((w) => w.length > 0)
    : [];

  const structured: StructuredMedicalScan = {
    documentMeta: {
      documentType,
      hospitalName: redactField(metaRaw.hospitalName),
      department: redactField(metaRaw.department),
      visitOrAdmissionDate: redactField(metaRaw.visitOrAdmissionDate),
      hasOfficialStamp: Boolean(metaRaw.hasOfficialStamp),
    },
    diagnosisInfo: {
      diagnosisName: redactField(diagRaw.diagnosisName),
      doctorOrders: redactField(diagRaw.doctorOrders),
    },
    receiptInfo: {
      paymentCategory: redactField(recRaw.paymentCategory),
      totalAmount,
      selfPayAmount,
      nhiAmount,
      itemizedBreakdown,
    },
    generalContent: redactField(obj.generalContent),
    qualityAndVerification: {
      confidenceLevel,
      visualBlurWarnings,
      mathCheckPassed,
      mathCheckNote,
    },
  };

  return { structured, piiMaskedCount };
}

export function formatVisionResultToSummary(s: StructuredMedicalScan): string {
  const lines: string[] = [];
  lines.push(`【單據類型】${s.documentMeta.documentType}`);
  if (s.documentMeta.hospitalName) {
    lines.push(
      `醫療院所：${s.documentMeta.hospitalName}${
        s.documentMeta.department ? `（${s.documentMeta.department}）` : ""
      }`
    );
  }
  if (s.documentMeta.visitOrAdmissionDate) {
    lines.push(`就診／住院／手術日期：${s.documentMeta.visitOrAdmissionDate}`);
  }
  if (
    s.documentMeta.documentType === "診斷證明書" ||
    s.documentMeta.documentType === "醫療費用收據" ||
    s.documentMeta.documentType === "處方箋" ||
    s.documentMeta.documentType === "出院病摘"
  ) {
    lines.push(
      `醫院關防／醫師印章：${s.documentMeta.hasOfficialStamp ? "已辨識到印章" : "未辨識到印章（送件前請確認正本用印）"}`
    );
  }

  if (s.diagnosisInfo.diagnosisName) {
    lines.push("");
    lines.push(`【診斷病名】${s.diagnosisInfo.diagnosisName}`);
  }
  if (s.diagnosisInfo.doctorOrders) {
    lines.push(`【醫囑與治療經過】\n${s.diagnosisInfo.doctorOrders}`);
  }

  const hasReceiptData =
    s.receiptInfo.totalAmount !== null ||
    s.receiptInfo.selfPayAmount !== null ||
    s.receiptInfo.itemizedBreakdown.length > 0;

  if (hasReceiptData) {
    lines.push("");
    lines.push("【醫療費用收據摘要】");
    if (s.receiptInfo.paymentCategory) {
      lines.push(`就醫身分：${s.receiptInfo.paymentCategory}`);
    }
    const totals: string[] = [];
    if (s.receiptInfo.totalAmount !== null) {
      totals.push(`總金額 ${s.receiptInfo.totalAmount.toLocaleString()} 元`);
    }
    if (s.receiptInfo.selfPayAmount !== null) {
      totals.push(`自費合計 ${s.receiptInfo.selfPayAmount.toLocaleString()} 元`);
    }
    if (s.receiptInfo.nhiAmount !== null) {
      totals.push(`健保給付 ${s.receiptInfo.nhiAmount.toLocaleString()} 元`);
    }
    if (totals.length > 0) lines.push(totals.join("｜"));

    if (s.receiptInfo.itemizedBreakdown.length > 0) {
      lines.push("費用明細：");
      for (const item of s.receiptInfo.itemizedBreakdown) {
        const highTag = item.isHighCostMaterial ? "【高價自費醫材】" : "";
        const notePart = item.note ? `（備註：${item.note}）` : "";
        lines.push(
          `- [${item.category}] ${highTag}${item.itemName}：自費 ${item.selfPay.toLocaleString()} 元 / 健保 ${item.nhiPay.toLocaleString()} 元${notePart}`
        );
      }
    }
  }

  if (s.generalContent) {
    lines.push("");
    lines.push("【文件原文／補充內容】");
    lines.push(s.generalContent);
  }

  if (s.qualityAndVerification.visualBlurWarnings.length > 0) {
    lines.push("");
    lines.push(
      `【視覺模糊覆核備註】${s.qualityAndVerification.visualBlurWarnings.join("；")}`
    );
  }

  // 最後再保險過一次 PII 去識別化
  return redactPiiText(lines.join("\n").trim()).redactedText;
}

function extractBalancedJson(rawText: string): unknown | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // 嘗試找第一個 { 到最後一個 } 之間的合法 JSON
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(slice);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function parseGeminiRawResponse(
  data: Record<string, unknown>,
  isPdf: boolean
): unknown {
  // 若中繼端已直接回傳結構化物件（含 documentMeta）則直接採用
  if (data && typeof data === "object" && "documentMeta" in data) {
    return data;
  }

  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  const candidate = candidates[0] as
    | {
        finishReason?: string;
        content?: { parts?: Array<{ text?: string }> };
      }
    | undefined;
  const finishReason = candidate?.finishReason;

  if (!candidate) {
    const promptFeedback = data?.promptFeedback as { blockReason?: string } | undefined;
    const blockReason = promptFeedback?.blockReason;
    throw new Error(
      blockReason
        ? `模型拒絕處理此檔案（原因：${blockReason}），請確認圖片內容清晰且未含異常遮蔽。`
        : "視覺模型未回傳有效候選結果，請確認檔案未加密且內容清晰可見。"
    );
  }

  const rawText: string =
    candidate?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || "";

  if (finishReason === "MAX_TOKENS") {
    throw new Error(
      `模型輸出因${isPdf ? " PDF 頁數過多或條款過長" : "單據文字量過大"}遭到截斷（finishReason: MAX_TOKENS），無法組成完整結構化 JSON。建議將 PDF 拆分為單頁或僅上傳關鍵條款／收據頁後重試。`
    );
  }

  if (!rawText) {
    throw new Error(
      `視覺模型未回傳文字內容（finishReason: ${finishReason || "UNKNOWN"}），請確認檔案未受加密保護且影像清晰。`
    );
  }

  const recovered = extractBalancedJson(rawText);
  if (recovered && typeof recovered === "object") {
    return recovered;
  }

  // 容錯降級：若模型未嚴格輸出 JSON 而回傳純文字，保留原文於 generalContent 並標註提醒，避免直接報錯
  return {
    documentMeta: {
      documentType: "其他醫療單據",
      hospitalName: "",
      department: "",
      visitOrAdmissionDate: "",
      hasOfficialStamp: false,
    },
    diagnosisInfo: {
      diagnosisName: "",
      doctorOrders: "",
    },
    receiptInfo: {
      paymentCategory: "",
      totalAmount: null,
      selfPayAmount: null,
      nhiAmount: null,
      itemizedBreakdown: [],
    },
    generalContent: rawText,
    qualityAndVerification: {
      confidenceLevel: "medium",
      visualBlurWarnings: [
        "模型本次以純文字格式回覆而非標準 JSON，系統已自動容錯保留全部擷取文字於右側覆核區，請人工快速核對關鍵欄位。",
      ],
      mathCheckPassed: true,
      mathCheckNote: "非標準結構化收據格式，請人工核對金額。",
    },
  };
}

/**
 * 多模態視覺模型解析單據主函式：
 * 支援兩種安全模式：
 * 1. proxy_endpoint（團隊預設免金鑰模式）：傳送至中繼後端，由伺服器端 GEMINI_API_KEY 代呼叫，並可附帶 X-Team-Passcode 驗證
 * 2. direct_gemini（備援直連模式）：使用僅存於 sessionStorage 的暫存 API Key 直連 Google Gemini REST API
 */
export async function scanMedicalDocumentWithVision(
  file: File,
  targetField: VisionTargetField,
  config: VisionScanConfig
): Promise<VisionScanResult> {
  const fileErr = validateVisionFile(file);
  if (fileErr) {
    throw new Error(fileErr);
  }

  const mimeType = resolveFileMimeType(file);
  const base64Data = await fileToBase64(file);
  const activeModel = (config.model.trim() || DEFAULT_VISION_MODEL).replace(/^models\//, "");
  const isPdf = mimeType === "application/pdf";

  const controller = new AbortController();
  const timeoutMs = isPdf ? 75000 : 50000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let parsedJson: unknown;

    if (config.connectionMode === "proxy_endpoint") {
      const endpoint = config.proxyEndpoint.trim();
      if (!endpoint) {
        throw new VisionProxyError(
          "尚未設定團隊中繼端點網址（NEXT_PUBLIC_PROXY_ENDPOINT），請改用備援「手動輸入 API Key」模式或填入中繼端網址。"
        );
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (config.teamPasscode && config.teamPasscode.trim()) {
        headers["X-Team-Passcode"] = config.teamPasscode.trim();
      }

      let res: Response;
      try {
        res = await fetch(endpoint, {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            fileBase64: base64Data,
            mimeType,
            fileName: file.name,
            targetField,
            model: activeModel,
            prompt: buildMultimodalPrompt(targetField),
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          }),
        });
      } catch (networkErr) {
        if (networkErr instanceof DOMException && networkErr.name === "AbortError") {
          throw networkErr;
        }
        throw new VisionProxyError(
          `無法連線至團隊中繼端點（${endpoint}），可能服務暫時維護或跨網域設定未開通；您可立即切換下方備援模式貼入個人 Gemini API Key 繼續使用。`
        );
      }

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const msg = errBody?.error?.message || errBody?.error || `HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403) {
          throw new VisionProxyError(
            `中繼端點驗證失敗（${msg}）。請確認「團隊存取暗號（Access Passcode）」是否輸入正確，或改用個人備援 API Key。`,
            true
          );
        }
        throw new VisionProxyError(
          `團隊中繼端點回應異常（HTTP ${res.status}：${msg}）。您可於下方切換備援模式貼入個人 Gemini API Key 繼續使用。`
        );
      }

      const rawProxyData = (await res.json()) as Record<string, unknown>;
      parsedJson = parseGeminiRawResponse(rawProxyData, isPdf);
    } else {
      const cleanKey = config.apiKey.trim();
      if (!cleanKey) {
        throw new Error(
          "尚未設定 Gemini API Key。請點選上方設定並貼入免費金鑰（僅暫存於本次分頁 sessionStorage）後再解析。"
        );
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        activeModel
      )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

      // 相容 gemini-3.5-flash-lite：不傳 temperature/topK/topP/penalty，且明確指定 role: "user"
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: buildMultimodalPrompt(targetField) },
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const msg = errBody?.error?.message || `HTTP ${res.status}`;
        if (res.status === 404) {
          throw new Error(
            `找不到模型「${activeModel}」（${msg}）。請於上方設定確認模型名稱（預設為 ${DEFAULT_VISION_MODEL}）。`
          );
        }
        if (res.status === 400 || res.status === 403) {
          throw new Error(
            `Gemini API 請求或金鑰驗證失敗（HTTP ${res.status}：${msg}）。${
              isPdf ? "若上傳的是加密或損毀之 PDF，請解除密碼或改用截圖上傳。" : "請確認 API Key 是否正確。"
            }`
          );
        }
        if (res.status === 413) {
          throw new Error(
            "檔案編碼後體積過大遭 API 拒收（HTTP 413），建議壓縮圖片或拆分 PDF 關鍵頁面後重新上傳。"
          );
        }
        if (res.status === 429) {
          throw new Error(
            `Gemini API 請求過於頻繁或超過額度上限（HTTP 429：${msg}），請稍候 30 秒後再試。`
          );
        }
        throw new Error(`多模態視覺解析失敗（HTTP ${res.status}：${msg}）。`);
      }

      const data = (await res.json()) as Record<string, unknown>;
      parsedJson = parseGeminiRawResponse(data, isPdf);
    }

    const { structured, piiMaskedCount } = sanitizeAndVerifyStructured(parsedJson);
    const redactedEditableSummary = formatVisionResultToSummary(structured);

    return {
      structured,
      redactedEditableSummary,
      piiMaskedCount,
      fileName: file.name,
      mimeType,
      modelUsed: activeModel,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(
        `多模態視覺解析逾時（超過 ${Math.round(timeoutMs / 1000)} 秒）。${
          isPdf
            ? "PDF 頁數較多或檔案較大時容易逾時，建議僅抽取關鍵 1～5 頁（如手術條款或收據頁）再上傳。"
            : "請檢查網路連線或縮小圖片體積後重試。"
        }`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
