-- 2026-09-24：采集点种子内容曾以 status=2（已发布）直接入库，绕过审核流程。
-- 统一降级为 status=1（待审核）；经 review 接口批准过的行带有审核人（updated_by 非空），保持发布不动。
-- 执行方式：对生产库手工执行一次（先备份数据库）。
UPDATE town_scene_contents
SET status = 1, updated_at = CURRENT_TIMESTAMP
WHERE status = 2 AND updated_by IS NULL;
