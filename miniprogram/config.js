// 生产环境必须替换为已备案并配置 HTTPS 的 API 地址，不要填写 localhost。
module.exports = {
  apiBaseUrl: 'https://healgardens.com',
  clinicUrl: 'https://healgardens.com/clinic/',
  townWebUrl: 'https://healgardens.com/town/canvas-town/',
  tcmWebUrl: 'https://healgardens.com/tcm/',
  // 留空时保持现有 FastAPI 路径；填入 CloudBase 环境 ID 后才启用云端 AI。
  cloudEnvId: 'herbal-town-ai-d6gj6i1th9e7ceb01',
  cloudAiModel: 'hy3'
};
