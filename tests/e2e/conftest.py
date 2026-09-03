import os


# E2E 只为本地隔离数据库提供测试初始化凭据，不进入生产配置。
os.environ.setdefault("SEED_DEFAULT_PASSWORD", "123456")
