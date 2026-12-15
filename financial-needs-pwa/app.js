(() => {
  'use strict';

  const STORAGE_KEY = 'financial_needs_analysis_v1';
  const DEFAULT_ADVISOR = '葉俊偉';
  const TOTAL_PAGES = 7;

  const TAX_REGIMES = {
    current: {
      exempt: 1333,
      spouse: 553,
      adult: 56,
      parent: 138,
      grand: 56,
      minorC: 56,
      minorS: 56,
      disab: 693,
      funeral: 138,
      adultTitle: '直系血親卑親屬、受扶養兄弟姊妹（每人）',
      minorCTitle: '未成年子女（每年可加扣）',
      minorSTitle: '受扶養未成年兄弟姊妹（每年可加扣）',
      formulaText: '遺產淨額 × 累進稅率（10%／15%／20%）－ 累進差額 ＝ 應納之遺產稅額',
      legalText: '依據現行《遺產及贈與稅法》規定（免稅額 1,333 萬元，課稅級距 5,621 萬以下 10%、5,621 萬～1 億 1,242 萬 15%、超過 1 億 1,242 萬 20%）'
    },
    legacy: {
      exempt: 1200,
      spouse: 445,
      adult: 45,
      parent: 111,
      grand: 45,
      minorC: 45,
      minorS: 45,
      disab: 557,
      funeral: 111,
      adultTitle: '已滿二十歲之子女、受扶養已滿二十歲之兄弟姊妹（每人）',
      minorCTitle: '未滿二十歲之子女（每年可加扣）',
      minorSTitle: '受扶養未滿二十歲之兄弟姊妹（每年可加扣）',
      formulaText: '遺產淨額 × 稅率（10%）＝ 應納之遺產稅額',
      legalText: '依據中華民國 98 年 01 月 21 日總統華總一義字第 09800015721 號令修正公布，98 年 01 月 23 日實施'
    }
  };

  const RESET_GROUPS = {
    'p2-income': ['p2_total_income', 'p2_total_saving'],
    p3: [
      'p3_d1_s', 'p3_d2_s', 'p3_d3_s', 'p3_d4_s', 'p3_d6_s', 'p3_p1_s',
      'p3_demand_tot_s', 'p3_demand_tot_p',
      'p3_prep_tot_s', 'p3_prep_tot_p',
      'p3_fam_gap_s', 'p3_fam_gap_p',
      'p3_hh_demand', 'p3_hh_prep', 'p3_hh_gap',
      'p3_dis_gap_s', 'p3_dis_gap_p'
    ],
    'p3-hh': ['p3_hh_demand', 'p3_hh_prep', 'p3_hh_gap'],
    p4: [
      'p4_cur_age_s', 'p4_cur_age_p',
      'p4_basic_fv_fac', 'p4_basic_fv_s', 'p4_basic_fv_p',
      'p4_basic_pv_fac', 'p4_basic_sub_s', 'p4_basic_sub_p',
      'p4_qual_fv_fac', 'p4_qual_fv_s', 'p4_qual_fv_p',
      'p4_qual_pv_fac', 'p4_qual_sub_s', 'p4_qual_sub_p',
      'p4_need_tot_s', 'p4_need_tot_p',
      'p4_lr_sav_fv_s', 'p4_lr_sav_fv_p',
      'p4_lr_sub_s', 'p4_lr_sub_p',
      'p4_va_stk_fac', 'p4_va_stk_fv_s', 'p4_va_stk_fv_p',
      'p4_va_fund_fac', 'p4_va_fund_fv_s', 'p4_va_fund_fv_p',
      'p4_va_sec_fac', 'p4_va_sec_fv_s', 'p4_va_sec_fv_p',
      'p4_va_sub_s', 'p4_va_sub_p',
      'p4_prep_tot_s', 'p4_prep_tot_p',
      'p4_ret_gap_s', 'p4_ret_gap_p'
    ],
    p5: [
      'p5_exempt', 'p5_ded_spouse', 'p5_ded_adult', 'p5_ded_parent',
      'p5_ded_grand', 'p5_ded_minor_c', 'p5_ded_minor_s', 'p5_ded_disab',
      'p5_ded_funeral', 'p5_ded_total', 'p5_net_estate', 'p5_formula_net',
      'p5_tax_due', 'p5_tax_gap'
    ],
    p6: [
      'p6_fam_prep_s', 'p6_fam_gap_s', 'p6_fam_prep_p', 'p6_fam_gap_p',
      'p6_inc_prep_s', 'p6_inc_gap_s', 'p6_inc_prep_p', 'p6_inc_gap_p',
      'p6_ci_prep_s', 'p6_ci_gap_s',
      'p6_ret_prep_s', 'p6_ret_gap_s', 'p6_ret_prep_p', 'p6_ret_gap_p',
      'p6_tax_prep_s', 'p6_tax_gap_s',
      'p6_tot_prep_s', 'p6_tot_gap_s', 'p6_tot_prep_p', 'p6_tot_gap_p',
      'p6_hh_prep', 'p6_hh_gap', 'p6_hh_budget'
    ],
    'p6-hh': ['p6_hh_prep', 'p6_hh_gap', 'p6_hh_budget']
  };

  let activePage = 1;
  let taxRegime = 'current';
  const manualOverrides = new Set();
  let saveTimer = null;

  // ==================== 工具函式 ====================
  const $ = (id) => document.getElementById(id);

  function parseNum(raw) {
    if (raw === null || raw === undefined) return null;
    // 自動轉換全形數字、小數點、負號與逗號，避免手機輸入法導致加總失效
    const normalized = String(raw)
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/．/g, '.')
      .replace(/－/g, '-')
      .replace(/[,，\s]/g, '')
      .trim();
    if (normalized === '') return null;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  function formatNum(n, maxDecimals = 2) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '';
    const factor = Math.pow(10, maxDecimals);
    let rounded = Math.round(n * factor) / factor;
    if (Object.is(rounded, -0)) rounded = 0;
    return String(rounded);
  }

  function getNum(id) {
    const el = $(id);
    return el ? parseNum(el.value) : null;
  }

  function sumValues(vals) {
    const valid = vals.filter((v) => v !== null && Number.isFinite(v));
    if (valid.length === 0) return null;
    return valid.reduce((acc, v) => acc + v, 0);
  }

  function sumIds(ids) {
    return sumValues(ids.map((id) => getNum(id)));
  }

  function setManualVisual(id, isManual) {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('is-manual', isManual);
    const wrap = el.closest('.auto-input-wrap');
    if (wrap) {
      wrap.classList.toggle('has-manual', isManual);
    }
  }

  function setAutoValue(id, value, maxDecimals = 2) {
    if (manualOverrides.has(id)) return;
    const el = $(id);
    if (!el) return;
    if (value === null || value === undefined || value === '') {
      el.value = '';
    } else if (typeof value === 'number') {
      el.value = formatNum(value, maxDecimals);
    } else {
      el.value = String(value);
    }
  }

  function calcCurrentAgeFromBirthYear(yearVal) {
    const y = parseNum(yearVal);
    if (y === null || y <= 0) return null;
    const nowYear = new Date().getFullYear();
    const gregorian = y < 1900 ? y + 1911 : y;
    const age = nowYear - gregorian;
    return age >= 0 && age <= 120 ? age : null;
  }

  function fvFactor(ratePct, n) {
    if (ratePct === null || n === null || n < 0) return null;
    return Math.pow(1 + ratePct / 100, n);
  }

  function pvAnnuityFactor(ratePct, term) {
    if (ratePct === null || term === null || term <= 0) return null;
    const r = ratePct / 100;
    if (Math.abs(r) < 1e-9) return term;
    return (1 - Math.pow(1 + r, -term)) / r;
  }

  function fvAnnuityFactor(ratePct, n) {
    if (ratePct === null || n === null || n <= 0) return null;
    const r = ratePct / 100;
    if (Math.abs(r) < 1e-9) return n;
    return (Math.pow(1 + r, n) - 1) / r;
  }

  // ==================== 各頁計算邏輯 ====================
  function calcPage2() {
    setAutoValue('p2_total_income', sumIds(['p2_self_income', 'p2_spouse_income']));
    setAutoValue('p2_total_saving', sumIds(['p2_self_saving', 'p2_spouse_saving']));

    // 同步目前年齡給第 4 頁（若第 2 頁有填出生年）
    const selfAge = calcCurrentAgeFromBirthYear($('p2_self_by')?.value);
    const spouseAge = calcCurrentAgeFromBirthYear($('p2_spouse_by')?.value);
    setAutoValue('p4_cur_age_s', selfAge, 0);
    setAutoValue('p4_cur_age_p', spouseAge, 0);
  }

  function calcMonthlyFundWan(monthlyRaw, years, ratePct) {
    if (monthlyRaw === null || years === null || years <= 0) return null;
    // 輸入 >= 100 視為元/月（換算萬元），< 100 視為萬/月
    const monthlyWan = monthlyRaw >= 100 ? monthlyRaw / 10000 : monthlyRaw;
    const baseTotalWan = monthlyWan * 12 * years;
    const compoundFactor = ratePct !== null ? Math.pow(1 + ratePct / 100, years) : 1;
    return baseTotalWan * compoundFactor;
  }

  function calcPage3() {
    // 孝養基金、家用基金（含複利／年金現值自動計算帶入本人）
    const filialVal = calcMonthlyFundWan(getNum('p3_filial_m'), getNum('p3_filial_y'), getNum('p3_filial_r'));
    if (filialVal !== null || getNum('p3_filial_m') === null) {
      setAutoValue('p3_d1_s', filialVal);
    }

    const livingVal = calcMonthlyFundWan(getNum('p3_living_m'), getNum('p3_living_y'), getNum('p3_living_r'));
    if (livingVal !== null || getNum('p3_living_m') === null) {
      setAutoValue('p3_d2_s', livingVal);
    }

    // 住宅基金（1）：優先依「剩餘年期 × 12 × 貸款月付額」計算（換算萬元），未填則改取房貸總額
    const mortTot = getNum('p3_mort_tot');
    const mortY = getNum('p3_mort_y');
    const mortM = getNum('p3_mort_m');
    let mortVal = null;
    if (mortM !== null && mortY !== null && mortY > 0) {
      const mWan = mortM >= 100 ? mortM / 10000 : mortM;
      mortVal = mWan * 12 * mortY;
    } else if (mortTot !== null) {
      mortVal = mortTot >= 10000 ? mortTot / 10000 : mortTot;
    }
    setAutoValue('p3_d3_s', mortVal);

    // 住宅基金（2）房租：房租元/月 × 12 × 年期（換算萬元）= 本人
    const rentM = getNum('p3_rent_m');
    const rentY = getNum('p3_rent_y');
    const rentVal = (rentM !== null && rentY !== null && rentY > 0)
      ? (rentM >= 100 ? rentM / 10000 : rentM) * 12 * rentY
      : null;
    setAutoValue('p3_d4_s', rentVal);

    // 貸款基金：貸款總額（自動換算萬元）= 本人
    const loanTot = getNum('p3_loan_tot');
    const loanVal = loanTot !== null ? (loanTot >= 10000 ? loanTot / 10000 : loanTot) : null;
    setAutoValue('p3_d6_s', loanVal);

    // 社會保險給付（勞保身故金：月投保薪資 × 給付月數，預設滿2年為 35 個月，自動換算萬元）
    const laborSal = getNum('p3_labor_sal');
    const laborMo = getNum('p3_labor_mo');
    const laborSalWan = laborSal !== null ? (laborSal >= 100 ? laborSal / 10000 : laborSal) : null;
    const laborVal = laborSalWan !== null
      ? laborSalWan * (laborMo ?? 35)
      : null;
    setAutoValue('p3_p1_s', laborVal);

    ['s', 'p'].forEach((k) => {
      const demandIds = [
        `p3_d1_${k}`, `p3_d2_${k}`, `p3_d3_${k}`, `p3_d4_${k}`,
        `p3_d5_${k}`, `p3_d6_${k}`, `p3_d7_${k}`, `p3_d8_${k}`, `p3_d9_${k}`
      ];
      const prepIds = [`p3_p1_${k}`, `p3_p2_${k}`, `p3_p3_${k}`, `p3_p4_${k}`];

      const demandSum = sumIds(demandIds);
      const prepSum = sumIds(prepIds);

      setAutoValue(`p3_demand_tot_${k}`, demandSum);
      setAutoValue(`p3_prep_tot_${k}`, prepSum);

      const finalDemand = getNum(`p3_demand_tot_${k}`);
      const finalPrep = getNum(`p3_prep_tot_${k}`);
      const famGap = (finalDemand !== null || finalPrep !== null)
        ? Math.max(0, (finalDemand ?? 0) - (finalPrep ?? 0))
        : null;
      setAutoValue(`p3_fam_gap_${k}`, famGap);

      const disNeed = getNum(`p3_dis_need_${k}`);
      const disIns = getNum(`p3_dis_ins_${k}`);
      const disGap = (disNeed !== null || disIns !== null)
        ? Math.max(0, (disNeed ?? 0) - (disIns ?? 0))
        : null;
      setAutoValue(`p3_dis_gap_${k}`, disGap);
    });

    // 左右加總：家庭保障（本人＋配偶）
    setAutoValue('p3_hh_demand', sumIds(['p3_demand_tot_s', 'p3_demand_tot_p']));
    setAutoValue('p3_hh_prep', sumIds(['p3_prep_tot_s', 'p3_prep_tot_p']));
    setAutoValue('p3_hh_gap', sumIds(['p3_fam_gap_s', 'p3_fam_gap_p']));
  }

  function calcPage4() {
    const curAgeS = getNum('p4_cur_age_s');
    const curAgeP = getNum('p4_cur_age_p');
    const retAgeS = getNum('p4_ret_age_s');
    const retAgeP = getNum('p4_ret_age_p');

    const nMap = {
      s: (retAgeS !== null && curAgeS !== null && retAgeS >= curAgeS) ? retAgeS - curAgeS : null,
      p: (retAgeP !== null && curAgeP !== null && retAgeP >= curAgeP) ? retAgeP - curAgeP : null
    };
    const primaryN = nMap.s !== null ? nMap.s : nMap.p;

    // 基本生活需求
    const basicInf = getNum('p4_basic_inf');
    const basicTerm = getNum('p4_basic_term');
    const basicRate = getNum('p4_basic_rate');
    setAutoValue('p4_basic_fv_fac', fvFactor(basicInf, primaryN), 3);
    setAutoValue('p4_basic_pv_fac', pvAnnuityFactor(basicRate, basicTerm), 3);

    // 優質生活需求
    const qualInf = getNum('p4_qual_inf');
    const qualTerm = getNum('p4_qual_term');
    const qualRate = getNum('p4_qual_rate');
    setAutoValue('p4_qual_fv_fac', fvFactor(qualInf, primaryN), 3);
    setAutoValue('p4_qual_pv_fac', pvAnnuityFactor(qualRate, qualTerm), 3);

    // 變動性資產係數
    const stkRate = getNum('p4_va_stk_r');
    const fundRate = getNum('p4_va_fund_r');
    const secRate = getNum('p4_va_sec_r');
    setAutoValue('p4_va_stk_fac', fvFactor(stkRate, primaryN), 3);
    setAutoValue('p4_va_fund_fac', fvAnnuityFactor(fundRate, primaryN), 3);
    setAutoValue('p4_va_sec_fac', fvFactor(secRate, primaryN), 3);

    const lrSavRate = getNum('p4_lr_sav_r');
    const basicPvVal = getNum('p4_basic_pv_fac');
    const qualPvVal = getNum('p4_qual_pv_fac');
    const manualBasicFvFac = getNum('p4_basic_fv_fac');
    const manualQualFvFac = getNum('p4_qual_fv_fac');
    const manualStkFac = getNum('p4_va_stk_fac');
    const manualFundFac = getNum('p4_va_fund_fac');
    const manualSecFac = getNum('p4_va_sec_fac');
    const pensionTerm = basicTerm ?? qualTerm ?? 1;

    ['s', 'p'].forEach((k) => {
      const n = nMap[k];

      // 基本生活複利終值與小計（支援左側手動輸入之複利終值係數）
      const basicYr = getNum(`p4_basic_yr_${k}`);
      const basicFvFac = fvFactor(basicInf, n) ?? manualBasicFvFac;
      setAutoValue(`p4_basic_fv_${k}`, (basicYr !== null && basicFvFac !== null) ? basicYr * basicFvFac : null);

      const basicAnnual = getNum(`p4_basic_fv_${k}`) ?? basicYr;
      const basicMult = basicPvVal ?? basicTerm;
      setAutoValue(`p4_basic_sub_${k}`, (basicAnnual !== null && basicMult !== null) ? basicAnnual * basicMult : null);

      // 優質生活複利終值與小計
      const qualYr = getNum(`p4_qual_yr_${k}`);
      const qualFvFac = fvFactor(qualInf, n) ?? manualQualFvFac;
      setAutoValue(`p4_qual_fv_${k}`, (qualYr !== null && qualFvFac !== null) ? qualYr * qualFvFac : null);

      const qualAnnual = getNum(`p4_qual_fv_${k}`) ?? qualYr;
      const qualMult = qualPvVal ?? qualTerm;
      setAutoValue(`p4_qual_sub_${k}`, (qualAnnual !== null && qualMult !== null) ? qualAnnual * qualMult : null);

      // 所需退休養老基金總額
      setAutoValue(`p4_need_tot_${k}`, sumIds([`p4_basic_sub_${k}`, `p4_qual_sub_${k}`]));

      // 低風險資產
      const lrSav = getNum(`p4_lr_sav_${k}`);
      const lrSavFac = fvFactor(lrSavRate, n);
      setAutoValue(`p4_lr_sav_fv_${k}`, (lrSav !== null && lrSavFac !== null) ? lrSav * lrSavFac : null);

      const savVal = getNum(`p4_lr_sav_fv_${k}`) ?? lrSav;
      const socLump = getNum(`p4_lr_soc_lump_${k}`);
      const socAnnRaw = getNum(`p4_lr_soc_ann_${k}`);
      const socAnn = socAnnRaw !== null ? socAnnRaw * pensionTerm : null;
      const coLump = getNum(`p4_lr_co_lump_${k}`);
      const coAnnRaw = getNum(`p4_lr_co_ann_${k}`);
      const coAnn = coAnnRaw !== null ? coAnnRaw * pensionTerm : null;
      const lrIns = getNum(`p4_lr_ins_${k}`);
      const lrOther = getNum(`p4_lr_other_${k}`);

      setAutoValue(`p4_lr_sub_${k}`, sumValues([savVal, socLump, socAnn, coLump, coAnn, lrIns, lrOther]));

      // 變動性資產
      const stk = getNum(`p4_va_stk_${k}`);
      const stkFac = fvFactor(stkRate, n) ?? manualStkFac;
      setAutoValue(`p4_va_stk_fv_${k}`, (stk !== null && stkFac !== null) ? stk * stkFac : null);

      const fund = getNum(`p4_va_fund_${k}`);
      const fundFac = fvAnnuityFactor(fundRate, n) ?? manualFundFac;
      setAutoValue(`p4_va_fund_fv_${k}`, (fund !== null && fundFac !== null) ? fund * fundFac : null);

      const sec = getNum(`p4_va_sec_${k}`);
      const secFac = fvFactor(secRate, n) ?? manualSecFac;
      setAutoValue(`p4_va_sec_fv_${k}`, (sec !== null && secFac !== null) ? sec * secFac : null);

      const vaSub = sumValues([
        getNum(`p4_va_stk_fv_${k}`) ?? stk,
        getNum(`p4_va_fund_fv_${k}`) ?? fund,
        getNum(`p4_va_sec_fv_${k}`) ?? sec,
        getNum(`p4_va_inv_${k}`),
        getNum(`p4_va_other_${k}`)
      ]);
      setAutoValue(`p4_va_sub_${k}`, vaSub);

      // 已備總額 & 不足額度（已備大於所需時不足額為 0）
      setAutoValue(`p4_prep_tot_${k}`, sumIds([`p4_lr_sub_${k}`, `p4_va_sub_${k}`]));

      const finalNeed = getNum(`p4_need_tot_${k}`);
      const finalPrep = getNum(`p4_prep_tot_${k}`);
      const retGap = (finalNeed !== null || finalPrep !== null)
        ? Math.max(0, (finalNeed ?? 0) - (finalPrep ?? 0))
        : null;
      setAutoValue(`p4_ret_gap_${k}`, retGap);
    });
  }

  function applyTaxRegimeLabels() {
    const p = TAX_REGIMES[taxRegime];
    $('lbl_p5_exempt').textContent = `${p.exempt.toLocaleString()} 萬`;
    $('lbl_p5_spouse').textContent = `${p.spouse} 萬`;
    $('lbl_p5_adult_title').textContent = p.adultTitle;
    $('lbl_p5_adult').textContent = `${p.adult} 萬`;
    $('lbl_p5_parent').textContent = `${p.parent} 萬`;
    $('lbl_p5_grand').textContent = `${p.grand} 萬`;
    $('lbl_p5_minor_c_title').textContent = p.minorCTitle;
    $('lbl_p5_minor_c').textContent = `${p.minorC} 萬`;
    $('lbl_p5_minor_s_title').textContent = p.minorSTitle;
    $('lbl_p5_minor_s').textContent = `${p.minorS} 萬`;
    $('lbl_p5_disab').textContent = `${p.disab} 萬`;
    $('lbl_p5_funeral').textContent = `${p.funeral} 萬`;
    $('lbl_p5_formula').textContent = p.formulaText;
    $('lbl_p5_legal').textContent = p.legalText;

    $('btn-tax-current').classList.toggle('active', taxRegime === 'current');
    $('btn-tax-legacy').classList.toggle('active', taxRegime === 'legacy');
  }

  function calcPage5() {
    const p = TAX_REGIMES[taxRegime];
    const gross = getNum('p5_gross');

    // 僅在遺產總額有填寫時才自動帶入免稅額與喪葬費，維持全空列印不填 0
    setAutoValue('p5_exempt', gross !== null ? p.exempt : null);
    setAutoValue('p5_ded_funeral', gross !== null ? p.funeral : null);

    const spouseSel = $('p5_spouse_has')?.value ?? '';
    setAutoValue('p5_ded_spouse', spouseSel === '1' ? p.spouse : (spouseSel === '0' ? 0 : null));

    const cntMap = [
      ['p5_cnt_adult', 'p5_ded_adult', p.adult],
      ['p5_cnt_parent', 'p5_ded_parent', p.parent],
      ['p5_cnt_grand', 'p5_ded_grand', p.grand],
      ['p5_cnt_minor_c', 'p5_ded_minor_c', p.minorC],
      ['p5_cnt_minor_s', 'p5_ded_minor_s', p.minorS],
      ['p5_cnt_disab', 'p5_ded_disab', p.disab]
    ];
    cntMap.forEach(([cntId, dedId, unit]) => {
      const cnt = getNum(cntId);
      setAutoValue(dedId, cnt !== null ? cnt * unit : null);
    });

    const dedTotal = sumIds([
      'p5_exempt', 'p5_ded_spouse', 'p5_ded_adult', 'p5_ded_parent',
      'p5_ded_grand', 'p5_ded_minor_c', 'p5_ded_minor_s', 'p5_ded_disab',
      'p5_ded_funeral', 'p5_ded_debt', 'p5_ded_exec', 'p5_ded_other'
    ]);
    setAutoValue('p5_ded_total', dedTotal);

    const finalDed = getNum('p5_ded_total');
    const netEstate = gross !== null ? Math.max(0, gross - (finalDed ?? 0)) : null;
    setAutoValue('p5_net_estate', netEstate);

    const finalNet = getNum('p5_net_estate');
    setAutoValue('p5_formula_net', finalNet);

    let taxDue = null;
    let rateDisplay = taxRegime === 'legacy' ? '× 10%' : '（累進稅率 10%／15%／20%）';
    if (finalNet !== null) {
      if (taxRegime === 'legacy') {
        taxDue = finalNet * 0.1;
        rateDisplay = '× 10%';
      } else if (finalNet <= 5621) {
        taxDue = finalNet * 0.1;
        rateDisplay = '× 10%';
      } else if (finalNet <= 11242) {
        taxDue = finalNet * 0.15 - 281.05;
        rateDisplay = '× 15% － 281.05 萬';
      } else {
        taxDue = finalNet * 0.2 - 843.15;
        rateDisplay = '× 20% － 843.15 萬';
      }
      taxDue = Math.max(0, taxDue);
    }
    $('lbl_p5_rate_display').textContent = rateDisplay;
    setAutoValue('p5_tax_due', taxDue);

    const finalTax = getNum('p5_tax_due');
    const planAmt = getNum('p5_plan_amt');
    const taxGap = (finalTax !== null || planAmt !== null)
      ? Math.max(0, (finalTax ?? 0) - (planAmt ?? 0))
      : null;
    setAutoValue('p5_tax_gap', taxGap);
  }

  function calcPage6() {
    // 從第 3～5 頁帶入
    setAutoValue('p6_fam_prep_s', getNum('p3_prep_tot_s'));
    setAutoValue('p6_fam_gap_s', getNum('p3_fam_gap_s'));
    setAutoValue('p6_fam_prep_p', getNum('p3_prep_tot_p'));
    setAutoValue('p6_fam_gap_p', getNum('p3_fam_gap_p'));

    setAutoValue('p6_inc_prep_s', getNum('p3_dis_ins_s'));
    setAutoValue('p6_inc_gap_s', getNum('p3_dis_gap_s'));
    setAutoValue('p6_inc_prep_p', getNum('p3_dis_ins_p'));
    setAutoValue('p6_inc_gap_p', getNum('p3_dis_gap_p'));

    setAutoValue('p6_ci_prep_s', getNum('p3_ci_ins'));
    setAutoValue('p6_ci_gap_s', getNum('p3_ci_gap'));

    setAutoValue('p6_ret_prep_s', getNum('p4_prep_tot_s'));
    setAutoValue('p6_ret_gap_s', getNum('p4_ret_gap_s'));
    setAutoValue('p6_ret_prep_p', getNum('p4_prep_tot_p'));
    setAutoValue('p6_ret_gap_p', getNum('p4_ret_gap_p'));

    setAutoValue('p6_tax_prep_s', getNum('p5_plan_amt'));
    setAutoValue('p6_tax_gap_s', getNum('p5_tax_gap'));

    // 總覽上下合計（本人／配偶各自垂直加總）
    setAutoValue('p6_tot_prep_s', sumIds([
      'p6_fam_prep_s', 'p6_inc_prep_s', 'p6_ci_prep_s', 'p6_ret_prep_s', 'p6_tax_prep_s'
    ]));
    setAutoValue('p6_tot_gap_s', sumIds([
      'p6_fam_gap_s', 'p6_inc_gap_s', 'p6_ci_gap_s', 'p6_ret_gap_s', 'p6_tax_gap_s'
    ]));
    setAutoValue('p6_tot_prep_p', sumIds([
      'p6_fam_prep_p', 'p6_inc_prep_p', 'p6_ci_prep_p', 'p6_ret_prep_p', 'p6_tax_prep_p'
    ]));
    setAutoValue('p6_tot_gap_p', sumIds([
      'p6_fam_gap_p', 'p6_inc_gap_p', 'p6_ci_gap_p', 'p6_ret_gap_p', 'p6_tax_gap_p'
    ]));

    // 總覽左右合計（本人＋配偶家庭總計）
    setAutoValue('p6_hh_prep', sumIds(['p6_tot_prep_s', 'p6_tot_prep_p']));
    setAutoValue('p6_hh_gap', sumIds(['p6_tot_gap_s', 'p6_tot_gap_p']));
    setAutoValue('p6_hh_budget', sumIds(['p6_budget_s', 'p6_budget_p']));
  }

  function recalculateAll() {
    calcPage2();
    calcPage3();
    calcPage4();
    calcPage5();
    calcPage6();
  }

  // ==================== 資料暫存與還原 ====================
  function getAllFields() {
    return document.querySelectorAll('#form-root input[id], #form-root textarea[id], #form-root select[id]');
  }

  function saveState() {
    const values = {};
    getAllFields().forEach((el) => {
      if (el.type === 'checkbox') {
        if (el.checked) values[el.id] = true;
      } else if (el.value !== '') {
        values[el.id] = el.value;
      }
    });

    const payload = {
      values,
      manualOverrides: Array.from(manualOverrides),
      taxRegime,
      activePage
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      const badge = $('save-status');
      if (badge) badge.textContent = '已自動暫存';
    } catch {
      const badge = $('save-status');
      if (badge) badge.textContent = '暫存空間已滿';
    }
  }

  function scheduleSave() {
    const badge = $('save-status');
    if (badge) badge.textContent = '儲存中…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 200);
  }

  function loadState() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    if (!parsed) {
      $('p1_advisor_name').value = DEFAULT_ADVISOR;
      applyTaxRegimeLabels();
      recalculateAll();
      return;
    }

    if (parsed.taxRegime === 'legacy' || parsed.taxRegime === 'current') {
      taxRegime = parsed.taxRegime;
    }
    applyTaxRegimeLabels();

    if (Array.isArray(parsed.manualOverrides)) {
      parsed.manualOverrides.forEach((id) => {
        manualOverrides.add(id);
        setManualVisual(id, true);
      });
    }

    const values = parsed.values || {};
    getAllFields().forEach((el) => {
      if (el.type === 'checkbox') {
        el.checked = Boolean(values[el.id]);
      } else if (Object.prototype.hasOwnProperty.call(values, el.id)) {
        el.value = values[el.id];
      } else {
        el.value = '';
      }
    });

    // 若從未儲存過規劃師姓名，保留預設值葉俊偉
    if (!Object.prototype.hasOwnProperty.call(values, 'p1_advisor_name')) {
      $('p1_advisor_name').value = DEFAULT_ADVISOR;
    }

    recalculateAll();

    if (parsed.activePage >= 1 && parsed.activePage <= TOTAL_PAGES) {
      switchPage(parsed.activePage, false);
    }
  }

  function clearAllForm() {
    const ok = window.confirm('確定要清空所有客戶資料嗎？\n（壽險規劃師姓名將自動恢復為「葉俊偉」）');
    if (!ok) return;

    manualOverrides.forEach((id) => setManualVisual(id, false));
    manualOverrides.clear();

    getAllFields().forEach((el) => {
      if (el.type === 'checkbox') {
        el.checked = false;
      } else {
        el.value = '';
      }
    });

    $('p1_advisor_name').value = DEFAULT_ADVISOR;
    taxRegime = 'current';
    applyTaxRegimeLabels();
    recalculateAll();

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    saveState();
    switchPage(1, true);
  }

  // ==================== 分頁切換 ====================
  function switchPage(pageNum, shouldSave = true) {
    activePage = Math.max(1, Math.min(TOTAL_PAGES, Number(pageNum) || 1));

    document.querySelectorAll('.pdf-page').forEach((sec) => {
      sec.classList.toggle('active', Number(sec.dataset.page) === activePage);
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isActive = Number(btn.dataset.page) === activePage;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      if (isActive) {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    $('page-indicator').textContent = `第 ${activePage} / ${TOTAL_PAGES} 頁`;
    $('btn-prev').disabled = activePage === 1;
    $('btn-next').disabled = activePage === TOTAL_PAGES;

    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (shouldSave) saveState();
  }

  // ==================== 事件綁定 ====================
  function bindEvents() {
    // 分頁籤
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchPage(btn.dataset.page));
    });

    $('btn-prev').addEventListener('click', () => switchPage(activePage - 1));
    $('btn-next').addEventListener('click', () => switchPage(activePage + 1));

    // 清空與列印（一鍵輸出 PDF）
    $('btn-clear').addEventListener('click', clearAllForm);
    $('btn-print').addEventListener('click', handlePrintPdf);
    window.addEventListener('afterprint', () => {
      document.title = '財務安全需求分析';
    });

    // 稅制切換
    ['btn-tax-current', 'btn-tax-legacy'].forEach((btnId) => {
      $(btnId).addEventListener('click', (e) => {
        const nextRegime = e.currentTarget.dataset.regime;
        if (nextRegime === taxRegime) return;
        taxRegime = nextRegime;
        applyTaxRegimeLabels();
        recalculateAll();
        saveState();
      });
    });

    // 表單輸入事件（含手動覆寫保護；修改左側公式參數時自動解鎖對應本人欄位即時更新）
    const FORMULA_UNLOCK_MAP = {
      p3_filial_m: 'p3_d1_s', p3_filial_y: 'p3_d1_s', p3_filial_r: 'p3_d1_s',
      p3_living_m: 'p3_d2_s', p3_living_y: 'p3_d2_s', p3_living_r: 'p3_d2_s',
      p3_mort_tot: 'p3_d3_s', p3_mort_y: 'p3_d3_s', p3_mort_m: 'p3_d3_s',
      p3_rent_m: 'p3_d4_s', p3_rent_y: 'p3_d4_s',
      p3_loan_tot: 'p3_d6_s',
      p3_labor_sal: 'p3_p1_s', p3_labor_mo: 'p3_p1_s',
      p5_spouse_has: 'p5_ded_spouse',
      p5_cnt_adult: 'p5_ded_adult',
      p5_cnt_parent: 'p5_ded_parent',
      p5_cnt_grand: 'p5_ded_grand',
      p5_cnt_minor_c: 'p5_ded_minor_c',
      p5_cnt_minor_s: 'p5_ded_minor_s',
      p5_cnt_disab: 'p5_ded_disab'
    };

    const root = $('form-root');
    const handleFieldEdit = (e) => {
      const el = e.target;
      if (!el || !el.id) return;

      if (FORMULA_UNLOCK_MAP[el.id]) {
        const targetId = FORMULA_UNLOCK_MAP[el.id];
        manualOverrides.delete(targetId);
        setManualVisual(targetId, false);
      }

      if (el.dataset.auto === 'true') {
        manualOverrides.add(el.id);
        setManualVisual(el.id, true);
      }

      recalculateAll();
      scheduleSave();
    };

    root.addEventListener('input', handleFieldEdit);
    root.addEventListener('change', handleFieldEdit);

    // 單欄恢復自動計算
    root.addEventListener('click', (e) => {
      const singleBtn = e.target.closest('.recalc-btn');
      if (singleBtn) {
        const targetId = singleBtn.dataset.reset;
        if (targetId) {
          manualOverrides.delete(targetId);
          setManualVisual(targetId, false);
          recalculateAll();
          saveState();
        }
        return;
      }

      const groupBtn = e.target.closest('.btn-mini-reset');
      if (groupBtn) {
        const groupKey = groupBtn.dataset.resetGroup;
        const ids = RESET_GROUPS[groupKey] || [];
        ids.forEach((id) => {
          manualOverrides.delete(id);
          setManualVisual(id, false);
        });
        recalculateAll();
        saveState();
      }
    });
  }

  function handlePrintPdf() {
    recalculateAll();
    saveState();

    // 自動展開多行備註框，避免列印時文字被截斷
    document.querySelectorAll('#form-root textarea').forEach((ta) => {
      if (ta.value.trim() !== '') {
        ta.style.height = 'auto';
        ta.style.height = `${ta.scrollHeight + 8}px`;
      }
    });

    // 讓「另存為 PDF」預設檔名自動帶入客戶姓名
    const clientName = ($('p1_client_name')?.value || $('p2_self_name')?.value || '').trim();
    document.title = clientName ? `財務安全需求分析_${clientName}` : '財務安全需求分析';

    // 偵測 LINE / FB / IG 等內建瀏覽器（部分內建瀏覽器會封鎖列印視窗）
    const ua = navigator.userAgent || '';
    const isInAppBrowser = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
    if (isInAppBrowser) {
      window.alert('偵測到您正在使用 App 內建瀏覽器，可能無法直接輸出 PDF。\n請點右上角選單選擇「以預設瀏覽器（Chrome／Safari）開啟」，即可一鍵輸出 A4 PDF！');
    }

    if (typeof window.print !== 'function') {
      window.alert('此瀏覽器不支援列印功能，請改用 Chrome 或 Safari 開啟本網頁。');
      return;
    }

    // 延遲 60ms 確保版面重排與字值同步完成後再叫出列印視窗
    setTimeout(() => {
      window.print();
    }, 60);
  }

  // ==================== PWA Service Worker 註冊 ====================
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
          // 忽略本地 file:// 預覽時之註冊限制
        });
      });
    }
  }

  // ==================== 啟動 ====================
  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadState();
    registerServiceWorker();
  });
})();
