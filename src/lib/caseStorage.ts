import { redactPiiText } from "@/lib/piiRedactor";
import type { AnalyzeResponse, ScenarioType } from "@/types/claim";

export const SAVED_CASES_STORAGE_KEY = "claim_defense_saved_cases_v1";

export interface SavedCaseRecord {
  id: string;
  name: string;
  savedAt: string;
  scenario: ScenarioType;
  scenarioLabel: string;
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
  visionSummary: string;
  disputeSummary: string;
  result: AnalyzeResponse | null;
}

const SCENARIO_LABELS: Record<ScenarioType, string> = {
  pre_visit: "【就醫／開單前健檢】",
  inquiry_consent: "【收到照會／要求簽同意書】",
  denied_reduced: "【已被拒賠／核減申覆】",
};

export function generateDefaultCaseName(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `案件_${yyyy}-${mm}-${dd}_${hh}${min}`;
}

function makeRecordId(): string {
  return `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadSavedCases(): SavedCaseRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedCaseRecord =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof item.id === "string" &&
          typeof item.name === "string"
      )
      .sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
  } catch {
    return [];
  }
}

function persistCases(records: SavedCaseRecord[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SAVED_CASES_STORAGE_KEY, JSON.stringify(records));
}

export function findCaseByName(
  records: SavedCaseRecord[],
  name: string
): SavedCaseRecord | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return records.find((r) => r.name.trim().toLowerCase() === normalized);
}

export function makeUniqueCaseName(
  records: SavedCaseRecord[],
  baseName: string
): string {
  const trimmed = baseName.trim() || generateDefaultCaseName();
  if (!findCaseByName(records, trimmed)) return trimmed;
  let counter = 2;
  while (findCaseByName(records, `${trimmed}_(${counter})`)) {
    counter += 1;
  }
  return `${trimmed}_(${counter})`;
}

export function saveCaseRecord(params: {
  name: string;
  scenario: ScenarioType;
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
  visionSummary: string;
  result: AnalyzeResponse | null;
  overwriteId?: string;
}): {
  record: SavedCaseRecord;
  allCases: SavedCaseRecord[];
  piiMaskedCount: number;
} {
  const existing = loadSavedCases();

  // 儲存前強制執行 PII 個資去識別化遮罩
  const rPolicy = redactPiiText(params.policyClause || "");
  const rMedical = redactPiiText(params.medicalDocs || "");
  const rNotice = redactPiiText(params.insurerNotice || "");
  const rVision = redactPiiText(params.visionSummary || "");
  const rName = redactPiiText(params.name.trim() || generateDefaultCaseName());

  const piiMaskedCount =
    rPolicy.totalMasked +
    rMedical.totalMasked +
    rNotice.totalMasked +
    rVision.totalMasked +
    rName.totalMasked;

  const disputeSummary =
    params.result && params.result.disputes.length > 0
      ? params.result.disputes
          .slice(0, 3)
          .map((d) => d.name)
          .join("、")
      : "尚未執行分析（僅保存輸入內容）";

  const record: SavedCaseRecord = {
    id: params.overwriteId || makeRecordId(),
    name: rName.redactedText,
    savedAt: new Date().toISOString(),
    scenario: params.scenario,
    scenarioLabel: SCENARIO_LABELS[params.scenario] ?? SCENARIO_LABELS.denied_reduced,
    policyClause: rPolicy.redactedText,
    medicalDocs: rMedical.redactedText,
    insurerNotice: rNotice.redactedText,
    visionSummary: rVision.redactedText,
    disputeSummary,
    result: params.result,
  };

  const filtered = params.overwriteId
    ? existing.filter((item) => item.id !== params.overwriteId)
    : existing;

  const next = [record, ...filtered];
  persistCases(next);

  return { record, allCases: next, piiMaskedCount };
}

export function renameCaseRecord(
  id: string,
  newName: string
): { allCases: SavedCaseRecord[]; error?: string } {
  const trimmed = newName.trim();
  if (!trimmed) {
    return { allCases: loadSavedCases(), error: "檔名不可為空白。" };
  }
  const existing = loadSavedCases();
  const conflict = existing.find(
    (r) => r.id !== id && r.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (conflict) {
    return { allCases: existing, error: `已有相同檔名「${trimmed}」，請使用其他名稱。` };
  }

  const safeName = redactPiiText(trimmed).redactedText;
  const next = existing.map((item) =>
    item.id === id ? { ...item, name: safeName } : item
  );
  persistCases(next);
  return { allCases: next };
}

export function deleteCaseRecord(id: string): SavedCaseRecord[] {
  const existing = loadSavedCases();
  const next = existing.filter((item) => item.id !== id);
  persistCases(next);
  return next;
}

export function downloadCasesAsJson(
  records: SavedCaseRecord[],
  filename: string
): void {
  if (typeof window === "undefined") return;
  const payload = {
    format: "claim-defense-assistant-cases",
    version: 1,
    exportedAt: new Date().toISOString(),
    cases: records,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".json") ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importCasesFromJsonText(jsonText: string): {
  importedCount: number;
  allCases: SavedCaseRecord[];
} {
  const parsed = JSON.parse(jsonText);
  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray(parsed.cases)
      ? parsed.cases
      : parsed && typeof parsed === "object" && typeof parsed.name === "string"
        ? [parsed]
        : [];

  if (rawList.length === 0) {
    throw new Error("JSON 檔案格式不符，找不到可匯入的個案資料。");
  }

  const current = loadSavedCases();
  const validScenarios: ScenarioType[] = [
    "pre_visit",
    "inquiry_consent",
    "denied_reduced",
  ];

  const merged = [...current];
  let importedCount = 0;

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawName = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!rawName) continue;

    const scenario: ScenarioType = validScenarios.includes(obj.scenario as ScenarioType)
      ? (obj.scenario as ScenarioType)
      : "denied_reduced";

    const uniqueName = makeUniqueCaseName(merged, redactPiiText(rawName).redactedText);
    const record: SavedCaseRecord = {
      id: makeRecordId(),
      name: uniqueName,
      savedAt:
        typeof obj.savedAt === "string" && obj.savedAt
          ? obj.savedAt
          : new Date().toISOString(),
      scenario,
      scenarioLabel: SCENARIO_LABELS[scenario],
      policyClause: redactPiiText(
        typeof obj.policyClause === "string" ? obj.policyClause : ""
      ).redactedText,
      medicalDocs: redactPiiText(
        typeof obj.medicalDocs === "string" ? obj.medicalDocs : ""
      ).redactedText,
      insurerNotice: redactPiiText(
        typeof obj.insurerNotice === "string" ? obj.insurerNotice : ""
      ).redactedText,
      visionSummary: redactPiiText(
        typeof obj.visionSummary === "string" ? obj.visionSummary : ""
      ).redactedText,
      disputeSummary:
        typeof obj.disputeSummary === "string" && obj.disputeSummary
          ? obj.disputeSummary
          : "已匯入個案",
      result:
        obj.result && typeof obj.result === "object"
          ? (obj.result as AnalyzeResponse)
          : null,
    };

    merged.unshift(record);
    importedCount += 1;
  }

  if (importedCount === 0) {
    throw new Error("檔案內沒有有效的個案紀錄可供匯入。");
  }

  merged.sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
  persistCases(merged);
  return { importedCount, allCases: merged };
}
