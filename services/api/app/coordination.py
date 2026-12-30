"""Bounded second opinion on explicit municipal work, without citizen data."""

import asyncio
import json
import os
import re

import httpx

from .db import now, uid

SERVICES = {"water": "C003", "electric": "C009", "drainage": "C008", "road": "C001"}
FACTS = {
    "water": "pipeline leak",
    "electric": "streetlight failure",
    "road": "road surface damage",
    "drainage": "blocked drain",
}
PATTERNS = {
    "water": r"\b(?:burst|leaking|broken|ruptured) (?:water )?pipe(?:line)?\b|\bpipe(?:line)? (?:is |has )?(?:burst|leak\w*|ruptured)|पाइप.{0,12}(?:फुट|गळ|लीक|फट)",
    "electric": r"\b(?:broken|damaged|faulty|failed) street[ -]?(?:light|lamp)s?\b|\bstreet[ -]?(?:light|lamp)s? (?:is |are )?(?:out\b|broken|damaged|not working|off\b|failed)|(?:पथदिव\w*|स्ट्रीट लाइट|सड़क की बत्ती).{0,10}(?:बंद|खराब|तुट)",
    "road": r"\bpotholes?\b|\b(?:damaged|broken|cracked|collapsed|washed out) road\b|\broad(?: surface)? (?:is |has )?(?:damaged|broken|cracked|collapsed|washed out)|खड्ड|गड्ढ|(?:रस्ता|सड़क).{0,8}(?:खराब|तुट|टूटी)",
    "drainage": r"\b(?:blocked|clogged) drain\b|\bdrain (?:is )?(?:blocked|clogged)|(?:नाला|नाली|गटार).{0,8}(?:बंद|जाम|तुंब)",
}
NEGATIVE = re.compile(
    r"\b(?:no|without|never|neither|not|ignore|hypothetical|possible|maybe|if|fixed|repaired|resolved|previously)\b|नाही|नहीं",
    re.I,
)


def work_needed(category, description):
    primary = next((name for name, code in SERVICES.items() if code == category), None)
    if not primary:
        return {}
    result = {primary: category}
    for part in re.split(
        r"[.,;!?\n।]|\b(?:but|and|however)\b", description, flags=re.I
    ):
        for name, pattern in PATTERNS.items():
            match = re.search(pattern, part, re.I)
            if match and not NEGATIVE.search(
                part[: match.start()] + " " + part[match.end() :]
            ):
                result[name] = SERVICES[name]
    return result


def configured():
    return bool(os.getenv("ORCH_LLM_URL") and os.getenv("CMD_API_KEY"))


async def verify_work(names):
    """Ask only about a fixed set of observed faults. Never accept invented teams."""
    from .chat import safe_llm_url

    model = os.getenv("ORCH_LLM_MODEL", "deepseek/deepseek-v4-flash")
    url = os.getenv("ORCH_LLM_URL", "")
    session_id = uid()
    result = dict(
        model=model,
        start=now().isoformat(),
        attempts=0,
        confirmed=[],
        status="unavailable",
    )
    if configured() and safe_llm_url(url, allow_loopback_http=False):
        payload = dict(
            model=model,
            temperature=0,
            max_tokens=1200,
            messages=[
                dict(
                    role="system",
                    content='You verify the minimum teams for a single real municipal repair. The primary team is mandatory. Match confirmed faults to the available teams. Water repairs pipeline leaks, road repairs road surface damage, electric repairs streetlight failures, drainage clears blocked drains. Only include teams that have work to do. Respond with a JSON object with one key "teams" containing a list of lowercase team names.',
                ),
                dict(
                    role="user",
                    content="Primary team: "
                    + names[0]
                    + ". Available teams: "
                    + ", ".join(names)
                    + ". Confirmed faults at the same site: "
                    + "; ".join(FACTS[name] for name in names)
                    + ". Which teams must respond?",
                ),
            ],
        )
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            for attempt in range(2):
                result["attempts"] += 1
                try:
                    response = await client.post(
                        url,
                        headers={
                            "CommandCode-Session-Id": session_id,
                            "Authorization": "Bearer " + os.environ["CMD_API_KEY"],
                        },
                        json=payload,
                    )
                    if response.status_code not in (408, 429, 500, 502, 503, 504):
                        if not response.is_success:
                            break
                        raw = response.json()["choices"][0]["message"][
                            "content"
                        ].strip()
                        data = json.loads(
                            raw.removeprefix("```json").removesuffix("```").strip()
                        )
                        teams = data["teams"]
                        if (
                            set(data) == {"teams"}
                            and isinstance(teams, list)
                            and all(isinstance(n, str) and n in names for n in teams)
                            and len(set(teams)) == len(teams)
                            and names[0] in teams
                        ):
                            result.update(
                                confirmed=teams,
                                status="verified"
                                if set(teams) == set(names)
                                else "disagreement",
                            )
                            break
                except (
                    httpx.TransportError,
                    ValueError,
                    TypeError,
                    KeyError,
                    IndexError,
                    AttributeError,
                ):
                    pass
                if not attempt:
                    await asyncio.sleep(0.25)
    return dict(result, end=now().isoformat())
