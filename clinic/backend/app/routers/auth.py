import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException
from google.auth.exceptions import GoogleAuthError
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.security import create_token, hash_password, verify_password
from app.models import User
from app.schemas import GoogleLoginRequest, LoginRequest, RegisterRequest, ok
from app.services.google_identity import verify_google_id_token

router = APIRouter(prefix="/api/auth", tags=["认证"])

def user_data(user: User):
    return {"id": user.id, "username": user.username, "real_name": user.real_name, "role": user.role, "avatar": user.avatar}

@router.post("/register")
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.username == body.username)):
        raise HTTPException(409, "用户名已存在")
    user = User(username=body.username, real_name=body.real_name, password_hash=hash_password(body.password), role="user")
    db.add(user); db.commit(); db.refresh(user)
    return ok({"token": create_token(user.id, user.role), "user": user_data(user)})

@router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == body.username))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "用户名或密码错误")
    return ok({"token": create_token(user.id, user.role), "user": user_data(user)})

@router.post("/google")
def google_login(body: GoogleLoginRequest, db: Session = Depends(get_db)):
    if not settings.google_oauth_client_id:
        raise HTTPException(503, "Google 登录尚未配置")
    try:
        identity = verify_google_id_token(body.credential, settings.google_oauth_client_id)
    except ValueError:
        raise HTTPException(401, "Google 登录凭证无效")
    except GoogleAuthError:
        raise HTTPException(503, "Google 登录服务暂时不可用")

    subject = str(identity["sub"])
    username = "google_" + hashlib.sha256(subject.encode("utf-8")).hexdigest()[:32]
    user = db.scalar(select(User).where(User.username == username))
    is_configured_admin = bool(settings.google_admin_email) and identity["email"].casefold() == settings.google_admin_email.casefold()
    if not user:
        display_name = str(identity.get("name") or identity["email"].split("@", 1)[0])[:64]
        avatar = str(identity.get("picture") or "")[:255]
        user = User(
            username=username,
            real_name=display_name,
            avatar=avatar,
            role="admin" if is_configured_admin else "user",
            password_hash=hash_password(secrets.token_urlsafe(32)),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif is_configured_admin and user.role != "admin":
        user.role = "admin"
        db.commit()
        db.refresh(user)
    return ok({"token": create_token(user.id, user.role), "user": user_data(user)})

@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return ok(user_data(user))
