"""Authenticated advisor API. Only a support topic and writing instructions reach Gemini."""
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
    fallback_reason: str | None = None


def focus(data):
    if data.total_clicks == 0:
        return ("accessing module resources",
                "Have you been able to open the module materials? I can help you find the right resources.",
                "Check that the activity record is complete. Ask whether the student can access the materials and offer a walkthrough.")
    if data.avg_score == 0:
        return ("checking submission requirements",
                "Would it help to go over the assessment instructions or check a submission together?",
                "Review submission and marking records before interpreting the average. Offer to clarify the assessment instructions.")
    if data.prediction == "Fail":
        return ("reviewing a worked example",
                "Which topic would you like to revisit? We could work through an example together.",
                "Ask the student to choose one topic to revisit. Work through an example and agree on a follow-up.")
    return ("planning the next study goal",
            "What would you like to focus on next? I can help you choose a useful practice activity.",
            "Ask what is working well and help the student choose a goal for the next study session.")


def compose(data, body):
    if data.mode == "email":
        topic = focus(data)[0]
        return (f"Subject: Support with {topic}\n\nHello,\n\n{body}\n\n"
                "Would you like to meet briefly this week? Please suggest a time that suits you.\n\n"
                "Best wishes,\nYour tutor")
    score = ("The recorded average is 0%. Check for missing or unmarked work before drawing conclusions."
             if data.avg_score == 0 else f"The recorded assessment average is {data.avg_score:g}%.")
    return (f"Analysis:\nEstimated pass probability: {data.probability:.1%}. "
            f"This estimate is uncertain. {score} The platform recorded {data.total_clicks:,} clicks. "
            "Activity counts alone cannot establish understanding.\n\n"
            f"Recommendation:\n{body}")


def fallback(data):
    return compose(data, focus(data)[1 if data.mode == "email" else 2])


def checked_body(text):
    import re
    text = text.strip()
    if not text or len(text.split()) > 85 or re.search(
        r"[\d%*#<>\[\]_]|\b(?:clicks?|scores?|marks?|grades?|average|percent|zero|probability|"
        r"risk|prediction|pass|fail|proficiency|disengaged|struggling|urgent|team|everyone|"
        r"subject|regards|hello|hi|dear|recommendation|analysis)\b|best wishes|your tutor",
        text, re.I
    ):
        raise ValueError("Draft requires review")
    return " ".join(text.split())


async def generate(data, key):
    task = ("Write the body of a warm email from a tutor to ONE student. Address them as you. "
            "Ask one open question and offer specific help. Omit subject, greeting, meeting invitation "
            "and sign-off because the app supplies them."
            if data.mode == "email" else
            "Suggest a practical next step for a tutor and include a question to ask the student. "
            "Write in the imperative. The app supplies the analysis separately.")
    prompt = (f"{task} Focus on {focus(data)[0]}. Write two short sentences under sixty words. "
              "Plain text only. No headings, placeholders, names, numbers, metrics or academic outcomes. "
              "Do not describe the student's ability, motivation, behaviour or circumstances. "
              "Offer options without assuming a problem.")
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


@router.post("/generate-advice", response_model_exclude_none=True, dependencies=[Depends(allow_request)])
async def advisor_endpoint(data: GeminiRequest) -> Draft:
    key = os.getenv("GEMINI_API_KEY")
    if os.getenv("ENABLE_GEMINI") != "1":
        reason = "disabled"
    elif not (key or "").strip():
        reason = "missing_key"
    else:
        try:
            return Draft(source="gemini", advice=compose(data, checked_body(await generate(data, key))))
        except httpx.HTTPStatusError as exc:
            reason = f"provider_http_{exc.response.status_code}"
        except httpx.TimeoutException:
            reason = "timeout"
        except httpx.HTTPError:
            reason = "connection_error"
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            reason = "invalid_response"
    return Draft(source="fallback", fallback_reason=reason, advice=fallback(data))
