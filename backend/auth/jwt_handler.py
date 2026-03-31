import jwt
import os
from datetime import datetime, timedelta

SECRET = os.getenv("JWT_SECRET", "super_secret_key_change_in_prod")


def create_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.utcnow() + timedelta(days=7)
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


def verify_token(token: str) -> dict:
    return jwt.decode(token, SECRET, algorithms=["HS256"])