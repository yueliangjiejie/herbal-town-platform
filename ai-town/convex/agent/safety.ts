const DOSAGE = /\d+(?:\.\d+)?\s*(?:克|毫克|公斤|千克|g|mg|kg|毫升|ml|钱|两)\b/i;
const MEDICAL_INSTRUCTION = /(?:诊断为|处方|开方|每日服用|一日\d次|连续服用|治疗|治愈|替代药物)/;
const EFFICACY_GUARANTEE = /(?:包治|根治|药到病除|保证治愈|疗效保证|确实能治|肯定能治)/;

// 本地模型偶发在中文里夹入长英文串（如“野 CLLocation”），视为乱码剔除；
// 5 字符以内的短词（NPC、AI、WASD 等）不在清理范围。
export function sanitizeGarbledAscii(text: string): string {
  return text
    .replace(/([\u4e00-\u9fff])[ \t]*[A-Za-z][A-Za-z0-9_]{4,}/g, '$1')
    .replace(/[A-Za-z][A-Za-z0-9_]{4,}[ \t]*([\u4e00-\u9fff])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function enforceNpcSafety(text: string) {
  const cleaned = sanitizeGarbledAscii(text);
  if (!DOSAGE.test(cleaned) && !MEDICAL_INSTRUCTION.test(cleaned) && !EFFICACY_GUARANTEE.test(cleaned)) {
    return cleaned;
  }
  return '这个问题涉及具体用量或个体化健康建议，我不能在小镇中直接给出。我们可以继续了解相关食材与本草文化；如需健康判断，请进入经方医馆由专业人员复核。';
}
