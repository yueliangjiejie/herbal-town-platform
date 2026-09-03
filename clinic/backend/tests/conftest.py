import os


# 测试专用初始化凭据；生产环境必须通过 SEED_DEFAULT_PASSWORD 注入真实强密码。
os.environ.setdefault("SEED_DEFAULT_PASSWORD", "123456")
