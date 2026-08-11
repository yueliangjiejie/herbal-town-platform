const DOSAGE = /\d+(?:\.\d+)?\s*(?:克|毫克|公斤|千克|g|mg|kg|毫升|ml|钱|两)\b/i;
const MEDICAL_INSTRUCTION = /(?:诊断为|处方|开方|每日服用|一日\d次|连续服用|治疗|治愈|替代药物)/;

export function enforceNpcSafety(text: string) {
  if (!DOSAGE.test(text) && !MEDICAL_INSTRUCTION.test(text)) return text;
  return '这个问题涉及具体用量或个体化健康建议，我不能在小镇中直接给出。我们可以继续了解相关食材与本草文化；如需健康判断，请进入经方医馆由专业人员复核。';
}
