import type { CombinedRedactionReport, PiiFinding, RedactionResult } from "@/types/claim";

interface RedactionRule {
  category: PiiFinding["category"];
  placeholder: string;
  apply: (input: string) => { output: string; count: number };
}

function replaceWithCount(
  text: string,
  regex: RegExp,
  replacer: string | ((...args: string[]) => string)
): { output: string; count: number } {
  let count = 0;
  const output = text.replace(regex, (...args) => {
    count += 1;
    if (typeof replacer === "function") {
      return replacer(...(args as string[]));
    }
    return replacer;
  });
  return { output, count };
}

const REDACTION_RULES: RedactionRule[] = [
  // 1. 身分證字號 / 居留證統一證號 (e.g., A123456789, F223456789)
  {
    category: "身分證字號",
    placeholder: "[已遮罩-身分證字號]",
    apply: (input) =>
      replaceWithCount(
        input,
        /\b[A-Za-z][1289A-Da-d]\d{8}\b/g,
        "[已遮罩-身分證字號]"
      ),
  },
  // 2. 電子郵件
  {
    category: "電子郵件",
    placeholder: "[已遮罩-Email]",
    apply: (input) =>
      replaceWithCount(
        input,
        /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
        "[已遮罩-Email]"
      ),
  },
  // 3. 保單號碼 (帶標籤或特定格式)
  {
    category: "保單號碼",
    placeholder: "[已遮罩-保單號碼]",
    apply: (input) => {
      let total = 0;
      let out = input;

      const r1 = replaceWithCount(
        out,
        /(保單(?:號碼|編號|號)|契約編號|保險單號)([\s：:]*)[A-Za-z0-9-]{5,24}/g,
        (_m, label, sep) => `${label}${sep}[已遮罩-保單號碼]`
      );
      out = r1.output;
      total += r1.count;

      const r2 = replaceWithCount(
        out,
        /\b(?:POL|PL|INS|NO)[-_]?[A-Z0-9]{4,18}\b/gi,
        "[已遮罩-保單號碼]"
      );
      out = r2.output;
      total += r2.count;

      return { output: out, count: total };
    },
  },
  // 4. 病歷號
  {
    category: "病歷號",
    placeholder: "[已遮罩-病歷號]",
    apply: (input) => {
      let total = 0;
      let out = input;

      const r1 = replaceWithCount(
        out,
        /(病歷(?:號碼|編號|號)|病例號|掛號編號|就醫序號)([\s：:]*)[A-Za-z0-9-]{4,20}/g,
        (_m, label, sep) => `${label}${sep}[已遮罩-病歷號]`
      );
      out = r1.output;
      total += r1.count;

      const r2 = replaceWithCount(
        out,
        /\b(?:MRN|CHART)[-_]?[A-Z0-9]{4,14}\b/gi,
        "[已遮罩-病歷號]"
      );
      out = r2.output;
      total += r2.count;

      return { output: out, count: total };
    },
  },
  // 5. 電話／手機號碼 (台灣手機 09xx-xxx-xxx 與市話 02-xxxx-xxxx)
  {
    category: "電話",
    placeholder: "[已遮罩-電話]",
    apply: (input) => {
      let total = 0;
      let out = input;

      const r1 = replaceWithCount(
        out,
        /(?<!\d)09\d{2}[-\s]?\d{3}[-\s]?\d{3}(?!\d)/g,
        "[已遮罩-電話]"
      );
      out = r1.output;
      total += r1.count;

      const r2 = replaceWithCount(
        out,
        /(?<!\d)(?:\(0\d{1,2}\)|0\d{1,2})[-\s]\d{3,4}[-\s]?\d{4}(?!\d)/g,
        "[已遮罩-電話]"
      );
      out = r2.output;
      total += r2.count;

      const r3 = replaceWithCount(
        out,
        /(聯絡電話|行動電話|手機|電話|TEL|Tel)([\s：:]*)\d{7,12}/g,
        (_m, label, sep) => `${label}${sep}[已遮罩-電話]`
      );
      out = r3.output;
      total += r3.count;

      return { output: out, count: total };
    },
  },
  // 6. 地址 (台灣縣市地址)
  {
    category: "地址",
    placeholder: "[已遮罩-地址]",
    apply: (input) => {
      let total = 0;
      let out = input;

      const r1 = replaceWithCount(
        out,
        /(聯絡地址|通訊地址|戶籍地址|住址|地址)([\s：:]*)([^\n\r，。；;]{5,60})/g,
        (_m, label, sep) => `${label}${sep}[已遮罩-地址]`
      );
      out = r1.output;
      total += r1.count;

      const r2 = replaceWithCount(
        out,
        /(?:[台臺][北中南東]|[新高屏基宜桃竹苗彰投雲嘉花東澎金馬])[市縣][^\s，。；;\n\r]{3,45}(?:號(?:之\d+)?(?:[0-9一二三四五六七八九十]+樓(?:之\d+)?)?|樓(?:之\d+)?|室)/g,
        "[已遮罩-地址]"
      );
      out = r2.output;
      total += r2.count;

      return { output: out, count: total };
    },
  },
  // 7. 姓名 (帶欄位標籤之中文或英文姓名，如 被保險人：王小明、主治醫師：林志明)
  {
    category: "姓名",
    placeholder: "[已遮罩-姓名]",
    apply: (input) => {
      let total = 0;
      let out = input;

      const r1 = replaceWithCount(
        out,
        /(被保險人|要保人|受益人|病人姓名|病患姓名|病患|病人|姓名|申請人|主治醫師|開立醫師|承辦人|理賠專員)([\s：:]*)([\u4e00-\u9fff]{2,4}(?:先生|小姐|女士|醫師)?|[A-Za-z]+(?:\s+[A-Za-z]+){1,2})/g,
        (_m, label, sep, val) => {
          // 避免誤遮常見醫療名詞或非人名詞彙
          const skipWords = [
            "門診",
            "住院",
            "手術",
            "診斷",
            "處置",
            "檢驗",
            "治療",
            "醫院",
            "診所",
            "理賠",
            "條款",
            "保單",
            "自費",
            "健保",
          ];
          if (skipWords.some((w) => val.includes(w))) {
            return `${label}${sep}${val}`;
          }
          return `${label}${sep}[已遮罩-姓名]`;
        }
      );
      // 重新計算實際被替換成 [已遮罩-姓名] 的次數
      const maskedCount =
        (r1.output.match(/\[已遮罩-姓名\]/g)?.length ?? 0) -
        (out.match(/\[已遮罩-姓名\]/g)?.length ?? 0);
      out = r1.output;
      total += Math.max(0, maskedCount);

      // 稱謂前的人名，如「王小明 君」「陳淑芬 女士」「林大華 先生」
      const r2 = replaceWithCount(
        out,
        /(?<![\u4e00-\u9fff])([\u4e00-\u9fff]{2,4})(\s*(?:君|先生|小姐|女士))/g,
        (_m, name, title) => {
          const skipPrefixes = ["貴公司", "本公司", "被保險", "要保人", "台端"];
          if (skipPrefixes.some((p) => name.includes(p))) {
            return `${name}${title}`;
          }
          return `[已遮罩-姓名]${title}`;
        }
      );
      const maskedCount2 =
        (r2.output.match(/\[已遮罩-姓名\]/g)?.length ?? 0) -
        (out.match(/\[已遮罩-姓名\]/g)?.length ?? 0);
      out = r2.output;
      total += Math.max(0, maskedCount2);

      return { output: out, count: total };
    },
  },
];

export function redactPiiText(text: string): RedactionResult {
  if (!text || !text.trim()) {
    return {
      redactedText: text ?? "",
      findings: [],
      totalMasked: 0,
    };
  }

  let current = text;
  const findings: PiiFinding[] = [];

  for (const rule of REDACTION_RULES) {
    const { output, count } = rule.apply(current);
    current = output;
    if (count > 0) {
      findings.push({
        category: rule.category,
        count,
        placeholder: rule.placeholder,
      });
    }
  }

  const totalMasked = findings.reduce((sum, item) => sum + item.count, 0);

  return {
    redactedText: current,
    findings,
    totalMasked,
  };
}

export function redactAllInputs(inputs: {
  policyClause: string;
  medicalDocs: string;
  insurerNotice: string;
}): CombinedRedactionReport {
  const policyClause = redactPiiText(inputs.policyClause);
  const medicalDocs = redactPiiText(inputs.medicalDocs);
  const insurerNotice = redactPiiText(inputs.insurerNotice);

  const map = new Map<PiiFinding["category"], PiiFinding>();
  for (const res of [policyClause, medicalDocs, insurerNotice]) {
    for (const f of res.findings) {
      const existing = map.get(f.category);
      if (existing) {
        existing.count += f.count;
      } else {
        map.set(f.category, { ...f });
      }
    }
  }

  const summaryByCategory = Array.from(map.values());
  const totalMasked = summaryByCategory.reduce((sum, item) => sum + item.count, 0);

  const protectionNotice =
    totalMasked > 0
      ? `個資去識別化防線已啟動：系統於分析前已自動遮罩共 ${totalMasked} 處敏感個人資料（${summaryByCategory
          .map((f) => `${f.category} ${f.count} 處`)
          .join("、")}），後續爭點分析、醫病溝通清單與申覆草稿均以去識別化內容進行處理。`
      : "個資去識別化防線已掃描完畢：未偵測到明確個資欄位（姓名、身分證字號、保單號碼、病歷號、電話、地址）。仍建議您於正式寄出前再次確認無多餘隱私資訊。";

  return {
    policyClause,
    medicalDocs,
    insurerNotice,
    totalMasked,
    summaryByCategory,
    protectionNotice,
  };
}
