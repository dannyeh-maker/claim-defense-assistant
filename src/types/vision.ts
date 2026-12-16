export type VisionDocumentType =
  | "診斷證明書"
  | "醫療費用收據"
  | "處方箋"
  | "出院病摘"
  | "保單條款"
  | "保險公司照會／拒賠函"
  | "其他醫療單據";

export type ReceiptItemCategory =
  | "診察費"
  | "手術費"
  | "藥費"
  | "特殊材料費"
  | "病房費"
  | "處置費"
  | "其他";

export type VisionTargetField = "policyClause" | "medicalDocs" | "insurerNotice";

export type VisionConnectionMode = "proxy_endpoint" | "direct_gemini";

export const DEFAULT_VISION_MODEL = "gemini-3.5-flash-lite";
export const MAX_VISION_QUEUE_FILES = 8;

export type VisionModelId = string;

export type VisionQueueStatus = "pending" | "scanning" | "done" | "error";

export interface VisionQueueItem {
  id: string;
  file: File;
  previewUrl: string | null;
  status: VisionQueueStatus;
  result: VisionScanResult | null;
  assignedField?: VisionTargetField;
  errorMessage: string | null;
}

export interface ClassifiedVisionBatch {
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
}

export interface DocumentMeta {
  documentType: VisionDocumentType;
  hospitalName: string;
  department: string;
  visitOrAdmissionDate: string;
  hasOfficialStamp: boolean;
}

export interface DiagnosisInfo {
  diagnosisName: string;
  doctorOrders: string;
}

export interface ReceiptBreakdownItem {
  itemName: string;
  category: ReceiptItemCategory;
  selfPay: number;
  nhiPay: number;
  note: string;
  isHighCostMaterial?: boolean;
}

export interface ReceiptInfo {
  paymentCategory: string;
  totalAmount: number | null;
  selfPayAmount: number | null;
  nhiAmount: number | null;
  itemizedBreakdown: ReceiptBreakdownItem[];
}

export interface QualityAndVerification {
  confidenceLevel: "high" | "medium" | "low";
  visualBlurWarnings: string[];
  mathCheckPassed: boolean;
  mathCheckNote: string;
}

export interface StructuredMedicalScan {
  documentMeta: DocumentMeta;
  diagnosisInfo: DiagnosisInfo;
  receiptInfo: ReceiptInfo;
  generalContent: string;
  qualityAndVerification: QualityAndVerification;
}

export interface VisionScanResult {
  structured: StructuredMedicalScan;
  redactedEditableSummary: string;
  piiMaskedCount: number;
  fileName: string;
  mimeType: string;
  modelUsed: string;
}

export interface VisionScanConfig {
  connectionMode: VisionConnectionMode;
  apiKey: string;
  proxyEndpoint: string;
  teamPasscode?: string;
  model: VisionModelId;
}
