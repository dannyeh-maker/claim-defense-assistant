export type ScenarioType = "pre_visit" | "inquiry_consent" | "denied_reduced";

export type DisputeCategoryId =
  | "medical_necessity"
  | "claim_amount"
  | "coverage_scope"
  | "surgery_vs_procedure"
  | "outpatient_vs_inpatient"
  | "preexisting_disclosure"
  | "statute_of_limitations";

export type KnowledgeItemType = "statute" | "letter" | "ruling" | "ombudsman" | "topic";

export type VerificationCategory = "court" | "law" | "ruling" | "ombudsman" | "medical";

export interface VerificationReference {
  id: string;
  category: VerificationCategory;
  title: string;
  citationCode: string;
  officialPortalUrl: string | null;
  portalLabel: string;
  searchQuery: string;
  isPortalEntry: boolean;
}

export type AssessmentLevel = "高" | "中" | "低" | "待補件確認";

export interface KnowledgeItem {
  id: string;
  type: KnowledgeItemType;
  code: string;
  title: string;
  summary: string;
  keyPoints: string[];
  applicableDisputes: DisputeCategoryId[];
  keywords: string[];
  caution?: string;
  verificationRefs: VerificationReference[];
}

export interface CommonDisputeTopic {
  id: string;
  name: string;
  keywords: string[];
  primaryDisputes: DisputeCategoryId[];
  coreIssue: string;
  evidenceFocus: string[];
  relatedKnowledgeIds: string[];
}

export interface PiiFinding {
  category: "姓名" | "身分證字號" | "保單號碼" | "病歷號" | "電話" | "地址" | "電子郵件";
  count: number;
  placeholder: string;
}

export interface RedactionResult {
  redactedText: string;
  findings: PiiFinding[];
  totalMasked: number;
}

export interface CombinedRedactionReport {
  policyClause: RedactionResult;
  medicalDocs: RedactionResult;
  insurerNotice: RedactionResult;
  totalMasked: number;
  summaryByCategory: PiiFinding[];
  protectionNotice: string;
}

export interface ClauseAnalysisResult {
  hasClauseText: boolean;
  warningBanner?: string;
  settingRequirement: {
    label: string;
    detail: string;
    status: "inpatient_only" | "outpatient_included" | "mixed_or_conditional" | "unspecified";
  };
  surgeryStandard: {
    hasSpecificTable: boolean;
    hasNhi227: boolean;
    hasNhi226: boolean;
    hasEquivalenceClause: boolean;
    detail: string;
  };
  explicitDefinitions: {
    surgery: string;
    chemotherapy: string;
    radiotherapy: string;
    exclusions: string[];
  };
  extractedHighlights: string[];
}

export interface EvaluationDimension {
  label: string;
  level: AssessmentLevel;
  score: number;
  rationale: string;
}

export interface DisputeMatch {
  id: DisputeCategoryId;
  name: string;
  severity: "核心爭點" | "次要爭點" | "潛在風險";
  reason: string;
  matchedSignals: string[];
}

export interface DefenseStrategy {
  title: string;
  priority: "優先" | "補強" | "防禦";
  action: string;
  legalBasisCodes: string[];
}

export interface DoctorChecklistItem {
  category: string;
  question: string;
  objectivePurpose: string;
}

export interface RedLineWarning {
  id: string;
  level: "critical" | "warning" | "info";
  title: string;
  triggered: boolean;
  description: string;
  basis?: string;
}

export interface NegotiationStep {
  stepNumber: number;
  phase: string;
  goal: string;
  howToDo: string;
  tip: string;
}

export interface NegotiationScript {
  id: string;
  channel: "電話口語" | "文字留證（Email／LINE）" | "僵局升級";
  title: string;
  whenToUse: string;
  script: string;
}

export interface CounterScript {
  insurerLine: string;
  hiddenTrap: string;
  yourReply: string;
}

export interface NegotiationGuide {
  stanceSummary: string;
  steps: NegotiationStep[];
  scripts: NegotiationScript[];
  counterScripts: CounterScript[];
  dosAndDonts: {
    dos: string[];
    donts: string[];
  };
}

export interface AnalyzeRequest {
  scenario: ScenarioType;
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
}

export interface AnalyzeResponse {
  analyzedAt: string;
  scenario: ScenarioType;
  scenarioLabel: string;
  redaction: CombinedRedactionReport;
  clauseAnalysis: ClauseAnalysisResult;
  disputes: DisputeMatch[];
  matchedTopics: CommonDisputeTopic[];
  evaluation: {
    clauseAlignment: EvaluationDimension;
    medicalEvidence: EvaluationDimension;
    regulatorySupport: EvaluationDimension;
  };
  strategies: DefenseStrategy[];
  citedKnowledge: KnowledgeItem[];
  verificationRefs: VerificationReference[];
  doctorChecklist: {
    complianceNotice: string;
    items: DoctorChecklistItem[];
    plainText: string;
  };
  appealDraft: {
    subject: string;
    content: string;
  };
  negotiationGuide: NegotiationGuide;
  redLineWarnings: RedLineWarning[];
  disclaimer: string;
}

export interface BuiltInCase {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  scenario: ScenarioType;
  tags: string[];
  summary: string;
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
}
