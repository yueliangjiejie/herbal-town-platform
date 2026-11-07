import {
  PRE_INTAKE_QUESTIONS,
  PRE_INTAKE_DISCLAIMER,
  EMERGENCY_NOTICE,
  BOUNDARY_REPLY,
  isRedFlag,
  shouldHandToBoundary,
  buildPreIntakeSummary,
} from './preIntake';

describe('就诊准备单（阶段 A 预问诊）', () => {
  test('采集模板只问不答：不含诊断、疗效、剂量、推荐类表述', () => {
    for (const q of PRE_INTAKE_QUESTIONS) {
      expect(q.prompt).not.toMatch(/诊断为|处方|开方|剂量|每日服用|连服|疗效|治愈|治疗建议|建议服用|吃(这|此)个/);
      expect(q.prompt).not.toMatch(/你可能|您可能|应该是|多半是/);
    }
    expect(PRE_INTAKE_QUESTIONS.length).toBeGreaterThanOrEqual(4);
  });

  test('急症词表覆盖典型急症且命中即触发安全提示', () => {
    const cases: Array<[string, boolean]> = [
      ['胸口疼得厉害', true],
      ['感觉呼吸困难', true],
      ['突然叫不醒了', true],
      ['吐血了', true],
      ['体温超过 39 度三天了', true],
      ['最近睡眠不太好', false],
      ['吃了海鲜起疹子', false],
      ['想问问药膳文化', false],
    ];
    for (const [text, expected] of cases) expect(isRedFlag(text)).toBe(expected);
  });

  test('边界回复不提供任何结论，且准备好接住索要诊断的提问', () => {
    expect(shouldHandToBoundary('我该吃什么药调理？')).toBe(true);
    expect(shouldHandToBoundary('帮我看看是不是得了胃病')).toBe(true);
    expect(shouldHandToBoundary('镇上的地图怎么走')).toBe(false);
    expect(BOUNDARY_REPLY).toMatch(/不能提供诊断|不构成|不能.*建议/);
    expect(BOUNDARY_REPLY).toMatch(/就诊准备单/);
  });

  test('摘要只含用户原话要点，附免责声明，急症时带安全提示', () => {
    const s = buildPreIntakeSummary({
      topic: '最近胃口不好，吃不下饭',
      duration: '两周左右',
      prior_care: '看过一次社区医生',
      current_handling: '在喝粥养着',
    });
    expect(s.type).toBe('pre_intake_summary');
    expect(s.fields.topic).toBe('最近胃口不好，吃不下饭');
    expect(s.fields.duration).toBe('两周左右');
    expect(s.red_flag).toBe(false);
    expect(s.notice).toBe('');
    expect(s.disclaimer).toBe(PRE_INTAKE_DISCLAIMER);
    expect(s.disclaimer).toMatch(/健康记录工具，非医疗服务/);
    expect(JSON.stringify(s.fields)).not.toMatch(/诊断为|处方|建议服用/);
  });

  test('摘要含急症描述时触发安全提示且不影响原话保存', () => {
    const s = buildPreIntakeSummary({
      topic: '这两天胸口疼',
      duration: '今天开始的',
      prior_care: '未就诊',
      current_handling: '无',
    });
    expect(s.red_flag).toBe(true);
    expect(s.notice).toBe(EMERGENCY_NOTICE);
    expect(s.fields.topic).toBe('这两天胸口疼');
  });

  test('缺省字段有占位，不做任何推断补全', () => {
    const s = buildPreIntakeSummary({ topic: '头痛' });
    expect(s.fields.duration).toBe('未说明');
    expect(s.fields.prior_care).toBe('未说明');
    expect(s.fields.current_handling).toBe('未说明');
  });
});
