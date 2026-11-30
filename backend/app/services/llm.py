"""Sarvam chat completions (OpenAI-compatible, V2 endpoint) in strict JSON mode.

Ashwin's brain: intake extraction, read-back, red flags and prescription parsing.
Runs on the same SARVAM_API_KEY as speech and translation, so there is no separate LLM key.
Every caller has a rule-based fallback (services/fallback.py) for when this raises LLMError.
"""

import json
import re

import httpx

from app.core.config import get_settings
from app.services import sarvam


class LLMError(RuntimeError):
    pass


def enabled() -> bool:
    return sarvam.enabled()


async def chat(messages: list[dict], temperature: float = 0.2, json_mode: bool = False) -> dict:
    """Returns the assistant message dict."""
    s = get_settings()
    if not enabled():
        raise LLMError("SARVAM_API_KEY not configured")
    payload: dict = {"model": s.sarvam_llm_model, "messages": messages, "temperature": temperature}
    if s.sarvam_llm_reasoning_effort:
        # sarvam-105b thinks before it answers; "none" skips that for fast turns
        payload["reasoning_effort"] = s.sarvam_llm_reasoning_effort
    if json_mode:  # the prompt must mention JSON and show the shape
        payload["response_format"] = {"type": "json_object"}
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            res = await client.post(sarvam._url("/v2/chat/completions"), headers=sarvam._headers(), json=payload)
    except httpx.HTTPError as exc:
        raise LLMError(f"Sarvam chat request failed: {exc}") from exc
    if res.status_code >= 400:
        raise LLMError(f"Sarvam chat {res.status_code}: {res.text[:300]}")
    choices = res.json().get("choices") or []
    if not choices:
        raise LLMError("Sarvam chat returned no choices")
    msg = dict(choices[0]["message"])
    msg["content"] = (msg.get("content") or "").strip()
    return msg


_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def parse_json(content: str) -> dict:
    """Parse a JSON object from model output, tolerating ``` fences and leading prose."""
    text = _FENCE.sub("", (content or "").strip()).strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start < 0 or end <= start:
            raise LLMError(f"model did not return JSON: {text[:200]}") from None
        try:
            data = json.loads(text[start:end + 1])
        except json.JSONDecodeError as exc:
            raise LLMError(f"model returned invalid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise LLMError("model JSON is not an object")
    return data


async def chat_json(system: str, user: str, temperature: float = 0.1) -> dict:
    msg = await chat(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=temperature,
        json_mode=True,
    )
    return parse_json(msg["content"])
