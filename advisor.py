"""Authenticated advisor API. Only a support topic and writing instructions reach Gemini."""
import os
import re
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


class EarlyRequest(BaseModel):
    model_config = {"extra": "forbid"}
    day: Literal[30, 60, 90]
    topic: Literal["access", "submission", "planning", "routine", "feedback", "goal"]
    mode: Literal["advice", "email"]


STAGES = {30: "early in the module", 60: "at the progress review", 90: "at the mid-module review"}
SUPPORT = {
    "access": ("finding module resources",
               "Can you access the module materials? I can walk you through the course page.",
               "Check whether the student can access the course page. Offer a walkthrough."),
    "submission": ("checking a submission",
                   "How did you find the submission process? I can help check the upload or clarify the instructions.",
                   "Check submission records and any extensions before contacting the student. Offer help with the upload."),
    "planning": ("planning the next deadline",
                 "What would make the next deadline easier to manage? We could break the task into smaller steps together.",
                 "Ask how the last deadline went. Offer to agree a draft date before the next deadline."),
    "routine": ("planning a study routine",
                "How is your study routine working for you? We could pick a short activity that fits your week.",
                "Ask how the student is studying, including offline work. Agree on a manageable next activity."),
    "feedback": ("using assessment feedback",
                 "What would you like to practise next? We could review a worked example together.",
                 "Confirm that feedback is available. Offer to work through one example chosen by the student."),
    "goal": ("choosing a study goal",
             "Which topic would you like to explore next? I can suggest a practice activity.",
             "Invite the student to choose a topic and agree on a small goal for the next session."),
}


def early_body(data, body):
    if data.mode == "advice":
        if re.search(r"\b(you|your|yours|yourself)\b", body, re.I):
            raise ValueError("Expected tutor-facing advice")
        return f"Recommendation:\n{body}"
    if re.search(r"\b(check in|progress review|mid.module review|short chat|this week)\b", body, re.I):
        raise ValueError("Repeated email boilerplate")
    return (f"Subject: Support with {SUPPORT[data.topic][0]}\n\nHello,\n\n"
            f"{body}\n\n"
            "Would you like to arrange a short chat this week?\n\nBest wishes,\nYour tutor")


@router.post("/early-advice", response_model_exclude_none=True, dependencies=[Depends(allow_request)])
async def early_endpoint(data: EarlyRequest) -> Draft:
    return await make_draft(data)


def focus(data):
    if isinstance(data, EarlyRequest):
        topic, email, advice = SUPPORT[data.topic]
        return f"{topic} {STAGES[data.day]}", email, advice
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
    if isinstance(data, EarlyRequest):
        return early_body(data, body)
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
    if isinstance(data, EarlyRequest):
        task = ("Write a brief, warm email body to one student. Offer one specific activity "
                "and ask one relevant question. No introduction, check-in, review label, "
                "meeting request, greeting or closing. Avoid repeating the topic."
                if data.mode == "email" else
                "Write instructions for the tutor. Start with Ask the student, Offer or Invite. "
                "Use indirect questions. Never address the student directly or use you or your.")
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
    return await make_draft(data)


async def make_draft(data):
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
