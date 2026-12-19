"""Authenticated advisor API. Only aggregate activity and score reach Gemini."""
import os
import time
from collections import deque
from threading import Lock
from typing import Literal

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

load_dotenv()
router = APIRouter()
bearer = HTTPBearer(auto_error=False)
project = os.getenv("FIREBASE_PROJECT_ID", "final-year-project-b2b91")
events = deque()
lock = Lock()


def verify_token(token):
    from google.auth.transport.requests import Request
    from google.auth.exceptions import GoogleAuthError
    from google.oauth2.id_token import verify_firebase_token

    try:
        claims = verify_firebase_token(token, Request(), audience=project)
    except GoogleAuthError as exc:
        raise ValueError("Invalid token") from exc
    if claims.get("iss") != f"https://securetoken.google.com/{project}":
        raise ValueError("Unexpected issuer")
    return claims["sub"]


def require_user(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Sign in to continue")
    try:
        uid = verify_token(credentials.credentials)
        if not isinstance(uid, str) or not uid or len(uid) > 128:
            raise ValueError()
    except (ValueError, KeyError, TypeError):
        raise HTTPException(401, "Invalid session") from None
    except Exception:
        raise HTTPException(503, "Authentication unavailable") from None
    return uid


def allow_request(uid=Depends(require_user)):
    with lock:
        now = time.monotonic()
        while events and events[0][0] <= now - 60:
            events.popleft()
        if len(events) >= 60 or sum(who == uid for _, who in events) >= 6:
            raise HTTPException(429, "Please wait before requesting another draft")
        events.append((now, uid))


class GeminiRequest(BaseModel):
    total_clicks: int = Field(ge=0, le=2147483647)
    avg_score: float = Field(ge=0, le=100)
    prediction: Literal["Pass", "Fail"]
    probability: float = Field(ge=0, le=1)
    mode: Literal["advice", "email"] = "advice"


class Draft(BaseModel):
    source: Literal["gemini", "fallback"]
    advice: str


def fallback(data):
    if data.mode == "email":
        return ("Subject: Checking in on your studies\n\nHello,\n\n"
                "How are you finding the module? If anything is getting in the way, "
                "we can arrange a short meeting to discuss support and next steps. "
                "Would you like to suggest a convenient time?\n\nBest wishes,\nYour tutor")
    action = ("Offer a check-in to discuss any barriers and available support."
              if data.prediction == "Fail" else "Ask about progress and offer support if needed.")
    return (f"ANALYSIS: Estimated pass probability {data.probability:.1%}. "
            "This estimate is uncertain. Check for missing assessments.\n\n"
            f"RECOMMENDATION: {action}")


async def generate(data, key):
    task = ("Draft a supportive check-in email with a subject. Omit grades, "
            "risk scores, predictions and names. Invite a meeting."
            if data.mode == "email" else
            f"Write an ANALYSIS and RECOMMENDATION for a tutor. "
            f"Estimated pass probability {data.probability:.1%}. Treat it as uncertain.")
    prompt = (f"{task} Use under 150 words. Avoid assumptions about causes. "
              f"Clicks: {data.total_clicks}. Assessment average: {data.avg_score}%. "
              "A zero may mean missing data.")
    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
        )
        response.raise_for_status()
        candidate = response.json()["candidates"][0]
        if candidate.get("finishReason") != "STOP":
            raise ValueError("Incomplete draft")
        parts = candidate["content"]["parts"]
        text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
        if not text:
            raise ValueError("Empty draft")
        return text


@router.post("/generate-advice", dependencies=[Depends(allow_request)])
async def advisor_endpoint(data: GeminiRequest) -> Draft:
    key = os.getenv("GEMINI_API_KEY")
    if key and os.getenv("ENABLE_GEMINI") == "1":
        try:
            return Draft(source="gemini", advice=await generate(data, key))
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            pass
    return Draft(source="fallback", advice=fallback(data))
