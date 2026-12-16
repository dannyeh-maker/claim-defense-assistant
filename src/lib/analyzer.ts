import { COMMON_DISPUTE_TOPICS, KNOWLEDGE_BASE, SYSTEM_DISCLAIMER } from "@/data/knowledgeBase";
import { MISSING_CLAUSE_WARNING, parsePolicyClause } from "@/lib/clauseParser";
import { redactAllInputs } from "@/lib/piiRedactor";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  AssessmentLevel,
  ClauseAnalysisResult,
  CommonDisputeTopic,
  CounterScript,
  DefenseStrategy,
  DisputeCategoryId,
  DisputeMatch,
  DoctorChecklistItem,
  KnowledgeItem,
  NegotiationGuide,
  NegotiationScript,
  NegotiationStep,
  RedLineWarning,
  ScenarioType,
  VerificationReference,
} from "@/types/claim";

const SCENARIO_LABELS: Record<ScenarioType, string> = {
  pre_visit: "【就醫／開單前健檢】",
  inquiry_consent: "【收到照會／要求簽同意書】",
  denied_reduced: "【已被拒賠／核減申覆】",
};

interface DisputeRule {
  id: DisputeCategoryId;
  name: string;
  patterns: RegExp[];
  reasonBuilder: (signals: string[]) => string;
}

const DISPUTE_RULES: DisputeRule[] = [
  {
    id: "outpatient_vs_inpatient",
    name: "門診非住院爭議",
    patterns: [
      /門診手術/,
      /非住院/,
      /未(?:辦理)?住院/,
      /門診(?:化療|放療|領藥|治療|施作)/,
      /僅承保「?住院/,
      /非屬住院期間/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，涉及醫療行為於門診施行與保單住院要件之落差或高度替代性評估。`,
  },
  {
    id: "surgery_vs_procedure",
    name: "手術 vs. 處置認定爭議",
    patterns: [
      /2-2-7/,
      /2-2-6/,
      /處置/,
      /非侵入性/,
      /雷射/,
      /不屬「?手術/,
      /特定處置/,
      /息肉切除/,
      /橡皮筋結紮/,
      /牙周翻瓣/,
      /VMAT|電腦刀|光子刀|伽瑪刀/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，核心爭點在於該醫療行為係屬外科手術（健保 2-2-7 / 組織結構改變）、特定處置或非侵入性治療。`,
  },
  {
    id: "claim_amount",
    name: "理賠金額與收據分項認定爭議",
    patterns: [
      /自費/,
      /水晶體/,
      /未(?:分別)?區分/,
      /未分列/,
      /籠統/,
      /核減/,
      /融通/,
      /協議給付/,
      /雜費/,
      /限額/,
      /材料費/,
      /模具/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，涉及收據費用歸類（手術費 vs. 醫療雜費／自費醫材）或協議給付金額核算問題。`,
  },
  {
    id: "coverage_scope",
    name: "承保範圍與名詞定義爭議",
    patterns: [
      /不在.*給付範圍/,
      /名稱不符/,
      /不符/,
      /化學治療/,
      /荷爾蒙/,
      /Tamoxifen|泰莫西芬/i,
      /標靶/,
      /放射治療|放療/,
      /VMAT|IMRT/i,
      /同等級/,
      /除外/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，爭執重點在於條款對特定治療方式（如化學治療、精準放療、特定處置）之定義範圍與解釋方式。`,
  },
  {
    id: "medical_necessity",
    name: "必要性醫療爭議",
    patterns: [
      /必要性醫療|醫療必要|必要/,
      /美容|外觀/,
      /實驗性|試驗性/,
      /剖腹產/,
      /鼻中隔/,
      /靜脈曲張/,
      /痔瘡/,
      /多汗症|狐臭/,
      /PRP|羊膜/,
      /陰道雷射/,
      /健康檢查|健檢/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，須以客觀檢查數據、診斷依據與診療經過佐證該治療具醫療必要性，非單純美容、保養或健檢。`,
  },
  {
    id: "preexisting_disclosure",
    name: "投保前既往症／告知義務爭議",
    patterns: [
      /既往症/,
      /帶病投保/,
      /告知義務/,
      /書面詢問/,
      /解除契約/,
      /投保前/,
      /訂約時已在疾病/,
      /127\s*條/,
      /64\s*條/,
    ],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，涉及《保險法》第 64 條告知義務（1 個月／2 年除斥期間與因果關係）或第 127 條訂約時已在疾病之免責抗辯。`,
  },
  {
    id: "statute_of_limitations",
    name: "消滅時效（2 年）爭議",
    patterns: [/消滅時效/, /時效/, /逾\s*[2二兩]\s*年/, /超過\s*[2二兩]\s*年/, /逾期申請/, /65\s*條/],
    reasonBuilder: (signals) =>
      `文本出現「${signals.slice(0, 3).join("、")}」等訊號，涉及《保險法》第 65 條 2 年消滅時效起算點、非因疏忽不知情舉證及時效中斷程序。`,
  },
];

function scoreToLevel(score: number): AssessmentLevel {
  if (score >= 72) return "高";
  if (score >= 45) return "中";
  return "低";
}

function detectDisputes(combinedText: string): DisputeMatch[] {
  const matches: Array<{ match: DisputeMatch; weight: number }> = [];

  for (const rule of DISPUTE_RULES) {
    const signals: string[] = [];
    for (const p of rule.patterns) {
      const m = combinedText.match(p);
      if (m && m[0]) {
        signals.push(m[0]);
      }
    }
    if (signals.length > 0) {
      const uniqueSignals = Array.from(new Set(signals));
      const severity: DisputeMatch["severity"] =
        uniqueSignals.length >= 3
          ? "核心爭點"
          : uniqueSignals.length === 2
            ? "次要爭點"
            : "潛在風險";
      matches.push({
        weight: uniqueSignals.length,
        match: {
          id: rule.id,
          name: rule.name,
          severity,
          reason: rule.reasonBuilder(uniqueSignals),
          matchedSignals: uniqueSignals,
        },
      });
    }
  }

  matches.sort((a, b) => b.weight - a.weight);

  if (matches.length === 0) {
    return [
      {
        id: "coverage_scope",
        name: "承保範圍與條款比對（一般健檢）",
        severity: "次要爭點",
        reason:
          "目前輸入資訊尚未出現高度特定之拒賠或核減關鍵詞，建議優先核對保單條款承保範圍、除外責任及收據分項明細。",
        matchedSignals: ["一般條款與單據健檢"],
      },
    ];
  }

  // 確保至少第一個標記為核心爭點
  if (matches[0] && matches[0].match.severity !== "核心爭點") {
    matches[0].match.severity = "核心爭點";
  }

  return matches.map((m) => m.match);
}

function detectTopics(combinedText: string): CommonDisputeTopic[] {
  const lower = combinedText.toLowerCase();
  return COMMON_DISPUTE_TOPICS.filter((topic) =>
    topic.keywords.some((kw) => lower.includes(kw.toLowerCase()))
  );
}

function retrieveKnowledge(
  disputes: DisputeMatch[],
  topics: CommonDisputeTopic[],
  combinedText: string
): KnowledgeItem[] {
  const disputeIds = new Set(disputes.map((d) => d.id));
  const topicKnowledgeIds = new Set(topics.flatMap((t) => t.relatedKnowledgeIds));
  const lower = combinedText.toLowerCase();

  const scored = KNOWLEDGE_BASE.map((item) => {
    let score = 0;
    if (topicKnowledgeIds.has(item.id)) score += 6;
    for (const d of item.applicableDisputes) {
      if (disputeIds.has(d)) score += 3;
    }
    for (const kw of item.keywords) {
      if (lower.includes(kw.toLowerCase())) score += 2;
    }
    return { item, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  // 確保必含金融消費者保護法（評議救濟基礎）與保險法第 54 條（條款解釋基礎）若分數相近
  const selected = scored.slice(0, 7).map((x) => x.item);
  if (!selected.some((k) => k.id === "statute-ins-54")) {
    const ins54 = KNOWLEDGE_BASE.find((k) => k.id === "statute-ins-54");
    if (ins54) selected.push(ins54);
  }
  return selected;
}

function evaluateDimensions(
  clause: ClauseAnalysisResult,
  redactedMedical: string,
  redactedNotice: string,
  disputes: DisputeMatch[],
  topics: CommonDisputeTopic[],
  citedKnowledge: KnowledgeItem[]
): AnalyzeResponse["evaluation"] {
  const combined = `${redactedMedical}\n${redactedNotice}`;
  const isNonInvasiveLaserUnder227 =
    clause.surgeryStandard.hasNhi227 &&
    /雷射|非侵入性|無須切開/.test(combined) &&
    /尿失禁|漏尿|陰道雷射/.test(combined);

  // 1. 條款契合度
  let clauseScore = 62;
  let clauseLevel: AssessmentLevel = "中";
  let clauseRationale = "";

  if (!clause.hasClauseText) {
    clauseScore = 0;
    clauseLevel = "待補件確認";
    clauseRationale =
      "尚未提供保單條款原文，依「條款優先拆解」原則不得擅自假設保單內容；請補齊條款後再行精準評估契合度。";
  } else if (isNonInvasiveLaserUnder227) {
    clauseScore = 24;
    clauseLevel = "低";
    clauseRationale =
      "保單條款明文限定健保 2-2-7 手術篇並排除 2-2-6 處置與非侵入性治療；而門診陰道雷射屬非侵入性光熱刺激、未切開縫合，與條款手術定義契合度偏低，若選用此療程恐面臨高度拒賠風險。";
  } else if (
    /同等級精準放射線治療/.test(clause.explicitDefinitions.radiotherapy) ||
    clause.settingRequirement.status === "outpatient_included"
  ) {
    clauseScore = 76;
    clauseLevel = "高";
    clauseRationale =
      "條款明文涵蓋門診治療或具「同等級精準放射線治療」之開放文字，且未明文排除本次治療方式，於文意與契約真意上具較高契合度。";
  } else if (clause.settingRequirement.status === "inpatient_only") {
    clauseScore = 54;
    clauseLevel = "中";
    clauseRationale =
      "早年條款文字以「住院診療」為前提，形式文意與門診施作存有落差；惟若屬醫療技術演進具高度替代性之項目（如門診白內障）且具「程度相當」協議條款，仍具相當協議與從寬空間。";
  } else {
    clauseScore = 66;
    clauseLevel = scoreToLevel(clauseScore);
    clauseRationale =
      "條款未明文排除本次治療項目，且未見狹義限縮定義；後續攻防關鍵在於結合《保險法》第 54 條契約真意與醫療實質佐證。";
  }

  // 2. 醫療佐證完整度
  let medScore = 35;
  const medChecks: string[] = [];
  const medGaps: string[] = [];

  if (redactedMedical.trim().length > 40) {
    medScore += 15;
    if (/診斷/.test(redactedMedical)) {
      medScore += 12;
      medChecks.push("已載明臨床診斷");
    } else {
      medGaps.push("缺少明確診斷名稱");
    }
    if (/醫囑|治療經過|接受|術式|療程|處方|開立/.test(redactedMedical)) {
      medScore += 12;
      medChecks.push("已敘明診療經過或術式／用藥");
    } else {
      medGaps.push("建議補充完整診療經過與處置方式");
    }
    if (/病理|切片|超音波|內視鏡|尿動力|次數|收據|明細|藥袋/.test(redactedMedical)) {
      medScore += 14;
      medChecks.push("附有客觀檢驗／療程次數或藥品單據資訊");
    } else {
      medGaps.push("建議補充客觀檢查報告或治療摘要");
    }
    if (/未分別列示|籠統|未區分/.test(combined)) {
      medScore -= 18;
      medGaps.push("收據未分列手術費與自費醫材費，急需補申請費用明細表");
    }
    if (/尚未|初步診斷|猶豫/.test(redactedMedical)) {
      medScore -= 8;
      medGaps.push("屬就醫前評估階段，尚未有完整檢查報告（如尿動力學）與正式術後紀錄");
    }
  } else {
    medScore = 20;
    medGaps.push("目前提供之診斷書／收據／醫囑文字偏少，建議補齊完整文件摘要");
  }

  medScore = Math.max(15, Math.min(95, medScore));
  const medRationale = [
    medChecks.length > 0 ? `已具備：${medChecks.join("、")}。` : "",
    medGaps.length > 0 ? `待補強：${medGaps.join("；")}。` : "客觀醫療佐證資料相對完整。",
  ]
    .filter(Boolean)
    .join(" ");

  // 3. 法規與實務支持度
  let regScore = 55;
  const hasStrongLetter = citedKnowledge.some(
    (k) =>
      k.id === "letter-outpatient-alt" ||
      k.id === "letter-10102075411" ||
      k.id === "letter-10302026480"
  );
  const hasTamoxifenRuling = citedKnowledge.some((k) => k.id === "ruling-taichung-tamoxifen");

  if (isNonInvasiveLaserUnder227) {
    regScore = 32;
  } else if (hasStrongLetter && /同意書|切結書|白內障|水晶體/.test(combined)) {
    regScore = 84;
  } else if (hasTamoxifenRuling && /Tamoxifen|泰莫西芬|荷爾蒙/i.test(combined)) {
    regScore = 70;
  } else if (/VMAT|弧形調控/i.test(combined) && /同等級/.test(clause.explicitDefinitions.radiotherapy)) {
    regScore = 78;
  } else if (hasStrongLetter) {
    regScore = 72;
  } else if (disputes.some((d) => d.id === "preexisting_disclosure" || d.id === "statute_of_limitations")) {
    regScore = 60;
  }

  const regRationale = isNonInvasiveLaserUnder227
    ? "依金融消費評議中心參考 ACS / AMA 外科手術定義及健保 2-2-7 條款文意，非侵入性門診雷射於評議與實務上支持度偏低；建議事前與醫師確認傳統／微創手術與雷射之臨床差異及自費風險。"
    : `本案可援引 ${citedKnowledge
        .slice(0, 3)
        .map((k) => k.code)
        .join("、")} 等真實法規／函釋／實務見解脈絡，搭配客觀醫療單據進行有理有據之溝通與申覆。${
        topics.length > 0 ? `（對應實務高頻爭點：${topics.map((t) => t.name).join("、")}）` : ""
      }`;

  return {
    clauseAlignment: {
      label: "條款契合度",
      level: clauseLevel,
      score: clauseScore,
      rationale: clauseRationale,
    },
    medicalEvidence: {
      label: "醫療佐證完整度",
      level: scoreToLevel(medScore),
      score: medScore,
      rationale: medRationale,
    },
    regulatorySupport: {
      label: "法規與實務支持度",
      level: scoreToLevel(regScore),
      score: regScore,
      rationale: regRationale,
    },
  };
}

function buildStrategies(
  scenario: ScenarioType,
  clause: ClauseAnalysisResult,
  disputes: DisputeMatch[],
  combinedText: string,
  citedKnowledge: KnowledgeItem[]
): DefenseStrategy[] {
  const strategies: DefenseStrategy[] = [];
  const disputeIds = new Set(disputes.map((d) => d.id));

  if (!clause.hasClauseText) {
    strategies.push({
      title: "第一步：補齊完整保單條款與附表原文",
      priority: "優先",
      action:
        "在提出申覆或簽署任何文件前，先調閱保單條款完整原文（含名詞定義、手術／特定處置附表、除外責任），確認條款是否限定住院或健保 2-2-7，避免在未見條款下誤判攻防重點。",
      legalBasisCodes: ["《保險法》第 54 條"],
    });
  }

  if (/同意書|切結書|放棄|拋棄|不再給付/.test(combinedText) || scenario === "inquiry_consent") {
    strategies.push({
      title: "拒絕簽署「放棄未來同類治療／手術給付」條款",
      priority: "優先",
      action:
        "書面回覆保險公司：同意就本次個案進行合理協議，但明確拒絕簽署任何拋棄未來另一側或同類手術請求權之約定，並援引金管保理字第 10102075411 號函釋與《保險法》第 54-1 條主張該放棄條款顯失公平。",
      legalBasisCodes: ["金管保理字第 10102075411 號", "《保險法》第 54-1 條"],
    });
  }

  if (/未分別列示|未區分|籠統|水晶體|自費|模具/.test(combinedText) || disputeIds.has("claim_amount")) {
    strategies.push({
      title: "向醫院申請「費用明細表（分項收據）」釐清醫材與手術費",
      priority: "優先",
      action:
        "請醫院開立詳細費用明細表，客觀區分「手術費」與「自費特殊醫材／耗材費（如人工水晶體、定位模具等）」，避免因籠統列項導致無法核對實支實付雜費限額或遭不當壓縮。",
      legalBasisCodes: [
        "金管保二字第 09502525050 號 / 金管保二字第 09802521502 號",
      ],
    });
  }

  if (disputeIds.has("outpatient_vs_inpatient")) {
    strategies.push({
      title: "主張醫療技術演進之高度替代性與危險對價平衡",
      priority: "優先",
      action:
        "若屬原須住院、因醫療技術進步轉為門診施行之治療（如門診白內障手術、門診抗癌治療），應援引主管機關函釋，說明門診施作已實質降低住院天數與成本，要求依個案事實協議或從寬認定。",
      legalBasisCodes: [
        "壽會博字第 99090250 號 / 金管保理字第 09902658711 號 / 金管保壽字第 10602542670 號",
      ],
    });
  }

  if (/Tamoxifen|泰莫西芬|口服荷爾蒙|荷爾蒙/i.test(combinedText)) {
    strategies.push({
      title: "逐字比對早年防癌險「化學治療」文意並強化門診抗癌紀錄",
      priority: "優先",
      action:
        "確認條款是否未對「化學治療」作狹義定義或除外；整理每次門診診療紀錄、病理報告與藥袋明細，說明係以治療乳癌為直接目的之輔助性抗癌藥物治療，並援引臺中地院 105 保險字第 35 號等判決脈絡與《保險法》第 54 條爭取給付。",
      legalBasisCodes: [
        "臺灣臺中地方法院 105 年度保險字第 35 號 / 臺灣高等法院臺中分院 106 年度保險上易字第 7 號 / 107 年度再易字第 15 號民事判決",
        "《保險法》第 54 條",
      ],
    });
  }

  if (/VMAT|弧形調控|電腦刀|光子刀|伽瑪刀|IMRT/i.test(combinedText)) {
    strategies.push({
      title: "回歸條款「同等級精準放射治療」與醫療實質比對",
      priority: "優先",
      action:
        "精準放療雖非傳統外科「手術」，但若特定處置附表已列舉 IMRT／電腦刀／光子刀及「同等級精準放射線治療」，應請醫院出具放射治療摘要與技術說明，佐證 VMAT 屬進階強度調控弧形放射技術，主張符合特定處置或「程度相當」協議給付。",
      legalBasisCodes: [
        "金融消費評議中心見解脈絡（手術定義與結構性改變）",
        "金管保壽字第 10302026480 號",
        "《保險法》第 54 條",
      ],
    });
  }

  if (disputeIds.has("surgery_vs_procedure")) {
    const isLaser227 =
      clause.surgeryStandard.hasNhi227 && /雷射|非侵入性/.test(combinedText);
    strategies.push({
      title: isLaser227
        ? "就醫前風險揭露：門診非侵入性雷射與 2-2-7 手術條款落差大"
        : "檢核健保申報代碼（2-2-7 vs. 2-2-6）與「程度相當」協議空間",
      priority: isLaser227 ? "防禦" : "補強",
      action: isLaser227
        ? "因條款明文限縮健保 2-2-7 手術篇並排除 2-2-6 處置與非侵入性治療，若選擇門診陰道雷射恐無法獲賠。建議就醫前先與醫師客觀討論各治療選項之臨床適應症、侵入性差異與健保申報類別，並將自費預算納入評估。"
        : "向醫院確認該項處置之健保支付標準章節代碼與實際侵入程度（是否涉及切開、切除、縫合或結構改變），若未列於附表則依「程度相當」條款要求協議核算。",
      legalBasisCodes: [
        "金融消費評議中心見解脈絡（手術定義與結構性改變）",
        "金管保壽字第 10302026480 號",
      ],
    });
  }

  if (disputeIds.has("preexisting_disclosure")) {
    strategies.push({
      title: "區分《保險法》第 64 條除斥期間與第 127 條既存疾病舉證",
      priority: "防禦",
      action:
        "核對要保書書面詢問範圍、投保日與確診日之時間軸：確認是否已逾 1 個月／2 年解除契約除斥期間、是否具因果關係；並調閱完整病歷釐清本次事故係投保後新發病或與既往症無關。",
      legalBasisCodes: [
        "《保險法》第 64 條",
        "《保險法》第 127 條",
        "最高法院 86 年台上字第 2113 號 / 76 年台上字第 180 號判例要旨",
      ],
    });
  }

  if (disputeIds.has("statute_of_limitations")) {
    strategies.push({
      title: "即時採取法定時效中斷措施並釐清起算點",
      priority: "防禦",
      action:
        "確認得為請求之日起算是否接近或逾 2 年，檢視有無「非因疏忽而不知情」之客觀事證；若已提出書面請求，務必留意於 6 個月內提起評議或訴訟以維持時效中斷效力。",
      legalBasisCodes: ["《保險法》第 65 條（併參《民法》第 144 條）"],
    });
  }

  // 最後加上評議救濟策略
  if (scenario === "denied_reduced" || strategies.length < 3) {
    strategies.push({
      title: "依序進行書面申覆（30 日期限）與金融消費評議救濟",
      priority: "補強",
      action:
        "將完整條款比對、補件明細與法規函釋整理為正式書面申覆函送交保險公司（留存掛號或電子送件紀錄）；若保險公司逾 30 日未回覆或仍維持不合理拒賠，得於法定期限內向金融消費評議中心申請評議。",
      legalBasisCodes: ["《金融消費者保護法》", "《消費者保護法》第 11、12、22 條及施行細則第 14 條"],
    });
  }

  // 過濾確保所有引用的 legalBasisCodes 都真實存在於知識庫
  const validCodes = new Set(KNOWLEDGE_BASE.map((k) => k.code));
  const citedCodes = new Set(citedKnowledge.map((k) => k.code));
  return strategies.map((s) => ({
    ...s,
    legalBasisCodes: s.legalBasisCodes.filter((c) => validCodes.has(c) || citedCodes.has(c)),
  }));
}

function buildDoctorChecklist(
  scenario: ScenarioType,
  combinedText: string,
  disputes: DisputeMatch[]
): AnalyzeResponse["doctorChecklist"] {
  const items: DoctorChecklistItem[] = [];
  const disputeIds = new Set(disputes.map((d) => d.id));

  // 1. 客觀診斷與適應症確認
  items.push({
    category: "客觀診斷與適應症",
    question:
      "請問本次臨床診斷之完整醫學名稱（含部位／側別或期別）為何？是否有對應的客觀檢查報告（如影像、病理切片、超音波或功能檢查）可一併申請影本留存？",
    objectivePurpose: "釐清客觀醫療事實與治療必要性依據，避免文件資訊不全。",
  });

  // 2. 針對特定情境與爭點加入客觀醫療事實提問
  if (/白內障|水晶體/.test(combinedText)) {
    items.push({
      category: "術式名稱與眼別",
      question:
        "請問診斷證明書上是否已完整載明本次施行之實際術式名稱（例如：超音波晶體乳化術併人工水晶體植入術）及施作眼別（左眼／右眼）？",
      objectivePurpose: "確認手術紀錄與實際施行內容一致，供保險核對眼別與術式。",
    });
    items.push({
      category: "收據與自費醫材明細",
      question:
        "請問是否可請醫院批價／櫃檯協助開立「費用明細表」，分別列示實際手術操作費與自費人工水晶體之品項及金額？",
      objectivePurpose: "協助理賠端依實際發生項目正確核對手術費與醫療雜費限額。",
    });
  }

  if (/Tamoxifen|泰莫西芬|口服荷爾蒙|荷爾蒙|標靶|化學治療/i.test(combinedText)) {
    items.push({
      category: "藥物名稱與抗癌適應症",
      question:
        "請問本次開立之藥品完整學名／商品名（如 Tamoxifen）、每日劑量及臨床適應症（是否為惡性腫瘤術後輔助性抗癌治療）為何？是否可於門診病歷摘要或診斷書中客觀記載實際治療起迄期間與回診次數？",
      objectivePurpose: "完整呈現門診實際接受抗癌藥物治療之客觀經過與診療次數。",
    });
  }

  if (/VMAT|弧形調控|放射治療|放療|電腦刀|光子刀|伽瑪刀/i.test(combinedText)) {
    items.push({
      category: "放射治療技術與療程次數",
      question:
        "請問本次放射治療採用之確切技術名稱（例如：VMAT 弧形調控放射治療併 IGRT 影像導引）、實際完成照射次數及起迄日期為何？可否申請「放射治療摘要」作為客觀紀錄？",
      objectivePurpose: "以醫院正式放療摘要客觀說明技術等級（與 IMRT 等精準放療之臨床關係）及總次數。",
    });
    items.push({
      category: "自費定位與影像導引明細",
      question:
        "請問自費客製化固定模具與影像導引費用之正式收費明細項目名稱與醫療用途為何？",
      objectivePurpose: "釐清自費輔助項目之客觀用途與費用歸屬。",
    });
  }

  if (/尿失禁|漏尿|雷射/.test(combinedText) || disputeIds.has("surgery_vs_procedure")) {
    items.push({
      category: "治療方式與健保申報分類",
      question:
        "請問本次建議／施行之療程屬於侵入性外科手術（是否涉及切開、切除或縫合）或非侵入性門診處置？於健保支付標準中對應之醫令代碼或申報章節為何（例如健保 2-2-7 手術篇、2-2-6 處置篇或全自費處置）？",
      objectivePurpose: "於就醫前或理賠前客觀掌握治療性質，避免因認知落差產生爭議。",
    });
  }

  if (scenario === "pre_visit") {
    items.push({
      category: "替代治療方案比較",
      question:
        "請問依目前檢查結果，除本療程外是否尚有其他臨床建議方案（例如健保給付之傳統／微創手術或保守治療）？各自之適應症、恢復期與預估自費明細大約為何？",
      objectivePurpose: "協助病患在充分知情下綜合評估醫療效果與自身財務負擔。",
    });
  }

  if (disputeIds.has("claim_amount") && !/白內障|水晶體/.test(combinedText)) {
    items.push({
      category: "費用明細與醫令代碼",
      question:
        "請問是否可向院方申請完整「醫療費用明細表」與門診／住院病歷摘要，以利核對各項自費醫材、藥品與處置之實際名稱及金額？",
      objectivePurpose: "提供透明且完整的費用憑證，減少理賠照會往返。",
    });
  }

  if (disputeIds.has("preexisting_disclosure")) {
    items.push({
      category: "初診與確診時間軸",
      question:
        "請問依院方病歷紀錄，本次疾病之首次確診日期與過往就診紀錄之臨床關聯性為何？可否申請完整門診病歷影本？",
      objectivePurpose: "還原客觀發病與就診時間軸，釐清是否屬投保後新發疾病。",
    });
  }

  const complianceNotice =
    "【醫病溝通合規原則】本清單僅供病患與家屬就「客觀醫療事實、適應症、診療經過、處置方式與醫令／藥物名稱」向主治醫師請教與確認，完全尊重醫師專業獨立判斷，嚴禁要求或暗示醫師修改、誇大或虛構任何診斷與醫囑。";

  const plainTextLines = [
    "【給主治醫師的客觀溝通重點清單】",
    complianceNotice,
    "",
    ...items.map(
      (item, idx) =>
        `${idx + 1}. [${item.category}] ${item.question}\n   （確認目的：${item.objectivePurpose}）`
    ),
    "",
    `※ 免責聲明：${SYSTEM_DISCLAIMER}`,
  ];

  return {
    complianceNotice,
    items,
    plainText: plainTextLines.join("\n"),
  };
}

function buildAppealDraft(
  scenario: ScenarioType,
  clause: ClauseAnalysisResult,
  disputes: DisputeMatch[],
  citedKnowledge: KnowledgeItem[],
  combinedRedactedText: string
): AnalyzeResponse["appealDraft"] {
  const primaryDispute = disputes[0]?.name ?? "理賠認定爭議";
  const subjectPrefix =
    scenario === "pre_visit"
      ? "保單理賠認定事前書面確認函（草稿）"
      : scenario === "inquiry_consent"
        ? "理賠照會回覆暨協議意見函（草稿）"
        : "保險理賠申覆暨再議申請書（草稿）";

  const subject = `主旨：關於被保險人 [已遮罩-姓名]（保單號碼：[已遮罩-保單號碼]）${primaryDispute}乙案，敬請 貴公司依契約條款、客觀醫療事實及主管機關函釋重新審核給付。`;

  const legalBullets = citedKnowledge.slice(0, 5).map(
    (k, i) => `（${i + 1}）${k.code}（${k.title}）：${k.summary}`
  );

  const clauseParagraph = clause.hasClauseText
    ? `一、契約條款依據：\n本件保單條款經檢視：${clause.settingRequirement.label}（${clause.settingRequirement.detail}）；${clause.surgeryStandard.detail}。`
    : `一、契約條款依據：\n【注意：目前尚未貼入完整保單條款原文，寄出前請務必補上實際保單條款條次與原文文字。】依《保險法》第 54 條原則，保險契約之解釋應探求當事人真意，不得拘泥於所用文字，有疑義時應作有利於被保險人之解釋。`;

  const consentParagraph =
    /同意書|切結書|放棄|拋棄|不再給付/.test(combinedRedactedText) ||
    scenario === "inquiry_consent"
      ? `\n四、關於「協議同意書」之嚴正立場：\n貴公司照會所附同意書若載有「拋棄未來相同手術或同類治療給付請求權」等條款，顯與金管保理字第 10102075411 號函釋意旨不符，並涉《保險法》第 54-1 條顯失公平之虞。本人恕難簽署任何放棄未來權益之約定，僅願就本次實際醫療費用與給付項目進行公平合理之協議。`
      : "";

  const requestSection =
    scenario === "pre_visit"
      ? `五、具體請求事項：\n懇請 貴公司就前述預計接受之醫療處置，於書面回覆中明確說明本保單各附約之給付認定標準、所需檢附之客觀文件及費用明細格式，俾利保戶事前妥善評估與配合辦理。`
      : `五、具體請求事項：\n1. 懇請 貴公司重新審酌前開契約條款、補附之客觀醫療證明（診斷證明書、費用明細表／療程摘要）及主管機關函釋與實務見解，依法核付應有之保險金。\n2. 如 貴公司仍認有核減或拒賠之處，請具體載明所依據之保單條款條次、客觀醫學理由及計算明細，以書面回覆。\n3. 謹請 貴公司本於《金融消費者保護法》公平待客原則，於收受本函後 30 日內惠予處理回覆；如未能獲致合理處理，本人將保留向財團法人金融消費評議中心申請評議之權利。`;

  const content = [
    `受文者：[請填寫保險公司名稱] 理賠部／保戶申訴單位`,
    `申請人（被保險人）：[已遮罩-姓名]（身分證字號：[已遮罩-身分證字號]）`,
    `保單號碼：[已遮罩-保單號碼]`,
    `聯絡方式：[已遮罩-電話]`,
    ``,
    subject,
    ``,
    `說明：`,
    clauseParagraph,
    ``,
    `二、客觀醫療事實與佐證文件：\n被保險人因客觀疾病／傷害經主治醫師專業診斷並施行必要醫療處置（詳細診斷名稱、治療日期、術式／用藥／療程次數及醫院開立之費用明細表詳如附件），均係以治療疾病為直接目的之必要醫療行為，非屬條款除外範圍。`,
    ``,
    `三、相關法規、主管機關函釋與實務見解：\n${legalBullets.join("\n")}`,
    consentParagraph,
    ``,
    requestSection,
    ``,
    `附件：`,
    `1. 診斷證明書影本`,
    `2. 醫療費用收據及分項費用明細表影本`,
    `3. 相關檢查報告／病理報告／放射治療摘要或用藥明細影本`,
    ``,
    `申請人簽名：____________________　日期：中華民國 ____ 年 ____ 月 ____ 日`,
    ``,
    `--------------------------------------------------`,
    `【免責聲明】${SYSTEM_DISCLAIMER}`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return {
    subject: `${subjectPrefix}｜${primaryDispute}`,
    content,
  };
}

function buildNegotiationGuide(
  scenario: ScenarioType,
  clause: ClauseAnalysisResult,
  disputes: DisputeMatch[],
  combinedText: string
): NegotiationGuide {
  const disputeIds = new Set(disputes.map((d) => d.id));
  const isConsentCase =
    scenario === "inquiry_consent" ||
    /同意書|切結書|放棄|拋棄|不再給付|融通/.test(combinedText);
  const isCataract = /白內障|水晶體/.test(combinedText);
  const isTamoxifen = /Tamoxifen|泰莫西芬|口服荷爾蒙|荷爾蒙/i.test(combinedText);
  const isLaser227 =
    clause.surgeryStandard.hasNhi227 && /雷射|非侵入性/.test(combinedText);
  const isVmat = /VMAT|弧形調控|電腦刀|光子刀|伽瑪刀|IMRT/i.test(combinedText);

  // 1. 談判核心定位
  let stanceSummary =
    "談判目標不是和承辦人爭吵，而是「把口頭推託轉成書面紀錄、把模糊理由拉回保單條款與主管機關函釋」，讓理賠端評估若進入正式申訴／評議將承擔不利風險，進而願意合理核付或協議。";
  if (scenario === "pre_visit") {
    stanceSummary =
      "就醫前談判的核心在於「先拿到書面認定標準、先算清自費風險」。在還沒花錢前您擁有最高主動權，切勿只聽口頭保證「應該會賠」，務必請客服或理賠端透過電子郵件或書面回覆確認。";
  } else if (isConsentCase) {
    stanceSummary =
      "收到照會或協議同意書時，代表保險公司其實有意給付，只是想壓低金額或夾帶放棄未來權益條款。談判核心是「堅定拆開處理：願意就本次合理協議，但絕不簽署放棄未來同類給付之同意書」。";
  }

  // 2. 四階段談判實戰步驟
  const steps: NegotiationStep[] = [
    {
      stepNumber: 1,
      phase: "戰前準備｜盤點籌碼與底線",
      goal: "開口前先掌握條款原文、補齊客觀單據，不打無準備之仗。",
      howToDo: !clause.hasClauseText
        ? "您尚未貼入完整條款文字，開口前請先向客服或保單存摺調閱完整條款與附表，確認「住院／門診」與「2-2-7」限制，再備妥診斷書與費用明細表。"
        : "先將本案關鍵條文、醫院費用明細表／療程摘要，以及對應之主管機關函釋文號整理在手邊，明確設定「理想金額」與「可接受協議底線」。",
      tip: "理賠承辦通常只看送進來的單據；把「費用明細表」與「客觀檢查報告」一次補齊，往往比電話吵架有效十倍。",
    },
    {
      stepNumber: 2,
      phase: "開場定調｜禮貌、留證、要書面依據",
      goal: "建立理性專業形象，並把對方所有口頭說詞轉成可追蹤的書面紀錄。",
      howToDo:
        "致電理賠承辦或客服時，先禮貌報上案號並記下「通話日期、時間、承辦人姓氏與分機」，直接請對方說明「核減／拒賠所依據的具體保單條款第幾條第幾項」，並要求提供書面或電子郵件回覆。",
      tip: "口氣越冷靜、越像懂流程的內行人，對方越不敢用「公司規定就是這樣」敷衍帶過。",
    },
    {
      stepNumber: 3,
      phase: "核心攻防｜對準條款與函釋，拒絕不當陷阱",
      goal: "針對對方理由逐點提出法規、函釋與醫療實質反駁，絕不現場鬆口讓步。",
      howToDo: isConsentCase
        ? "明確表明：依金管保理字第 10102075411 號函釋與《保險法》第 54-1 條，拒絕簽署任何「放棄未來同類手術／治療給付」條款；若需協議，僅就本次費用明細進行合理核算。"
        : "不跟對方爭執「感性委屈」，而是緊扣條款文字、醫療事實與主管機關函釋（如《保險法》第 54 條、程度相當原則或醫療替代性函釋），詢問對方：「若我們補上醫院正式明細／摘要，貴公司是否可重新送審？」",
      tip: "電話中若對方提出較低的和解金額或要求立刻簽文件，一律回答：「謝謝您的說明，我需要把條件帶回確認條款後再以書面回覆。」",
    },
    {
      stepNumber: 4,
      phase: "收尾施壓｜設定期限與善用申訴／評議籌碼",
      goal: "給出明確回覆時間點，必要時平滑升級至正式書面申訴（30 日）與金融消費評議中心。",
      howToDo:
        "通話結束後，立刻將雙方溝通重點整理成一封簡短文字（Email 或客服信箱）寄出留證，並禮貌提醒：「若貴公司維持原核定，煩請於 7 個工作日內提供正式書面理由，後續將依《金融消費者保護法》提出書面申訴（30 日處理期限）及向金融消費評議中心申請評議。」",
      tip: "語氣保持客氣但堅定，讓對方知道您熟悉法定救濟程序，通常會促使案件轉交資深覆核主管重新審視。",
    },
  ];

  // 3. 客製化溝通話稿（可直接照唸或複製）
  const scripts: NegotiationScript[] = [];

  // 話稿 A：電話開場／要求書面依據
  scripts.push({
    id: "script-phone-opening",
    channel: "電話口語",
    title:
      scenario === "pre_visit"
        ? "話稿 A｜就醫前致電理賠／客服確認承保標準"
        : "話稿 A｜致電理賠承辦開場與索取書面條款依據",
    whenToUse:
      scenario === "pre_visit"
        ? "接受自費治療或手術前，致電保險公司客服／理賠部詢問認定原則時使用。"
        : "收到照會、核減或拒賠通知後，第一通電話與承辦人溝通時使用。",
    script:
      scenario === "pre_visit"
        ? `「您好，我是保戶 [已遮罩-姓名]，保單號碼 [已遮罩-保單號碼]。請問您貴姓？分機號碼是多少？\n我近期經醫師診斷預計接受相關治療，想在就醫前先確認這張保單的給付認定標準。請問如果醫院開立正式診斷書與費用明細表，這項治療在我們保單條款裡是對應哪一條給付？有沒有健保 2-2-7 或住院要件限制？\n為了避免日後認知落差，方便請您將剛剛說明的條款依據與所需文件，用電子郵件或書面回覆給我留存嗎？謝謝您！」`
        : `「您好，我是保戶 [已遮罩-姓名]，保單號碼 [已遮罩-保單號碼]，想詢問本次理賠案的審核進度與理由。請問承辦人員您貴姓？分機是多少？\n我有收到貴公司的通知，但想先確認一下：這次核減／拒賠具體是依據保單條款的『第幾條、第幾項』？以及是針對哪一份醫療文件的記載有疑義？\n麻煩您協助將具體條款條次與計算明細用書面或 Email 寄給我，我這邊會依據實際醫療單據再整理正式回覆給貴公司，謝謝您！」`,
  });

  // 話稿 B：針對本案核心爭點的客製說帖
  let coreTitle = "話稿 B｜核心爭點攻防說帖（條款＋法規函釋）";
  let coreWhen = "承辦人說明拒賠或核減理由後，您回應並提出具體主張時使用。";
  let coreBody = `「承辦您好，我理解公司有內部審核流程，但理賠認定仍應回歸保單條款原文與主管機關函釋。依《保險法》第 54 條規定，契約解釋應探求當事人真意，條款若有疑義應作有利於被保險人之解釋。\n本次治療均有主治醫師客觀診斷與完整診療經過，我這邊會再向醫院補申請詳細費用明細表與病歷摘要，請貴公司依補件後的客觀事實重新送覆核審查。」`;

  if (isConsentCase && isCataract) {
    coreTitle = "話稿 B｜拒絕簽署放棄未來給付同意書＋白內障收據分項說帖";
    coreWhen = "保險公司要求簽署「未來另一眼或同類手術不再給付」同意書，並以非住院／收據未分列壓低金額時使用。";
    coreBody = `「承辦您好，關於貴公司寄來的『協議理賠同意書』，我有兩點想很誠懇地跟貴公司溝通：\n第一，同意書裡面寫到『日後右眼或施行相同白內障手術不再給付』，但主管機關金管保理字第 10102075411 號函釋已經明確規定，協議給付不能要求保戶放棄未來相同手術的給付權益，這也涉及《保險法》第 54-1 條顯失公平的問題，所以我沒辦法簽署放棄未來權益的文字。\n第二，白內障現在在臨床上幾乎都是門診手術，壽會博字第 99090250 號與金管保壽字第 10602542670 號函釋都強調具高度替代性、有收保費承擔危險對價的案件宜從寬或協議認定。至於收據沒有分列手術費和自費水晶體的部分，我這週會向醫院申請『費用明細表』補件給貴公司，請貴公司收到明細後，只針對本次理賠金額重新核算，並移除放棄未來給付的條款。」`;
  } else if (isConsentCase) {
    coreTitle = "話稿 B｜拒絕不當放棄條款同意書之談判話稿";
    coreWhen = "被要求簽署含「融通僅此一次」「未來同類治療不再給付」字樣之同意書時使用。";
    coreBody = `「承辦您好，謝謝貴公司願意就本案進行協議，但我仔細看過同意書內容，裡面包含放棄未來同類治療或手術給付請求權的條款。\n依據金管保理字第 10102075411 號函釋以及《保險法》第 54-1 條精神，協議給付不得要求保戶拋棄未來合法權益。我願意就『本次個案的理賠金額』理性討論，但請貴公司刪除放棄未來請求權的文字後再提供修正版協議書給我確認。」`;
  } else if (isTamoxifen) {
    coreTitle = "話稿 B｜乳癌口服荷爾蒙藥物（Tamoxifen）化療認定說帖";
    coreWhen = "保險公司以「非傳統靜脈化療」「門診領藥非住院」為由拒賠時使用。";
    coreBody = `「承辦您好，我仔細核對過這張早年防癌險的條款，條款裡對『化學治療』並沒有明文限定必須是靜脈注射，也沒有將口服荷爾蒙抗癌藥物列為除外責任。\n我這幾次門診都是因惡性腫瘤術後由腫瘤科主治醫師評估開立 Tamoxifen 作為直接抗癌治療，並且有完整病理報告、門診紀錄與藥袋明細。法院實務上（如臺中地院 105 年度保險字第 35 號及臺中高分院相關判決脈絡）也強調應檢視不同年代保單條款有無明文限縮，並適用《保險法》第 54 條有利被保險人解釋原則。請貴公司將這幾次門診明細與我們的書面申覆一併送請覆核單位重新審酌。」`;
  } else if (isLaser227) {
    coreTitle = "話稿 B｜就醫前確認 2-2-7 手術限制與替代方案說帖";
    coreWhen = "就醫前發現條款明文限縮健保 2-2-7 手術篇，向保險公司確認「門診雷射」與「吊帶手術」給付差異時使用。";
    coreBody = `「您好，我手邊這張保單條款有載明手術限健保支付標準 2-2-7 手術篇，並排除 2-2-6 處置與非侵入性治療。因為主治醫師目前有提供『中段尿道懸吊手術』和『自費門診陰道雷射』兩種評估方向，我想在決定前確認：\n1. 若選擇健保 2-2-7 所列之尿失禁手術，本保單門診／住院手術及相關自費醫材的給付範圍與額度為何？\n2. 若選擇非侵入性門診陰道雷射，貴公司是否確定不屬於本條款承保範圍？\n麻煩您協助以書面或電子郵件回覆，讓我能和醫師討論最適合的醫療與財務規劃。」`;
  } else if (isVmat) {
    coreTitle = "話稿 B｜乳癌 VMAT 精準放射治療／特定處置比照說帖";
    coreWhen = "保險公司以「附表未逐字列出 VMAT」為由拒賠特定處置保險金時使用。";
    coreBody = `「承辦您好，關於特定處置保險金未核付的部分，我確認過保單第十四條附表文字，除了列舉電腦刀、光子刀、伽瑪刀與強度調控放射治療（IMRT）之外，還有明文載明『及同等級精準放射線治療』。\n我這次接受的 25 次 VMAT（弧形調控放射治療）併 IGRT 影像導引，在臨床上正是 IMRT 的進階精準放射技術，並非只因英文縮寫不同就排除在外。我會補附醫院正式的『放射治療摘要』與自費項目明細，請貴公司依條款『同等級精準放射線治療』文字及《保險法》第 54 條契約真意重新審核。」`;
  } else if (disputeIds.has("preexisting_disclosure")) {
    coreTitle = "話稿 B｜回應既往症／告知義務爭議說帖（§64 與 §127 區分）";
    coreWhen = "保險公司質疑帶病投保或違反告知義務時使用。";
    coreBody = `「承辦您好，關於貴公司提及過往病史或告知義務的疑義，煩請貴公司以書面具體說明：本次是主張《保險法》第 64 條（書面詢問告知義務）還是第 127 條（訂約時已在疾病）？\n如果是第 64 條，也請一併確認是否仍在 1 個月／2 年除斥期間內，以及未告知事項與本次事故是否具有因果關係；我這邊也會向醫院申請完整初診與確診病歷影本，以客觀時間軸來核對釐清。」`;
  }

  scripts.push({
    id: "script-core-argument",
    channel: "電話口語",
    title: coreTitle,
    whenToUse: coreWhen,
    script: coreBody,
  });

  // 話稿 C：LINE / Email 文字留證與催辦
  scripts.push({
    id: "script-written-record",
    channel: "文字留證（Email／LINE）",
    title: "話稿 C｜通話後「文字留證」與補件追蹤訊息（Email / LINE 適用）",
    whenToUse: "每次講完電話後，立刻傳送給業務員或寄至保險公司客服信箱，避免口說無憑。",
    script: `【理賠溝通紀錄確認｜保單號碼：[已遮罩-保單號碼]】\n您好，感謝您於今日（____年____月____日）協助說明本案審核情形。茲整理今日溝通重點如下以利雙方留存確認：\n1. 貴公司目前針對本案之主要疑義／核定理由為：[填入對方口頭說法]。\n2. 本人預計補附之客觀文件為：[如：醫院費用明細表／診斷書／放療摘要／正式申覆書]。\n3. 煩請 貴公司於收受補件後 7 個工作日內，以書面或電子郵件回覆覆核結果及具體條款依據。如有需再配合事項，亦請以文字通知，謝謝協助！`,
  });

  // 話稿 D：僵局升級（申訴 30 日與評議中心）
  scripts.push({
    id: "script-escalation",
    channel: "僵局升級",
    title: "話稿 D｜對方堅持不合理拒賠或拖延時的「平靜升級」話稿",
    whenToUse: "溝通陷入僵局、對方只重複「公司規定」或超過 2 週無下文時使用。",
    script: `「承辦您好，謝謝您這段時間的協助，我了解第一線承辦有權限考量。既然雙方對條款解釋與主管機關函釋的認定仍有落差，為免耽誤雙方時間，我今天就會把正式的『書面申覆暨再議申請書』連同完整醫療明細寄交貴公司保戶申訴單位。\n依《金融消費者保護法》規定，煩請貴公司於收文後 30 日內給予正式書面回覆；若屆時仍無法達成合理共識，我會將貴公司的書面核定函與完整醫療證據一併提交財團法人金融消費評議中心進行公正評議。再次謝謝您的協助。」`,
  });

  // 4. 保險公司常見推託話術 → 反制回應對照表
  const counterScripts: CounterScript[] = [
    {
      insurerLine: "「這是公司特別幫您爭取的專案融通，但要簽同意書以後同類手術不能再賠喔！」",
      hiddenTrap: "利用「融通」話術誘導保戶放棄未來合法請求權（如白內障另一眼）。",
      yourReply:
        "「謝謝貴公司美意，但依金管保理字第 10102075411 號函釋與《保險法》第 54-1 條，協議給付不得要求保戶放棄未來同類手術權益。請移除該條款，我們只就本次理賠金額協議。」",
    },
    {
      insurerLine: "「我們公司內部理賠手冊／電腦系統判定就是這樣，沒辦法賠。」",
      hiddenTrap: "拿非契約內容的「內部規範」當作拒賠依據，迴避條款檢驗。",
      yourReply:
        "「保險契約的權利義務是以『保單條款原文』與《保險法》為準，不是以內部手冊為準。煩請將拒賠依據對應到保單『第幾條第幾項』，並以書面回覆給我。」",
    },
    {
      insurerLine: "「這個項目沒有寫在手術表／附表裡面，所以不能理賠。」",
      hiddenTrap: "忽略條款中的「程度相當」協議條款或例示開放文字。",
      yourReply:
        "「依金管保壽字第 10302026480 號函釋與示範條款精神，未載明於附表者應依醫療實質與保戶協議比照『程度相當』項目核算，並非未列載即可直接拒賠。」",
    },
    {
      insurerLine: "「我們顧問醫師審查認為沒有必要／不屬於條款定義，不服的話您去評議。」",
      hiddenTrap: "以權威口吻施壓，期待保戶嫌麻煩而放棄權益。",
      yourReply:
        "「好的，沒問題。那請貴公司將顧問醫師的具體醫學審查意見與條款依據完整載明於書面拒賠函中寄給我，我收到後會依《金融消費者保護法》先提正式書面申訴，再送交金融消費評議中心由獨立醫療專家審視。」",
    },
  ];

  return {
    stanceSummary,
    steps,
    scripts,
    counterScripts,
    dosAndDonts: {
      dos: [
        "全程保持冷靜禮貌，記錄每次通話的日期、時間、承辦人姓氏與分機。",
        "口頭溝通後立刻補寄 Email 或 LINE 文字紀錄，把所有承諾與理由書面化。",
        "用「客觀單據（費用明細表、檢查報告、放療／病歷摘要）」搭配「核實條款與函釋」談判。",
        "留意 2 年消滅時效（《保險法》第 65 條）與書面申訴 30 日回覆期限。",
      ],
      donts: [
        "切勿在電話中情緒謾罵或威脅，容易讓案件失去理性協議空間。",
        "切勿在未逐字審閱前，當場簽署任何「同意書」、「和解書」或「切結書」。",
        "切勿只聽口頭說「應該會賠／不會賠」，未留書面就貿然決定或放棄權益。",
        "絕不要求或暗示醫師修改、誇大或虛構診斷書與醫囑（涉違法且反傷自身公信力）。",
      ],
    },
  };
}

function buildRedLineWarnings(
  scenario: ScenarioType,
  combinedText: string
): RedLineWarning[] {
  const consentTriggered =
    scenario === "inquiry_consent" ||
    /同意書|切結書|放棄|拋棄|不再給付|融通/.test(combinedText);

  const limitationTriggered =
    /消滅時效|時效|逾\s*[2二兩]\s*年|超過\s*[2二兩]\s*年|逾期/.test(combinedText);

  return [
    {
      id: "redline-consent-waiver",
      level: "critical",
      title: "紅線警示：切勿輕率簽署「放棄未來同類治療／手術給付」同意書或切結書",
      triggered: consentTriggered,
      description:
        "實務上常見保險公司於協議或融通給付時（例如白內障先開單眼），要求保戶簽署「日後另一眼或施行相同手術不再給付」之同意書。依金管保理字第 10102075411 號函釋，辦理手術協議給付不得違反公平原則要求保戶放棄未來權益，否則恐涉《保險法》第 54-1 條顯失公平而無效。簽署任何文件前務必逐字確認。",
      basis: "金管保理字第 10102075411 號、《保險法》第 54-1 條",
    },
    {
      id: "redline-statute-limitation",
      level: limitationTriggered ? "critical" : "warning",
      title: "紅線警示：2 年消滅時效起算、中斷與《民法》第 144 條注意事項",
      triggered: limitationTriggered,
      description:
        "依《保險法》第 65 條，保險契約請求權自「得為請求之日」起經過 2 年不行使而消滅（利害關係人能證明非因疏忽不知情者，自知情日起算）。特別注意：僅口頭或書面請求而未於 6 個月內起訴或申請評議者，時效視為不中斷；另依《民法》第 144 條，時效完成係賦予保險人抗辯權，若保險人已自願給付則不得請求返還。",
      basis: "《保險法》第 65 條、《民法》第 144 條",
    },
    {
      id: "redline-ombudsman-stats",
      level: "info",
      title: "統計解讀防呆：「評議爭議占比」不等於「拒賠率」或「評議成功率」",
      triggered: true,
      description:
        "參考金融消費評議中心公開統計時，某一爭議類型（例如必要性醫療或手術認定）的「評議案件占比高」，僅代表該類案件較常進入爭議程序，並不等同於該險種或該疾病的整體拒賠率，亦不代表評議勝率高低；個案勝負仍完全取決於保單條款文字與客觀醫療證據。",
      basis: "《金融消費者保護法》評議實務觀念",
    },
  ];
}

export function analyzeClaim(req: AnalyzeRequest): AnalyzeResponse {
  // Step 1: 嚴格優先執行個資去識別化防線（PII Redaction）
  const redaction = redactAllInputs({
    policyClause: req.policyClause ?? "",
    medicalDocs: req.medicalDocs ?? "",
    insurerNotice: req.insurerNotice ?? "",
  });

  const safePolicy = redaction.policyClause.redactedText;
  const safeMedical = redaction.medicalDocs.redactedText;
  const safeNotice = redaction.insurerNotice.redactedText;
  const combinedSafeText = `${safePolicy}\n${safeMedical}\n${safeNotice}`;

  // Step 2: 條款條件優先拆解（Clause-First）
  const clauseAnalysis = parsePolicyClause(safePolicy);

  // Step 3: 爭點分類、知識庫比對與三維攻防評估
  const disputes = detectDisputes(combinedSafeText);
  const matchedTopics = detectTopics(combinedSafeText);
  const citedKnowledge = retrieveKnowledge(disputes, matchedTopics, combinedSafeText);
  const verificationMap = new Map<string, VerificationReference>();
  for (const k of citedKnowledge) {
    for (const ref of k.verificationRefs) {
      if (!verificationMap.has(ref.id)) {
        verificationMap.set(ref.id, ref);
      }
    }
  }
  const verificationRefs = Array.from(verificationMap.values());
  const evaluation = evaluateDimensions(
    clauseAnalysis,
    safeMedical,
    safeNotice,
    disputes,
    matchedTopics,
    citedKnowledge
  );
  const strategies = buildStrategies(
    req.scenario,
    clauseAnalysis,
    disputes,
    combinedSafeText,
    citedKnowledge
  );

  // Step 4: 雙向實務產出與防呆紅線
  const doctorChecklist = buildDoctorChecklist(req.scenario, combinedSafeText, disputes);
  const appealDraft = buildAppealDraft(
    req.scenario,
    clauseAnalysis,
    disputes,
    citedKnowledge,
    combinedSafeText
  );
  const negotiationGuide = buildNegotiationGuide(
    req.scenario,
    clauseAnalysis,
    disputes,
    combinedSafeText
  );
  const redLineWarnings = buildRedLineWarnings(req.scenario, combinedSafeText);

  return {
    analyzedAt: new Date().toISOString(),
    scenario: req.scenario,
    scenarioLabel: SCENARIO_LABELS[req.scenario] ?? SCENARIO_LABELS.denied_reduced,
    redaction,
    clauseAnalysis,
    disputes,
    matchedTopics,
    evaluation,
    strategies,
    citedKnowledge,
    verificationRefs,
    doctorChecklist,
    appealDraft,
    negotiationGuide,
    redLineWarnings,
    disclaimer: SYSTEM_DISCLAIMER,
  };
}

export { MISSING_CLAUSE_WARNING };
