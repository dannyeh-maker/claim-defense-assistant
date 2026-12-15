import type { ClauseAnalysisResult } from "@/types/claim";

export const MISSING_CLAUSE_WARNING =
  "【尚未提供條款文字】以下僅為原則性分析，實際仍須以保單條款約定為準";

export function parsePolicyClause(redactedClauseText: string): ClauseAnalysisResult {
  const text = redactedClauseText.trim();

  if (!text) {
    return {
      hasClauseText: false,
      warningBanner: MISSING_CLAUSE_WARNING,
      settingRequirement: {
        label: "未提供條款文字（無法判定）",
        detail:
          "尚未貼上或上傳保單條款，無法確認該保單是否限定住院、是否包含門診手術或門診特定處置，不得擅自假設條款約定。",
        status: "unspecified",
      },
      surgeryStandard: {
        hasSpecificTable: false,
        hasNhi227: false,
        hasNhi226: false,
        hasEquivalenceClause: false,
        detail:
          "尚未提供條款文字，無法判斷是否附有手術倍數表、是否限定健保 2-2-7 手術篇，或是否具「程度相當」協議條款。",
      },
      explicitDefinitions: {
        surgery: "未提供條款文字，須調閱保單條款名詞定義確認。",
        chemotherapy: "未提供條款文字，須確認條款對化學治療是否設有明文定義或除外約定。",
        radiotherapy: "未提供條款文字，須確認條款對放射治療或特定處置之給付範圍與方式。",
        exclusions: ["未提供條款文字，請務必核對保單「除外責任」條文。"],
      },
      extractedHighlights: [
        "請先向保險業務員、客服或保單存摺取得完整條款原文後再次健檢，以確保分析精準度。",
      ],
    };
  }

  // 1. 住院 vs. 門診條件拆解
  const mentionsInpatient = /住院(?:診療|期間|醫療|手術)/.test(text);
  const explicitlyExcludesOutpatient =
    /未明文載列「門診手術」|不包含門診|不給付門診|僅限住院|僅承保住院/.test(text);
  const explicitlyIncludesOutpatient =
    /(?:門診手術|門診化學治療|含門診|門診及住院|於醫院門診實際接受)/.test(text) &&
    !explicitlyExcludesOutpatient;

  let settingStatus: ClauseAnalysisResult["settingRequirement"]["status"] = "unspecified";
  let settingLabel = "條款未明示就醫場所限制";
  let settingDetail = "已提供條款文字，但未明確出現限住院或含門診之關鍵限制語句，建議核對完整契約。";

  if (explicitlyIncludesOutpatient && mentionsInpatient) {
    settingStatus = "mixed_or_conditional";
    settingLabel = "兼含住院與門診（分項適用條件）";
    settingDetail =
      "條款同時提及住院與門診給付項目，須逐條核對各該保險金（如住院醫療雜費、門診手術、門診放療／化療）各自之適用前提。";
  } else if (explicitlyIncludesOutpatient) {
    settingStatus = "outpatient_included";
    settingLabel = "明文包含門診給付";
    settingDetail =
      "條款已明文約定門診給付（如門診手術、門診化療或門診放療），保險公司不得增設條款所無之住院要件。";
  } else if (mentionsInpatient || explicitlyExcludesOutpatient) {
    settingStatus = "inpatient_only";
    settingLabel = "原則限住院診療（未明列門診）";
    settingDetail =
      "條款以「住院診療」為前提，未明文列載門診手術或門診雜費；若屬醫療技術進步致具高度替代性之門診手術（如白內障），可進一步評估主管機關函釋與協議空間。";
  }

  // 2. 手術表 / 健保支付標準 / 程度相當協議條款
  const hasSpecificTable =
    /手術(?:名稱及費用表|表|項目表|倍數表)|附表|特定處置/.test(text);
  const hasNhi227 =
    /2-2-7|第二部第二章第七節|全民健康保險醫療服務給付項目及支付標準/.test(text) &&
    !/未限定須為健保\s*2-2-7/.test(text);
  const hasNhi226 = /2-2-6|第二部第二章第六節|第六節/.test(text);
  const hasEquivalenceClause = /程度相當|協議比照|協議給付/.test(text);

  const surgeryParts: string[] = [];
  if (hasNhi227) {
    surgeryParts.push("明文限定健保支付標準 2-2-7（手術篇）");
  } else if (/未限定須為健保\s*2-2-7/.test(text)) {
    surgeryParts.push("未限定須為健保 2-2-7 手術篇");
  }
  if (hasNhi226) {
    surgeryParts.push("條款提及健保 2-2-6（處置篇）之區分或排除");
  }
  if (hasSpecificTable) {
    surgeryParts.push("載有附表（手術表或特定處置項目表）");
  }
  if (hasEquivalenceClause) {
    surgeryParts.push("具「程度相當」協議條款，未列項目可主張協議比照");
  }

  const surgeryDetail =
    surgeryParts.length > 0
      ? surgeryParts.join("；") + "。"
      : "條款節錄中未見特定手術表或健保 2-2-7 限制文字，建議檢視保單完整附表確認。";

  // 3. 對「手術」、「化學治療」、「放射治療」之明文定義或除外約定
  let surgeryDef = "條款節錄未見「手術」之明文定義（遇爭議時實務常參照 ACS / AMA 外科手術結構性改變標準與契約真意）。";
  if (hasNhi227 && /不負給付責任|不屬/.test(text)) {
    surgeryDef =
      "條款明文以健保 2-2-7 手術篇界定「手術」，並明示排除 2-2-6 處置或非侵入性治療，文意限制較嚴格。";
  } else if (hasNhi227) {
    surgeryDef = "條款將「手術」連結至健保支付標準第二部第二章第七節（2-2-7）。";
  } else if (/手術/.test(text)) {
    surgeryDef = "條款提及手術給付但未設有狹義健保 2-2-7 限制，對未列項目可搭配協議條款或有利被保險人原則解釋。";
  }

  let chemoDef = "條款節錄未涉及化學治療定義。";
  if (/化學治療|化療/.test(text)) {
    if (/並未對「化學治療」設有明文定義|未限定須以靜脈注射/.test(text)) {
      chemoDef =
        "條款未對「化學治療」設有明文定義，亦未限縮為靜脈注射或明文排除口服荷爾蒙／標靶藥物，存在依《保險法》第 54 條及相關判決脈絡解釋空間。";
    } else if (/靜脈|不包括荷爾蒙|不含荷爾蒙|除外/.test(text)) {
      chemoDef =
        "條款對「化學治療」設有特定方式限制或除外文字，須嚴格比對處方藥品機轉與條款用語。";
    } else {
      chemoDef =
        "條款載有化學治療給付，但未見詳細定義條文，應核對完整名詞定義與除外條款。";
    }
  }

  let radioDef = "條款節錄未涉及放射治療或特定處置定義。";
  if (/放射線?治療|放療|電腦刀|光子刀|伽瑪刀|IMRT|VMAT|特定處置/.test(text)) {
    if (/同等級精準放射線治療|同等級/.test(text)) {
      radioDef =
        "條款涵蓋癌症放射線治療，且特定處置附表具「同等級精準放射線治療」之例示／開放文字，可主張比照醫療實質等級認定。";
    } else {
      radioDef =
        "條款提及放射線治療／特定處置給付，須核對按「次」或按「療程」計費及附表列舉項目文字。";
    }
  }

  // 4. 除外約定擷取
  const exclusions: string[] = [];
  if (/不負給付責任|除外|不給付/.test(text)) {
    if (/第六節|2-2-6|非侵入性/.test(text)) {
      exclusions.push("條款明文排除健保 2-2-6 處置或非侵入性治療。");
    }
    if (/美容|外觀/.test(text)) {
      exclusions.push("條款含美容手術或外觀改善之除外約定。");
    }
    if (/牙科/.test(text)) {
      exclusions.push("條款含非因意外所致牙科治療／手術之除外約定。");
    }
    if (/健康檢查/.test(text)) {
      exclusions.push("條款含健康檢查或非治療性處置之除外約定。");
    }
    if (exclusions.length === 0) {
      exclusions.push("條款節錄中出現「不負給付責任／不給付／除外」等限制文字，請逐句核對適用前提。");
    }
  } else {
    exclusions.push("節錄文字中未見明文除外約定，仍請核對保單完整「除外責任」章節。");
  }

  // 5. 重點摘要條列
  const extractedHighlights: string[] = [];
  extractedHighlights.push(`就醫場域要件：${settingLabel}`);
  extractedHighlights.push(`手術與附表規範：${surgeryDetail}`);
  if (/化學治療|化療/.test(text)) {
    extractedHighlights.push(`化學治療條款檢核：${chemoDef}`);
  }
  if (/放射線?治療|放療|特定處置/.test(text)) {
    extractedHighlights.push(`放射治療／特定處置檢核：${radioDef}`);
  }

  return {
    hasClauseText: true,
    settingRequirement: {
      label: settingLabel,
      detail: settingDetail,
      status: settingStatus,
    },
    surgeryStandard: {
      hasSpecificTable,
      hasNhi227,
      hasNhi226,
      hasEquivalenceClause,
      detail: surgeryDetail,
    },
    explicitDefinitions: {
      surgery: surgeryDef,
      chemotherapy: chemoDef,
      radiotherapy: radioDef,
      exclusions,
    },
    extractedHighlights,
  };
}
