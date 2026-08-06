from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user, get_db
from app.core.security import create_token, hash_password, verify_password
from app.models import User
from app.schemas import LoginRequest, RegisterRequest, ok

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

@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return ok(user_data(user))

