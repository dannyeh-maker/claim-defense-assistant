import type {
  CommonDisputeTopic,
  KnowledgeItem,
  VerificationReference,
} from "@/types/claim";

const PORTAL_MOJ_LAW = "https://law.moj.gov.tw/";
const PORTAL_JUDICIAL = "https://judgment.judicial.gov.tw/";
const PORTAL_FSC_LAW = "https://law.fsc.gov.tw/";
const PORTAL_LIA_ROC = "https://www.lia-roc.org.tw/";
const PORTAL_FOI = "https://www.foi.org.tw/";
const PORTAL_NHI = "https://www.nhi.gov.tw/";

function makeRef(
  ref: Omit<VerificationReference, "isPortalEntry">
): VerificationReference {
  return {
    ...ref,
    isPortalEntry: ref.officialPortalUrl !== null,
  };
}

/**
 * 內建實務知識庫（嚴格收錄工作坊核實之法規、函釋、法院判決與評議見解脈絡）
 * 嚴禁編造未收錄之文號或判例。
 */
export const KNOWLEDGE_BASE: KnowledgeItem[] = [
  // ==================== 核心法規 ====================
  {
    id: "statute-ins-54",
    type: "statute",
    code: "《保險法》第 54 條",
    title: "強制規定與有利被保險人解釋原則",
    summary:
      "本法之強制規定，不得以契約變更之，但有利於被保險人者不在此限。保險契約之解釋，應探求契約當事人之真意，不得拘泥於所用之文字；如有疑義時，以作有利於被保險人之解釋為原則。",
    keyPoints: [
      "強制規定不得以契約作不利被保險人之變更，但有利被保險人者仍為有效。",
      "契約解釋應先依文意、再探求當事人真意（客觀合理期待與對價關係），不得僅拘泥於僵化文字。",
      "適用層次提醒：須於條款文意確有模糊、複數解釋空間或未明文定義時，始得援引「有疑義時作有利被保險人解釋」，並非無視明確約定。",
    ],
    applicableDisputes: [
      "coverage_scope",
      "surgery_vs_procedure",
      "outpatient_vs_inpatient",
      "claim_amount",
      "medical_necessity",
    ],
    keywords: [
      "解釋",
      "疑義",
      "有利被保險人",
      "當事人真意",
      "手術",
      "化學治療",
      "放射治療",
      "門診",
      "條款",
      "定義",
    ],
    caution: "實務上法院會先檢視文意與締約真意，並非所有條款爭執均可直接跳至有利解釋。",
    verificationRefs: [
      makeRef({
        id: "ref-law-ins-54",
        category: "law",
        title: "強制規定與有利被保險人解釋原則",
        citationCode: "保險法第54條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "保險法 第54條",
      }),
    ],
  },
  {
    id: "statute-ins-54-1",
    type: "statute",
    code: "《保險法》第 54-1 條",
    title: "定型化契約顯失公平條款無效",
    summary:
      "保險契約中有免除或減輕保險人依本法應負之義務、使要保人／受益人／被保險人拋棄或限制其依本法所享之權利、加重要保人或被保險人之義務，或其他於被保險人有重大不利益情事，按其情形顯失公平者，該部分之約定無效。",
    keyPoints: [
      "針對保險公司單方擬定之定型化條款或附加同意書／切結書進行實質公平性審查。",
      "若要求保戶於協議理賠時簽署「拋棄未來相同手術或治療給付請求權」之同意書，恐構成限制權利或重大不利益而顯失公平。",
      "可搭配金管保理字第 10102075411 號函釋共同主張。",
    ],
    applicableDisputes: [
      "coverage_scope",
      "claim_amount",
      "outpatient_vs_inpatient",
      "surgery_vs_procedure",
    ],
    keywords: [
      "顯失公平",
      "同意書",
      "切結書",
      "放棄",
      "拋棄",
      "融通",
      "協議",
      "定型化契約",
      "限制權利",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-ins-54-1",
        category: "law",
        title: "定型化契約顯失公平條款無效",
        citationCode: "保險法第54-1條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "保險法 第54-1條",
      }),
    ],
  },
  {
    id: "statute-ins-64",
    type: "statute",
    code: "《保險法》第 64 條",
    title: "要保人據實說明義務、解除權除斥期間與因果關係例外",
    summary:
      "訂立契約時，要保人對於保險人之書面詢問，應據實說明。要保人有為隱匿或遺漏不為說明，或為不實之說明，足以變更或減少保險人對於危險之估計者，保險人得解除契約；但危險之發生未基於其說明或未說明之事實時，不在此限。解除權自保險人知有解除之原因後，經過一個月不行使而消滅；或契約訂立後經過二年，即有可以解除之原因，亦不得解除契約。",
    keyPoints: [
      "告知義務僅限於「要保書書面詢問事項」範圍內，非書面詢問事項不生違反問題。",
      "因果關係抗辯：即使有未告知事項，若本次理賠事故與該未告知事項無因果關係，保險人不得解除契約。",
      "除斥期間：保險人知悉解除原因逾 1 個月未行使，或契約訂立已逾 2 年，解除權即告消滅。",
    ],
    applicableDisputes: ["preexisting_disclosure"],
    keywords: [
      "告知義務",
      "書面詢問",
      "解除契約",
      "帶病投保",
      "既往症",
      "隱匿",
      "不實說明",
      "二年",
      "一個月",
      "除斥期間",
      "因果關係",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-ins-64",
        category: "law",
        title: "要保人據實說明義務與除斥期間",
        citationCode: "保險法第64條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "保險法 第64條",
      }),
    ],
  },
  {
    id: "statute-ins-65",
    type: "statute",
    code: "《保險法》第 65 條（併參《民法》第 144 條）",
    title: "保險契約 2 年消滅時效、起算例外與時效抗辯觀念",
    summary:
      "由保險契約所生之權利，自得為請求之日起，經過二年不行使而消滅。若要保人或被保險人對於危險之說明有隱匿等、或危險發生後利害關係人能證明其非因疏忽而不知情者，自其知情之日起算。",
    keyPoints: [
      "原則上自「得為請求之日」起算 2 年消滅時效，逾期保險人得援引時效抗辯拒絕給付。",
      "例外起算：若利害關係人能舉證「非因疏忽而不知情」，時效自知情之日起算。",
      "時效中斷與民法第 144 條：時效完成後債權本身並未消滅，僅債務人取得拒絕給付抗辯權；若保險人未主張抗辯或已自願給付，不得以不知時效為由請求返還。若僅提出請求而未於 6 個月內起訴／申請評議，時效視為不中斷，務必留意法定中斷程序。",
    ],
    applicableDisputes: ["statute_of_limitations"],
    keywords: [
      "消滅時效",
      "時效",
      "二年",
      "2年",
      "逾期",
      "知情",
      "民法第144條",
      "時效抗辯",
      "時效中斷",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-ins-65",
        category: "law",
        title: "保險契約 2 年消滅時效與起算例外",
        citationCode: "保險法第65條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "保險法 第65條",
      }),
      makeRef({
        id: "ref-law-civil-144",
        category: "law",
        title: "消滅時效抗辯權與自願給付效力",
        citationCode: "民法第144條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "民法 第144條",
      }),
    ],
  },
  {
    id: "statute-ins-127",
    type: "statute",
    code: "《保險法》第 127 條",
    title: "訂約時已在疾病或妊娠情況中之免責事由",
    summary:
      "保險契約訂立時，被保險人已在疾病或妊娠情況中者，保險人對是項疾病或分娩，不負給付保險金額之責任。",
    keyPoints: [
      "須嚴格區分「訂約時已在疾病中（既存疾病）」與「投保後始發病、或與既有病史無關之新疾病／後續惡化」。",
      "即使已逾《保險法》第 64 條之 2 年解除契約除斥期間，若確屬訂約時已在之同一疾病，保險人仍可能主張第 127 條不負給付責任。",
      "關鍵在於調閱完整病歷、確診日期、當時是否已具客觀病徵或臨床診斷，而非僅憑投保前曾有類似症狀就診即一概認定為同一既存疾病。",
    ],
    applicableDisputes: ["preexisting_disclosure", "coverage_scope"],
    keywords: [
      "既往症",
      "已在疾病",
      "妊娠",
      "帶病投保",
      "投保前",
      "訂約時",
      "既有疾病",
      "免責",
      "剖腹產",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-ins-127",
        category: "law",
        title: "訂約時已在疾病或妊娠情況之免責",
        citationCode: "保險法第127條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "保險法 第127條",
      }),
    ],
  },
  {
    id: "statute-cpa-11-12-22",
    type: "statute",
    code: "《消費者保護法》第 11、12、22 條及施行細則第 14 條",
    title: "定型化契約平等互惠、顯失公平無效與廣告真實履行義務",
    summary:
      "定型化契約條款應本平等互惠原則，有疑義時應為有利於消費者之解釋（第 11 條）；違反誠信原則對消費者顯失公平者無效（第 12 條，併參施行細則第 14 條判斷基準）；企業經營者應確保廣告內容之真實，其對消費者所負之義務不得低於廣告之內容（第 22 條）。",
    keyPoints: [
      "定型化契約疑義應作有利消費者解釋，與《保險法》第 54 條相互呼應。",
      "施行細則第 14 條明定判斷顯失公平之考量因素：雙方權利義務是否明顯不相當、是否剝奪或限制消費者行使權利等。",
      "若投保時 DM、商品簡介或銷售文宣強調「門診手術／癌症全方位照護」等內容，可檢視是否涉及第 22 條廣告內容不得低於契約義務之爭點。",
    ],
    applicableDisputes: [
      "coverage_scope",
      "claim_amount",
      "outpatient_vs_inpatient",
      "surgery_vs_procedure",
    ],
    keywords: [
      "消保法",
      "定型化契約",
      "平等互惠",
      "顯失公平",
      "廣告",
      "DM",
      "文宣",
      "有利消費者",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-cpa-11-12-22",
        category: "law",
        title: "定型化契約平等互惠、顯失公平與廣告真實",
        citationCode: "消費者保護法第11、12、22條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "消費者保護法 第11條 第12條 第22條",
      }),
      makeRef({
        id: "ref-law-cpa-rule-14",
        category: "law",
        title: "定型化契約顯失公平判斷基準",
        citationCode: "消費者保護法施行細則第14條",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "消費者保護法施行細則 第14條",
      }),
    ],
  },
  {
    id: "statute-fcpa",
    type: "statute",
    code: "《金融消費者保護法》",
    title: "公平待客原則、金融消費評議程序與一定額度規範",
    summary:
      "規範金融服務業應本於公平合理、平等互惠及誠信原則對待金融消費者（公平待客原則），並建立金融消費評議中心之申訴與評議救濟機制，於一定額度內評議決定對金融服務業具拘束力。",
    keyPoints: [
      "保戶對理賠核定不服時，應先向保險公司提出書面申訴（申覆／再議），保險公司應於 30 日內處理回覆。",
      "若逾期未回覆或不服處理結果，得於規定期限內向財團法人金融消費評議中心申請評議。",
      "評議決定於法定「一定額度」內，保險公司原則上須接受拘束，為訴訟外低成本且具實效之救濟管道。",
    ],
    applicableDisputes: [
      "medical_necessity",
      "claim_amount",
      "coverage_scope",
      "surgery_vs_procedure",
      "outpatient_vs_inpatient",
      "preexisting_disclosure",
      "statute_of_limitations",
    ],
    keywords: [
      "金保法",
      "公平待客",
      "評議",
      "金融消費評議中心",
      "申訴",
      "一定額度",
      "再議",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-law-fcpa",
        category: "law",
        title: "公平待客原則、評議程序與一定額度規範",
        citationCode: "金融消費者保護法",
        officialPortalUrl: PORTAL_MOJ_LAW,
        portalLabel: "全國法規資料庫（開啟官方檢索入口）",
        searchQuery: "金融消費者保護法",
      }),
    ],
  },

  // ==================== 主管機關與公會函釋 ====================
  {
    id: "letter-outpatient-alt",
    type: "letter",
    code: "壽會博字第 99090250 號 / 金管保理字第 09902658711 號 / 金管保壽字第 10602542670 號",
    title: "醫療技術進步具高度替代性（門診手術／白內障等）之協議與從寬認定原則",
    summary:
      "針對醫療技術演進使原須住院之治療改於門診施行者，若該醫療行為具高度替代性、屬原保障給付範圍，且保險人已收取保費並承擔危險對價關係（例如門診白內障手術等），不宜逕以「非住院」或不符舊制條款限縮而拒賠，宜視個案事實與保戶採協議或從寬認定。",
    keyPoints: [
      "核心精神：醫療科技進步讓原本需住院的手術轉為門診進行，實際上降低了住院天數與總醫療成本，不應反而懲罰保戶。",
      "保險人既已收取對應危險之保費，應衡酌對價平衡與醫療替代性，視個案事實協議或從寬給付。",
      "特別適用於早年未明列門診手術之住院醫療險，遇白內障門診手術、門診微創處置等爭議。",
    ],
    applicableDisputes: ["outpatient_vs_inpatient", "coverage_scope", "claim_amount"],
    keywords: [
      "門診手術",
      "白內障",
      "水晶體",
      "非住院",
      "替代性",
      "對價",
      "從寬",
      "協議",
      "99090250",
      "09902658711",
      "10602542670",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-ruling-99090250",
        category: "ruling",
        title: "門診手術高度替代性與協議從寬處理脈絡",
        citationCode: "壽會博字第99090250號",
        officialPortalUrl: PORTAL_LIA_ROC,
        portalLabel: "人壽保險公會（開啟官方檢索入口）",
        searchQuery: "壽會博字第99090250號",
      }),
      makeRef({
        id: "ref-ruling-09902658711",
        category: "ruling",
        title: "醫療技術進步具替代性之從寬認定函釋",
        citationCode: "金管保理字第09902658711號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保理字第09902658711號",
      }),
      makeRef({
        id: "ref-ruling-10602542670",
        category: "ruling",
        title: "有收取保費承擔危險對價之協議給付原則",
        citationCode: "金管保壽字第10602542670號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保壽字第10602542670號",
      }),
    ],
  },
  {
    id: "letter-10302026480",
    type: "letter",
    code: "金管保壽字第 10302026480 號",
    title: "實支實付住院醫療險示範條款第 7 條手術費用「程度相當」協議認定原則",
    summary:
      "闡釋住院醫療費用保險單示範條款（實支實付型）第 7 條手術費用保險金之協議機制：若被保險人所接受之手術未載明於手術表或健保支付標準相關項目時，保險公司應與被保險人協議，比照表內「程度相當」之手術項目核算給付比率。",
    keyPoints: [
      "當新式手術、微創手術或特定處置未明列於條款附表時，保險公司不得逕以「表內無此項目」為由全面拒賠。",
      "應回歸醫療實質、侵入程度、麻醉方式、手術複雜度與風險，與保戶協議比照「程度相當」之手術項目計算。",
      "建議請主治醫師客觀記載手術方式、使用器械與相當之臨床複雜度，作為協議依據。",
    ],
    applicableDisputes: ["surgery_vs_procedure", "claim_amount", "coverage_scope"],
    keywords: [
      "程度相當",
      "協議",
      "示範條款",
      "第7條",
      "手術費用",
      "手術表",
      "未列載",
      "10302026480",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-ruling-10302026480",
        category: "ruling",
        title: "實支實付示範條款第7條手術「程度相當」協議原則",
        citationCode: "金管保壽字第10302026480號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保壽字第10302026480號",
      }),
    ],
  },
  {
    id: "letter-10102075411",
    type: "letter",
    code: "金管保理字第 10102075411 號",
    title: "協議給付不得要求保戶簽署「放棄未來相同手術給付」同意書",
    summary:
      "保險公司辦理手術協議給付（或融通給付）時，不得違反公平原則，要求保戶簽立「同意未來施行相同手術或同類治療不再給付」之同意書或切結書，否則恐涉《保險法》第 54-1 條顯失公平而無效。",
    keyPoints: [
      "實務常見陷阱：白內障先開左眼（或單側治療），保險公司寄發協議同意書並夾帶「日後右眼或同類手術不得再請求給付」條款。",
      "此類要求違反主管機關函釋意旨及《保險法》第 54-1 條，保戶有權拒絕簽署該不當放棄條款，並要求僅就本次理賠金額協議。",
      "收到同意書或切結書時，務必逐字檢視是否含「拋棄未來請求權」「僅此一次不為前例」等文字。",
    ],
    applicableDisputes: ["claim_amount", "outpatient_vs_inpatient", "coverage_scope"],
    keywords: [
      "同意書",
      "切結書",
      "融通",
      "協議",
      "未來",
      "放棄",
      "拋棄",
      "不再給付",
      "另一眼",
      "白內障",
      "10102075411",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-ruling-10102075411",
        category: "ruling",
        title: "協議給付不得要求簽立放棄未來相同手術同意書",
        citationCode: "金管保理字第10102075411號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保理字第10102075411號",
      }),
    ],
  },
  {
    id: "letter-09502525050-09802521502",
    type: "letter",
    code: "金管保二字第 09502525050 號 / 金管保二字第 09802521502 號",
    title: "實支實付限額與日額給付從優認定脈絡",
    summary:
      "闡明實支實付型住院醫療保險（含可轉換日額之條款架構）於核算限額、收據費用歸類及日額／實支選擇時，應本於保障保戶權益與從優認定之處理脈絡，避免不當壓縮各項限額。",
    keyPoints: [
      "核對收據中「病房費」、「手術費」、「醫療雜費（自費醫材／特殊材料費）」之分類是否清楚，避免因醫院將自費醫材併入手術費而吃掉限額或遭誤判。",
      "檢視條款對住院醫療費用（雜費）與手術費用限額之歸屬與從優換算機制。",
      "遇收據明細籠統時，優先向醫院申請費用明細表（分項收據），釐清醫材與手術費歸屬。",
    ],
    applicableDisputes: ["claim_amount", "coverage_scope"],
    keywords: [
      "實支實付",
      "雜費",
      "限額",
      "日額",
      "從優",
      "收據",
      "自費",
      "水晶體",
      "醫材",
      "09502525050",
      "09802521502",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-ruling-09502525050",
        category: "ruling",
        title: "實支實付限額與日額從優認定函釋",
        citationCode: "金管保二字第09502525050號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保二字第09502525050號",
      }),
      makeRef({
        id: "ref-ruling-09802521502",
        category: "ruling",
        title: "實支實付與日額轉換保障從優處理脈絡",
        citationCode: "金管保二字第09802521502號",
        officialPortalUrl: PORTAL_FSC_LAW,
        portalLabel: "金管會主管法規查詢系統（開啟官方檢索入口）",
        searchQuery: "金管保二字第09802521502號",
      }),
    ],
  },

  // ==================== 法院判決與評議見解 ====================
  {
    id: "ruling-sc-86-2113-76-180",
    type: "ruling",
    code: "最高法院 86 年台上字第 2113 號 / 76 年台上字第 180 號判例要旨",
    title: "保險法第 64 條與民法詐欺撤銷、解除契約對象之實務關係",
    summary:
      "探討《保險法》第 64 條據實說明義務解除權與《民法》詐欺撤銷規定之競合與適用界線，以及解除契約意思表示之對象與除斥期間限制。",
    keyPoints: [
      "《保險法》第 64 條為針對要保人告知義務之特別規定，設有嚴格之 1 個月／2 年除斥期間與因果關係要件。",
      "實務上應檢視保險人是否合法對「要保人」為解除契約之意思表示，以及是否逾越法定除斥期間。",
      "遇保險公司主張帶病投保或違反告知義務解除契約時，應同時核對《保險法》第 64 條除斥期間與第 127 條之適用差異。",
    ],
    applicableDisputes: ["preexisting_disclosure"],
    keywords: [
      "最高法院",
      "86年台上字第2113號",
      "76年台上字第180號",
      "詐欺",
      "解除契約",
      "告知義務",
      "64條",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-court-86-2113",
        category: "court",
        title: "保險法第64條與民法詐欺解除契約競合要旨",
        citationCode: "最高法院86年台上字第2113號",
        officialPortalUrl: PORTAL_JUDICIAL,
        portalLabel: "司法院裁判書系統（開啟官方檢索入口）",
        searchQuery: "最高法院 86年台上字第2113號",
      }),
      makeRef({
        id: "ref-court-76-180",
        category: "court",
        title: "保險契約解除權行使對象與除斥期間要旨",
        citationCode: "最高法院76年台上字第180號",
        officialPortalUrl: PORTAL_JUDICIAL,
        portalLabel: "司法院裁判書系統（開啟官方檢索入口）",
        searchQuery: "最高法院 76年台上字第180號",
      }),
    ],
  },
  {
    id: "ruling-taichung-tamoxifen",
    type: "ruling",
    code: "臺灣臺中地方法院 105 年度保險字第 35 號 / 臺灣高等法院臺中分院 106 年度保險上易字第 7 號 / 107 年度再易字第 15 號民事判決",
    title: "乳癌口服荷爾蒙藥物（如 Tamoxifen）於癌症保單「化學治療」之認定脈絡",
    summary:
      "一系列判決深入探討乳癌術後門診領取口服荷爾蒙藥物（如 Tamoxifen），在不同年代癌症險保單條款下是否屬於「化學治療」給付範圍之解釋脈絡，強調應檢視條款有無明文定義、醫學文獻對廣義／狹義化療之界定及不同時期商品條款用語差異。",
    keyPoints: [
      "早期防癌險若未對「化學治療」作明文限定（未限靜脈注射、未明文排除荷爾蒙治療），法院與實務將檢視契約條款文意、締約年代背景及醫學分類。",
      "需特別留意各版保單條款差異：部分較新條款已明確區分「化學治療」與「荷爾蒙治療／標靶治療」，或明定給付次數／方式；故「條款優先比對」至關重要。",
      "攻防重點：確認診斷書與藥袋是否明確載明為「乳癌（惡性腫瘤）之術後輔助性抗癌藥物治療」、用藥名稱（如 Tamoxifen）及門診實際診療經過，而非僅領取一般慢性病處方。",
    ],
    applicableDisputes: ["coverage_scope", "outpatient_vs_inpatient", "claim_amount"],
    keywords: [
      "乳癌",
      "Tamoxifen",
      "泰莫西芬",
      "荷爾蒙",
      "口服",
      "化學治療",
      "化療",
      "門診化療",
      "標靶",
      "105年度保險字第35號",
      "106年度保險上易字第7號",
      "107年度再易字第15號",
    ],
    caution: "不同年代保單條款對「化學治療」定義差異極大，引用本組判決脈絡時必須先比對實際保單條款。",
    verificationRefs: [
      makeRef({
        id: "ref-court-tc-105-35",
        category: "court",
        title: "乳癌口服荷爾蒙藥物與癌症保單化療解釋",
        citationCode: "臺灣臺中地方法院105年度保險字第35號",
        officialPortalUrl: PORTAL_JUDICIAL,
        portalLabel: "司法院裁判書系統（開啟官方檢索入口）",
        searchQuery: "臺灣臺中地方法院 105年度保險字第35號",
      }),
      makeRef({
        id: "ref-court-tch-106-7",
        category: "court",
        title: "乳癌口服荷爾蒙藥物（Tamoxifen）化療認定上訴審",
        citationCode: "臺灣高等法院臺中分院106年度保險上易字第7號",
        officialPortalUrl: PORTAL_JUDICIAL,
        portalLabel: "司法院裁判書系統（開啟官方檢索入口）",
        searchQuery: "臺灣高等法院臺中分院 106年度保險上易字第7號",
      }),
      makeRef({
        id: "ref-court-tch-107-15",
        category: "court",
        title: "乳癌口服抗癌藥物條款解釋再審判決",
        citationCode: "臺灣高等法院臺中分院107年度再易字第15號",
        officialPortalUrl: PORTAL_JUDICIAL,
        portalLabel: "司法院裁判書系統（開啟官方檢索入口）",
        searchQuery: "臺灣高等法院臺中分院 107年度再易字第15號",
      }),
    ],
  },
  {
    id: "ombudsman-surgery-acs-ama",
    type: "ombudsman",
    code: "金融消費評議中心見解脈絡（手術定義與結構性改變）",
    title: "ACS / AMA 外科手術定義、健保 2-2-7 vs. 2-2-6 與「刀」名放射設備認定",
    summary:
      "評議實務在條款未明文定義「手術」時，常參考美國外科醫學會（ACS）與美國內科醫學會（AMA）之外科手術定義（藉器械／儀器以侵入性方式造成人體組織結構改變或移動，非單純護理注射或一般檢查）；同時須精準區分健保支付標準 2-2-7（手術篇）與 2-2-6（處置篇），並就電腦刀、光子刀、伽瑪刀、VMAT 弧形調控放射治療等設備，回歸條款定義與醫療實質判斷屬放射治療或特定處置。",
    keyPoints: [
      "ACS / AMA 外科手術核心要件：透過器械／儀器進行具侵入性之醫療行為，造成組織切開、切除、縫合或結構改變／移動，藉以區分單純注射、光熱刺激或門診處置。",
      "健保代碼檢核：若條款明確限縮「全民健康保險醫療服務給付項目及支付標準第二部第二章第七節（2-2-7）」，而實際申報屬第六節（2-2-6 處置篇），須先檢視條款有無「程度相當」協議條款或特定處置表。",
      "「刀」名設備與精準放療（電腦刀、光子刀、伽瑪刀、VMAT 弧形調控放射治療）：名稱雖含「刀」或採精準照射，醫療本質多屬高精準度放射線治療，是否符合「手術」或「癌症放射治療／特定處置」給付，須嚴格回歸條款文意、給付表項目及治療計畫書。",
      "門診雷射治療（如尿失禁陰道雷射）：若僅屬非侵入性光熱刺激膠原蛋白增生、未造成組織切開或結構性修補，於嚴格手術定義下常生爭執，需優先檢視條款是否涵蓋門診處置或協議條款。",
    ],
    applicableDisputes: ["surgery_vs_procedure", "coverage_scope", "medical_necessity"],
    keywords: [
      "手術",
      "處置",
      "2-2-7",
      "2-2-6",
      "ACS",
      "AMA",
      "侵入性",
      "結構改變",
      "雷射",
      "尿失禁",
      "電腦刀",
      "光子刀",
      "伽瑪刀",
      "VMAT",
      "弧形調控",
      "放射治療",
      "特定處置",
      "息肉",
      "牙周翻瓣",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-omb-surgery-def",
        category: "ombudsman",
        title: "評議中心：手術定義、刀名放療與處置認定見解脈絡",
        citationCode: "金融消費評議中心（手術與特定處置認定）",
        officialPortalUrl: PORTAL_FOI,
        portalLabel: "金融消費評議中心（開啟官方檢索入口）",
        searchQuery: "手術 2-2-7 處置 放射治療",
      }),
      makeRef({
        id: "ref-med-nhi-227-226",
        category: "medical",
        title: "健保醫療服務給付項目及支付標準（2-2-7 手術篇 / 2-2-6 處置篇）",
        citationCode: "全民健康保險支付標準 第二部第二章第6、7節",
        officialPortalUrl: PORTAL_NHI,
        portalLabel: "衛福部健保署（開啟官方檢索入口）",
        searchQuery: "全民健康保險醫療服務給付項目及支付標準 第二部第二章第七節",
      }),
      makeRef({
        id: "ref-med-acs-ama",
        category: "medical",
        title: "外科手術結構性改變定義參考（僅提供字號／關鍵字核對）",
        citationCode: "ACS / AMA 外科手術定義（侵入性組織結構改變）",
        officialPortalUrl: null,
        portalLabel: "無單一台灣官方入口（建議以關鍵字查詢核對）",
        searchQuery: "ACS AMA 外科手術定義 組織結構改變",
      }),
    ],
  },
  {
    id: "ombudsman-outpatient-cancer-limitation",
    type: "ombudsman",
    code: "金融消費評議中心見解脈絡（門診治療與消滅時效起算）",
    title: "門診手術／門診化療／口服標靶與消滅時效起算爭議",
    summary:
      "彙整評議中心就門診手術替代住院、癌症門診化療與口服標靶／荷爾蒙治療給付次數認定，以及保戶因非可歸責事由不知保險事故或請求權起算點之消滅時效爭議見解。",
    keyPoints: [
      "癌症門診化療／放療：須確認條款係按「次／日」給付或按「療程」給付，以及是否以「實際接受治療之門診日」為核算基礎。",
      "門診手術與門診處置：若條款已明文約定門診手術給付，不得任意增設條款所無之住院要件；若條款未明列，則須結合醫療替代性函釋與協議條款爭取。",
      "消滅時效起算：應留存每次醫療單據、申請送件紀錄與保險公司回覆函文，確認 2 年期間起算與中斷節點。",
    ],
    applicableDisputes: [
      "outpatient_vs_inpatient",
      "coverage_scope",
      "statute_of_limitations",
      "claim_amount",
    ],
    keywords: [
      "門診化療",
      "門診放療",
      "口服標靶",
      "荷爾蒙",
      "療程",
      "消滅時效",
      "起算",
      "門診手術",
    ],
    verificationRefs: [
      makeRef({
        id: "ref-omb-outpatient-limitation",
        category: "ombudsman",
        title: "評議中心：門診手術／癌症門診治療與消滅時效起算爭議",
        citationCode: "金融消費評議中心（門診治療與時效爭議）",
        officialPortalUrl: PORTAL_FOI,
        portalLabel: "金融消費評議中心（開啟官方檢索入口）",
        searchQuery: "門診手術 門診化療 消滅時效",
      }),
    ],
  },
];

/**
 * 常見理賠爭點清單（工作坊實務高頻爭議）
 */
export const COMMON_DISPUTE_TOPICS: CommonDisputeTopic[] = [
  {
    id: "topic-cataract",
    name: "白內障門診手術與自費人工水晶體",
    keywords: ["白內障", "水晶體", "人工水晶體", "飛秒雷射", "超音波晶體乳化"],
    primaryDisputes: ["outpatient_vs_inpatient", "claim_amount"],
    coreIssue:
      "早年保單多僅約定「住院手術」，現今白內障多於門診施行；另常見收據未分列手術費與自費人工水晶體醫材費，或保險公司要求簽署「未來另一眼不再給付」同意書。",
    evidenceFocus: [
      "確認收據與明細表是否清楚區分「手術費」與「自費特殊醫材費（人工水晶體）」",
      "確認診斷書是否載明左／右眼別、白內障診斷及施行之水晶體乳化暨植入術式名稱",
      "拒絕簽署含「放棄未來同類手術給付」字眼之同意書",
    ],
    relatedKnowledgeIds: [
      "letter-outpatient-alt",
      "letter-10102075411",
      "letter-09502525050-09802521502",
      "statute-ins-54-1",
    ],
  },
  {
    id: "topic-cancer-oral-chemo",
    name: "癌症門診藥物（口服荷爾蒙／標靶）與門診化療認定",
    keywords: ["乳癌", "Tamoxifen", "泰莫西芬", "口服荷爾蒙", "荷爾蒙治療", "口服標靶", "門診化療", "化學治療", "癌症門診藥物"],
    primaryDisputes: ["coverage_scope", "outpatient_vs_inpatient", "claim_amount"],
    coreIssue:
      "保險公司常以「口服荷爾蒙／標靶藥物非傳統靜脈注射化學治療」或「僅門診領藥未住院」為由拒賠或限縮給付次數。",
    evidenceFocus: [
      "逐字比對保單條款對「化學治療」是否設有明文定義或除外約定（不同年代條款差異大）",
      "確認診斷書與門診病歷載明癌症診斷、藥品學名／商品名（如 Tamoxifen）、適應症為惡性腫瘤輔助治療及實際門診治療次數",
      "整理每次門診診療紀錄與藥費收據，區分單純領藥與醫師門診評估追蹤",
    ],
    relatedKnowledgeIds: [
      "ruling-taichung-tamoxifen",
      "statute-ins-54",
      "ombudsman-outpatient-cancer-limitation",
    ],
  },
  {
    id: "topic-cancer-radiotherapy",
    name: "癌症門診放射治療／VMAT／電腦刀／光子刀／伽瑪刀認定",
    keywords: ["VMAT", "弧形調控", "放射治療", "放療", "電腦刀", "光子刀", "伽瑪刀", "螺旋刀", "質子治療", "癌症門診放療"],
    primaryDisputes: ["coverage_scope", "surgery_vs_procedure", "claim_amount"],
    coreIssue:
      "精準放射治療（如 VMAT、電腦刀、光子刀、伽瑪刀）究屬「癌症放射治療」、「特定處置」或「手術」，以及按次給付與按療程給付之認定差異。",
    evidenceFocus: [
      "比對保單「癌症放射治療保險金」、「特定處置表」及「手術表」之條款文字",
      "請醫院提供放射治療摘要、實際照射次數（如 25 次）、治療起迄日期與使用技術名稱（如 VMAT）",
      "確認是否另有自費定位模具、影像導引（IGRT）等項目可對應實支實付雜費或特定給付",
    ],
    relatedKnowledgeIds: [
      "ombudsman-surgery-acs-ama",
      "ombudsman-outpatient-cancer-limitation",
      "statute-ins-54",
      "letter-10302026480",
    ],
  },
  {
    id: "topic-incontinence-laser",
    name: "尿失禁手術 vs. 門診漏尿雷射",
    keywords: ["尿失禁", "漏尿", "陰道雷射", "應力性尿失禁", "漏尿雷射", "吊帶手術"],
    primaryDisputes: ["surgery_vs_procedure", "medical_necessity", "coverage_scope"],
    coreIssue:
      "保單條款常列有「尿失禁手術」，但門診陰道雷射多屬非侵入性光熱治療，易遭保險公司以不符手術定義（無切開／縫合／組織結構改變）或屬美容／保養性質拒賠。",
    evidenceFocus: [
      "檢視條款是否限縮健保 2-2-7 手術篇，或對「手術」有無明文定義",
      "確認客觀診斷依據（如尿動力學檢查、應力性尿失禁分級）證明醫療必要性而非美容",
      "確認該療程之實際操作方式、是否屬侵入性或特定處置，誠實評估條款契合度與協議空間",
    ],
    relatedKnowledgeIds: [
      "ombudsman-surgery-acs-ama",
      "letter-10302026480",
      "statute-ins-54",
    ],
  },
  {
    id: "topic-csection",
    name: "剖腹產（必要性醫療與除外責任）",
    keywords: ["剖腹產", "胎位不正", "產程遲滯", "前置胎盤", "胎兒窘迫", "前胎剖腹"],
    primaryDisputes: ["medical_necessity", "coverage_scope", "preexisting_disclosure"],
    coreIssue:
      "分娩原則上列為除外責任，僅符合條款列舉之「必要性剖腹產」適應症（如產程遲滯、胎兒窘迫、胎位不正等）始得給付；另須留意是否投保時已在妊娠中（保險法第 127 條）。",
    evidenceFocus: [
      "核對診斷書與產程紀錄所載適應症是否對應條款列舉之必要性剖腹產事由",
      "確認受孕日期與保單生效日之先後關係（排除保險法第 127 條爭議）",
    ],
    relatedKnowledgeIds: ["statute-ins-127", "statute-ins-54"],
  },
  {
    id: "topic-nasal-septum",
    name: "鼻中隔彎曲（必要性醫療與自費醫材）",
    keywords: ["鼻中隔彎曲", "鼻甲肥大", "鼻塞", "無線射頻", "微創螺旋刀"],
    primaryDisputes: ["medical_necessity", "claim_amount", "preexisting_disclosure"],
    coreIssue:
      "常面臨「是否達住院／手術必要」、「投保前既往症」及「自費止血棉／止血凝膠／微創刀頭費用合理性」審查。",
    evidenceFocus: [
      "檢附內視鏡檢查報告、長期藥物治療無效紀錄及客觀阻塞程度評估",
      "請收據明細分列自費醫材品項與用途",
    ],
    relatedKnowledgeIds: ["statute-ins-127", "letter-09502525050-09802521502", "statute-ins-54"],
  },
  {
    id: "topic-varicose-veins",
    name: "靜脈曲張（醫療必要 vs. 美容除外／微創處置）",
    keywords: ["靜脈曲張", "靜脈膠", "雷射靜脈閉合", "硬化劑"],
    primaryDisputes: ["medical_necessity", "surgery_vs_procedure", "claim_amount"],
    coreIssue:
      "易遭質疑屬外觀美容而非必要醫療，或新式微創靜脈膠／雷射閉合術未列於舊式手術表。",
    evidenceFocus: [
      "檢附下肢靜脈超音波報告（逆流時間與瓣膜閉鎖不全客觀數據）證明醫療必要性",
      "比對條款手術表與「程度相當」協議條款",
    ],
    relatedKnowledgeIds: ["letter-10302026480", "ombudsman-surgery-acs-ama", "statute-ins-54"],
  },
  {
    id: "topic-hemorrhoids",
    name: "痔瘡（住院必要性與微創／自費醫材）",
    keywords: ["痔瘡", "組織凝集儀", "環狀切除", "橡皮筋結紮", "內痔", "外痔"],
    primaryDisputes: ["medical_necessity", "surgery_vs_procedure", "claim_amount"],
    coreIssue:
      "常爭執痔瘡分級是否達住院手術必要，或橡皮筋結紮屬處置（2-2-6）而非手術（2-2-7），以及自費組織凝集儀費用核減。",
    evidenceFocus: [
      "確認診斷書載明痔瘡分級（如第三／四級脫垂或反覆出血）及施行之確切術式",
      "留存費用明細表以釐清自費醫材歸屬",
    ],
    relatedKnowledgeIds: ["ombudsman-surgery-acs-ama", "letter-09502525050-09802521502"],
  },
  {
    id: "topic-hyperhidrosis",
    name: "腋下多汗症／狐臭（美容除外 vs. 必要治療）",
    keywords: ["腋下多汗症", "多汗症", "狐臭", "頂漿腺", "旋轉刀", "微波熱能"],
    primaryDisputes: ["medical_necessity", "surgery_vs_procedure", "coverage_scope"],
    coreIssue:
      "常因條款「美容手術／外觀改善除外」或非侵入性微波熱能不符手術定義而遭拒賠。",
    evidenceFocus: [
      "確認是否有客觀皮膚科／外科醫療診斷與保守治療無效紀錄",
      "比對施作方式是否屬侵入性手術（如頂漿腺刮除術）或非侵入性處置",
    ],
    relatedKnowledgeIds: ["ombudsman-surgery-acs-ama", "statute-ins-54"],
  },
  {
    id: "topic-dental",
    name: "牙科手術（牙周翻瓣術／齒槽骨重建／根尖囊腫／牙周息肉切除）",
    keywords: [
      "牙周翻瓣",
      "齒槽骨重建",
      "根尖囊腫",
      "牙周息肉",
      "牙科手術",
      "再生膜",
      "骨粉",
    ],
    primaryDisputes: ["coverage_scope", "surgery_vs_procedure", "claim_amount"],
    coreIssue:
      "多數醫療險設有「非因意外所致之牙科手術除外」或限縮健保 2-2-7 手術篇（牙科申報常位於健保第三部第三章而非第二部第二章第七節），且骨粉／再生膜等醫材常生核減爭議。",
    evidenceFocus: [
      "優先檢視保單條款是否有「牙科除外」或明確限定「健保第二部第二章第七節（2-2-7）」",
      "確認健保申報代碼與實際術式（切開、翻瓣、囊腫摘除、縫合）及自費醫材明細",
    ],
    relatedKnowledgeIds: ["ombudsman-surgery-acs-ama", "letter-10302026480", "statute-ins-54"],
  },
  {
    id: "topic-polyp",
    name: "門診（健檢）息肉切除（2-2-6 處置 vs. 2-2-7 手術）",
    keywords: ["息肉切除", "大腸息肉", "胃息肉", "大腸鏡", "健檢", "內視鏡息肉"],
    primaryDisputes: ["surgery_vs_procedure", "medical_necessity", "outpatient_vs_inpatient"],
    coreIssue:
      "大腸鏡／胃鏡息肉切除於健保多歸類於 2-2-6 處置篇而非 2-2-7 手術篇；若係健康檢查順便切除，部分條款亦會以「健康檢查除外」抗辯。",
    evidenceFocus: [
      "檢視條款是否明確限定健保 2-2-7，以及是否設有「特定處置表」或「非屬健康檢查之治療性切除」約定",
      "檢附病理切片報告與內視鏡報告，證明切除具治療與預防惡化之客觀醫療必要",
    ],
    relatedKnowledgeIds: [
      "ombudsman-surgery-acs-ama",
      "letter-10302026480",
      "statute-ins-54",
    ],
  },
  {
    id: "topic-amniotic-prp",
    name: "羊膜基質（生長因子）／PRP（高濃度自體血小板血漿）",
    keywords: ["羊膜基質", "羊膜", "生長因子", "PRP", "高濃度自體血小板", "血小板血漿"],
    primaryDisputes: ["medical_necessity", "claim_amount", "coverage_scope"],
    coreIssue:
      "高價自費再生注射（羊膜基質、PRP）常遭保險公司以「非屬必要醫療」、「實驗性／再生醫學不在承保範圍」或「未搭配必要住院／手術」為由核減或拒賠。",
    evidenceFocus: [
      "確認是否於住院或門診手術過程中併用，抑或單純門診注射治療",
      "請主治醫師客觀說明適應症、既有保守治療經過及使用該醫材／療程之臨床依據",
      "比對條款對「住院醫療費用（雜費）」及「非必要醫療／試驗性治療」之文字約定",
    ],
    relatedKnowledgeIds: [
      "letter-09502525050-09802521502",
      "statute-ins-54",
      "statute-cpa-11-12-22",
    ],
  },
];

export const SYSTEM_DISCLAIMER =
  "本系統僅供理賠爭點分析、溝通整理與申覆草稿參考，不構成正式法律意見或醫療診斷。實際理賠認定仍須以個別保單條款、完整病歷資料、主管機關最新函釋及法院／評議中心個案見解為準。";
