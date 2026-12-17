"""Automated Frontier AI Labs news generator with RSS pre-check and 429 fallback."""

from __future__ import annotations

import argparse
import html
import json
import os
import random
import re
import signal
import sys
import time
import xml.etree.ElementTree as ET
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Iterator, Literal
from urllib.parse import urlparse

import requests
from pydantic import BaseModel, Field, ValidationError, field_validator

ROOT_DIR = Path(__file__).resolve().parent.parent
TEMPLATE_PATH = ROOT_DIR / "templates" / "ai_news_post.html"
REPORTED_PATH = ROOT_DIR / "data" / "reported_ai_news.json"
INDEX_DATA_PATH = ROOT_DIR / "data" / "news_index.json"
POSTS_DIR = ROOT_DIR / "posts"

BASE_URL = "https://sentryradar.github.io/ai-news"
DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen"
DEFAULT_FALLBACK_MODEL = "gemini-3.8-flash"
DEFAULT_FINAL_FALLBACK_MODEL = "gemini-3.5-flash-lite"
RETENTION_DAYS = 14

AllowedLab = Literal[
    "OpenAI",
    "Anthropic",
    "Google DeepMind",
    "Nvidia",
    "DeepSeek",
    "Kimi",
    "Meta AI",
]

ALLOWED_SOURCE_DOMAINS: tuple[str, ...] = (
    "openai.com",
    "anthropic.com",
    "deepmind.google",
    "blog.google",
    "ai.google.dev",
    "nvidia.com",
    "nvidianews.nvidia.com",
    "blogs.nvidia.com",
    "developer.nvidia.com",
    "deepseek.com",
    "api-docs.deepseek.com",
    "moonshot.cn",
    "platform.moonshot.ai",
    "kimi.com",
    "ai.meta.com",
    "about.fb.com",
    "techcrunch.com",
    "theverge.com",
    "reuters.com",
    "bloomberg.com",
    "cnbc.com",
    "venturebeat.com",
    "arstechnica.com",
)

FRONTIER_LAB_KEYWORDS: tuple[str, ...] = (
    "openai",
    "chatgpt",
    "gpt-",
    "anthropic",
    "claude",
    "deepmind",
    "gemini",
    "nvidia",
    "blackwell",
    "rubin",
    "h200",
    "b200",
    "gb200",
    "cuda",
    "deepseek",
    "kimi",
    "moonshot",
    "meta ai",
    "llama",
    "foundation model",
    "reasoning model",
    "datacenter",
    "data center",
    "ai chip",
    "gpu",
)

EXCLUDED_DOMAIN_KEYWORDS: tuple[str, ...] = (
    "휴머노이드",
    "로보틱스",
    "피지컬 ai",
    "physical ai",
    "humanoid",
    "robotics",
    "이족보행",
    "자율주행 로보택시",
    "임상시험",
    "병원 ai",
    "환자 진단",
    "의료기기",
    "임상 ai",
    "hospital ai",
    "clinical trial",
    "웨트랩",
    "wet lab",
    "wet-lab",
    "신약 개발",
    "유전체",
    "단백질 구조 예측",
    "genomics",
    "drug discovery",
)

BANNED_SLOP_PHRASES: tuple[str, ...] = (
    "혁명적",
    "게임 체인저",
    "충격적",
    "압도적",
    "기적",
    "반드시 주목해야",
    "세상을 바꿀",
)


class AiNewsItem(BaseModel):
    """Validated 1-card-1-news frontier AI lab item emitted by Gemini."""

    item_id: str = Field(..., pattern=r"^[A-Z0-9-]{6,64}$")
    story_key: str = Field(..., pattern=r"^[A-Z0-9-]{4,48}$")
    lab: AllowedLab
    topic: str = Field(..., min_length=2, max_length=32)
    title: str = Field(..., min_length=8, max_length=140)
    published_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    summary: str = Field(..., min_length=30, max_length=420)
    detail_body: str = Field(..., min_length=40, max_length=900)
    metrics: list[str] = Field(..., min_length=1, max_length=4)
    takeaway: str = Field(..., min_length=12, max_length=220)
    source_name: str = Field(..., min_length=2, max_length=60)
    source_title: str = Field(..., min_length=4, max_length=180)
    source_url: str = Field(..., min_length=12, max_length=400)
    is_material_followup: bool = False
    followup_type: Literal["출시", "가격 변경", "규제", "해당 없음"] = "해당 없음"
    is_frontier_infra_scope: bool = True

    @field_validator("source_url")
    @classmethod
    def validate_source_url(cls, value: str) -> str:
        """Validate source URL is HTTPS and belongs to an allowed lab/media domain."""
        cleaned = value.strip()
        if not cleaned.startswith(("https://", "http://")):
            raise ValueError("source_url must start with https:// or http://")
        host = urlparse(cleaned).netloc.lower()
        if not any(host == dom or host.endswith(f".{dom}") for dom in ALLOWED_SOURCE_DOMAINS):
            raise ValueError(f"Unsupported AI news source domain: {host}")
        return cleaned


class AiNewsBatchResponse(BaseModel):
    """Top-level JSON container returned by Gemini."""

    items: list[AiNewsItem] = Field(default_factory=list, max_length=5)


def resolve_model_chain() -> list[str]:
    """Read deduplicated 3-tier Gemini model fallback chain from env vars."""
    raw_models = [
        os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL,
        os.getenv("GEMINI_FALLBACK_MODEL", DEFAULT_FALLBACK_MODEL).strip()
        or DEFAULT_FALLBACK_MODEL,
        os.getenv("GEMINI_FINAL_FALLBACK_MODEL", DEFAULT_FINAL_FALLBACK_MODEL).strip()
        or DEFAULT_FINAL_FALLBACK_MODEL,
    ]
    chain: list[str] = []
    for model_name in raw_models:
        if model_name not in chain:
            chain.append(model_name)
    return chain


def parse_rss_pubdate(raw_date: str | None) -> datetime | None:
    """Parse RFC 2822 or ISO RSS timestamp into UTC datetime."""
    if not raw_date:
        return None
    cleaned = raw_date.strip()
    try:
        dt = parsedate_to_datetime(cleaned)
        return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        pass
    try:
        dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def is_frontier_candidate_text(text: str) -> bool:
    """Verify RSS candidate matches frontier labs/infra and excludes banned fields."""
    lowered = text.lower()
    if any(banned in lowered for banned in EXCLUDED_DOMAIN_KEYWORDS):
        return False
    return any(keyword in lowered for keyword in FRONTIER_LAB_KEYWORDS)


def collect_ai_news_candidates(
    lookback_days: int,
    reported_map: dict[str, Any],
    seen_urls: dict[str, Any],
) -> list[dict[str, str]]:
    """Pre-check public RSS feeds for unseen frontier AI candidates before calling Gemini."""
    feeds = [
        ("OpenAI Blog", "https://openai.com/news/rss.xml"),
        ("Google DeepMind", "https://deepmind.google/blog/rss.xml"),
        ("Nvidia Blog", "https://blogs.nvidia.com/feed/"),
        ("TechCrunch", "https://techcrunch.com/category/artificial-intelligence/feed/"),
        ("The Verge", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"),
        ("VentureBeat", "https://venturebeat.com/category/ai/feed/"),
        ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/technology-lab"),
    ]
    reported_source_urls = {
        str(entry.get("source_url", "")).strip()
        for entry in reported_map.values()
        if isinstance(entry, dict)
    }
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=lookback_days)
    candidates: list[dict[str, str]] = []
    batch_urls: set[str] = set()

    for source_label, feed_url in feeds:
        try:
            resp = requests.get(
                feed_url,
                headers={"User-Agent": "SentryRadarBot/1.0 (+https://sentryradar.github.io/)"},
                timeout=10,
            )
            if not resp.ok:
                continue
            root = ET.fromstring(resp.text)
            for item_el in root.findall(".//item")[:8]:
                title_el = item_el.find("title")
                link_el = item_el.find("link")
                pub_el = item_el.find("pubDate")
                desc_el = item_el.find("description")
                title = title_el.text.strip() if title_el is not None and title_el.text else ""
                link = link_el.text.strip() if link_el is not None and link_el.text else ""
                if not title or not link or link in batch_urls:
                    continue
                if link in reported_source_urls or link in seen_urls:
                    continue
                pub_dt = parse_rss_pubdate(pub_el.text if pub_el is not None else None)
                if pub_dt is not None and pub_dt < cutoff_dt:
                    continue
                desc = desc_el.text.strip() if desc_el is not None and desc_el.text else ""
                clean_desc = re.sub(r"<[^>]+>", " ", desc)[:320].strip()
                if not is_frontier_candidate_text(f"{title} {clean_desc}"):
                    continue
                batch_urls.add(link)
                pub_iso = (
                    pub_dt.strftime("%Y-%m-%d")
                    if pub_dt is not None
                    else datetime.now(timezone.utc).strftime("%Y-%m-%d")
                )
                candidates.append(
                    {
                        "source_name": source_label,
                        "title": title,
                        "url": link,
                        "published_date": pub_iso,
                        "snippet": clean_desc,
                    }
                )
        except (requests.RequestException, ET.ParseError):
            continue

    return candidates


def build_prompt(
    lookback_days: int,
    active_story_keys: list[str],
    candidates: list[dict[str, str]],
) -> str:
    """Build deterministic prompt grounded solely on pre-filtered RSS candidates."""
    today_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cutoff_date = (datetime.now(timezone.utc) - timedelta(days=lookback_days)).strftime(
        "%Y-%m-%d"
    )
    active_keys_text = ", ".join(active_story_keys) if active_story_keys else "없음"
    candidates_json = json.dumps(candidates[:15], ensure_ascii=False, indent=2)
    return (
        f"오늘 날짜(UTC): {today_utc}. 탐색 대상 기간: {cutoff_date} ~ {today_utc}.\n\n"
        "포함 범위 (오직 아래 프론티어 랩 및 컴퓨트 인프라 주제만 수집):\n"
        "- 대상 조직: OpenAI, Anthropic, Google DeepMind(범용 LLM/LMM), Nvidia(컴퓨트 GPU·네트워킹·데이터센터 인프라), "
        "DeepSeek, Kimi, Meta AI\n"
        "- 대상 주제: 파운데이션 모델, 추론 모델, 에이전트 프레임워크/API, 모델 가격 및 컨텍스트 변경, GPU/HBM/네트워킹/데이터센터 인프라, 프론티어 AI 규제\n\n"
        "엄격한 제외 범위 (하나라도 해당하면 절대 포함하지 말 것):\n"
        "- 피지컬 AI / 로보틱스 / 휴머노이드 / 자율주행 하드웨어\n"
        "- 임상·병원 헬스케어 AI / 의료 진단 / 환자 치료\n"
        "- 웨트랩(바이오·신약·유전체·단백질 연구)\n\n"
        "출처 및 작성 규칙 (Google Search 그라운딩 미사용):\n"
        "1. 아래 사전 수집된 RSS 후보 목록에 있는 URL과 사실만 바탕으로 작성하고, 후보에 없는 수치나 URL을 지어내지 마십시오.\n"
        "2. 1카드 = 1뉴스 원칙: 서로 다른 기업이나 별개 보고서를 하나의 항목으로 절대 병합하지 마십시오.\n"
        "3. 모든 항목에 metrics(정량 수치 칩 1~4개, 근거 수치가 제목/요약에 없으면 범위·모델 세대 등 확인된 팩트 칩)와 1줄 테크 시사점(takeaway)을 포함하십시오.\n"
        "4. 문체는 객관적이고 차분한 ~합니다/~입니다 체로 고정하며 과장·추측 표현을 금지합니다.\n"
        f"5. 최근 14일 내 이미 다룬 story_key 목록: [{active_keys_text}]. "
        "동일 사안의 단순 재보도는 제외하고, 출시·가격 변경·규제 등 실질적 신규 사실이 있을 때만 "
        "is_material_followup=true, followup_type=('출시'|'가격 변경'|'규제')로 작성하십시오.\n"
        "6. 기준에 부합하는 신규 프론티어 AI 소식이 없으면 items를 빈 배열 []로 반환하십시오.\n\n"
        f"사전 수집된 RSS 후보 목록:\n{candidates_json}\n"
    )


def extract_json_text(interaction: Any) -> str:
    """Extract JSON response text safely from Gemini Interactions API response."""
    direct = getattr(interaction, "output_text", None)
    if isinstance(direct, str) and direct.strip():
        raw = direct.strip()
    else:
        chunks: list[str] = []
        for output in getattr(interaction, "outputs", []) or []:
            text = getattr(output, "text", None)
            if isinstance(text, str) and text.strip():
                chunks.append(text.strip())
        raw = "\n".join(chunks).strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.DOTALL).strip()
    return raw


def is_retryable_api_error(exc: Exception) -> bool:
    """Detect HTTP 429, 503 service unavailable, timeouts, or transient overload errors."""
    msg = str(exc).lower()
    markers = (
        "429",
        "503",
        "resource_exhausted",
        "rate limit",
        "quota",
        "service_unavailable",
        "high demand",
        "unavailable",
        "overloaded",
        "timeout",
        "timed out",
    )
    return any(marker in msg for marker in markers)


def is_rate_limit_error(exc: Exception) -> bool:
    """Detect HTTP 429 / quota limit specifically to allow short same-model retry."""
    msg = str(exc).lower()
    return any(m in msg for m in ("429", "resource_exhausted", "rate limit", "quota"))


@contextmanager
def _wall_clock_timeout(seconds: int) -> Iterator[None]:
    """Enforce a hard POSIX wall-clock cap around SDK calls with internal retries."""
    if not hasattr(signal, "SIGALRM"):
        yield
        return

    def _raise_timeout(_signum: int, _frame: Any) -> None:
        raise TimeoutError(f"Gemini call exceeded {seconds}s wall-clock timeout")

    prev_handler = signal.signal(signal.SIGALRM, _raise_timeout)
    signal.alarm(seconds)
    try:
        yield
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, prev_handler)


def call_gemini_with_retry_and_fallback(
    client: Any,
    system_instruction: str,
    prompt: str,
    schema: dict[str, Any],
) -> str:
    """Call Gemini models with 75s wall-clock cap, fast 429 retry, and 3-tier fallback."""
    model_chain = resolve_model_chain()
    last_error: Exception | None = None

    for tier_idx, model_name in enumerate(model_chain):
        max_attempts = 2
        for attempt in range(1, max_attempts + 1):
            print(
                f"[Gemini] Requesting {model_name} (attempt {attempt}/{max_attempts})...",
                flush=True,
            )
            try:
                with _wall_clock_timeout(75):
                    interaction = client.interactions.create(
                        model=model_name,
                        system_instruction=system_instruction,
                        input=prompt,
                        response_format={
                            "type": "text",
                            "mime_type": "application/json",
                            "schema": schema,
                        },
                        store=False,
                        timeout=45.0,
                    )
                return extract_json_text(interaction)
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                if not is_retryable_api_error(exc):
                    raise
                if is_rate_limit_error(exc) and attempt < max_attempts:
                    wait_sec = 3.0 + random.uniform(0.0, 0.5)
                    print(
                        f"[Retry] {model_name} hit 429/quota; waiting {wait_sec:.2f}s",
                        flush=True,
                    )
                    time.sleep(wait_sec)
                    continue
                if tier_idx + 1 < len(model_chain):
                    next_model = model_chain[tier_idx + 1]
                    print(
                        f"[Fallback] {model_name} unavailable/timed out; "
                        f"switching immediately to {next_model}",
                        flush=True,
                    )
                break

    if last_error is not None:
        raise last_error
    return ""


def parse_iso_date(date_text: str) -> datetime | None:
    """Parse YYYY-MM-DD or ISO-8601 timestamp cleanly into UTC datetime."""
    if not date_text:
        return None
    try:
        cleaned = date_text.strip()
        if len(cleaned) == 10:
            return datetime.strptime(cleaned, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def prune_expired_reports(
    reported_map: dict[str, Any],
    now_utc: datetime,
    ttl_days: int = RETENTION_DAYS,
) -> dict[str, Any]:
    """Automatically remove tracking entries older than 14 days."""
    cutoff = now_utc - timedelta(days=ttl_days)
    kept: dict[str, Any] = {}
    removed = 0
    for key, entry in reported_map.items():
        if isinstance(entry, dict):
            ts = parse_iso_date(str(entry.get("recorded_at") or entry.get("published_date") or ""))
        elif isinstance(entry, str):
            ts = parse_iso_date(entry)
        else:
            ts = None
        if ts is None or ts >= cutoff:
            kept[key] = entry
        else:
            removed += 1
    if removed > 0:
        print(f"[PRUNE] Removed {removed} AI news record(s) older than {ttl_days} days.")
    return kept


def is_clean_ai_news_item(item: AiNewsItem) -> bool:
    """Enforce frontier scope, exclude robotics/healthcare/wet-lab, and guard tone."""
    if not item.is_frontier_infra_scope:
        return False
    combined = " ".join(
        [
            item.title,
            item.topic,
            item.summary,
            item.detail_body,
            item.takeaway,
        ]
    ).lower()
    if any(keyword in combined for keyword in EXCLUDED_DOMAIN_KEYWORDS):
        return False
    if any(phrase in combined for phrase in BANNED_SLOP_PHRASES):
        return False
    return True


def slugify_news(item: AiNewsItem) -> str:
    """Create a deterministic post slug from published_date and item_id."""
    date_part = item.published_date.replace("-", "")
    cleaned_id = re.sub(r"[^a-z0-9-]+", "-", item.item_id.lower()).strip("-")
    if cleaned_id.startswith(date_part):
        return cleaned_id
    return f"{date_part}-{cleaned_id}"


def render_ai_news_post_html(item: AiNewsItem, slug: str, is_followup: bool) -> str:
    """Inject validated AI news fields into the locked HTML template."""
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    display_title = item.title
    if is_followup and not display_title.startswith("[후속]"):
        display_title = f"[후속] {display_title}"

    followup_badge = '<span class="badge badge--followup">[후속]</span>' if is_followup else ""
    metric_chips = "\n          ".join(
        f'<span class="chip">{html.escape(metric)}</span>' for metric in item.metrics
    )
    canonical_url = f"{BASE_URL}/posts/{slug}.html"

    replacements = {
        "{{TITLE}}": html.escape(display_title),
        "{{META_DESCRIPTION}}": html.escape(item.summary),
        "{{CANONICAL_URL}}": html.escape(canonical_url, quote=True),
        "{{LAB}}": html.escape(item.lab),
        "{{TOPIC}}": html.escape(item.topic),
        "{{FOLLOWUP_BADGE}}": followup_badge,
        "{{PUBLISHED_DATE}}": html.escape(item.published_date),
        "{{SOURCE_NAME}}": html.escape(item.source_name),
        "{{SOURCE_TITLE}}": html.escape(item.source_title),
        "{{SOURCE_URL}}": html.escape(item.source_url, quote=True),
        "{{METRIC_CHIPS}}": metric_chips,
        "{{SUMMARY}}": html.escape(item.summary),
        "{{DETAIL_BODY}}": html.escape(item.detail_body),
        "{{TAKEAWAY}}": html.escape(item.takeaway),
    }
    output = template
    for placeholder, value in replacements.items():
        output = output.replace(placeholder, value)
    return output


def load_reported() -> dict[str, Any]:
    """Load 14-day rolling duplicate tracking registry."""
    if not REPORTED_PATH.exists():
        return {"reported": {}, "seen_urls": {}}
    data = json.loads(REPORTED_PATH.read_text(encoding="utf-8"))
    data.setdefault("reported", {})
    data.setdefault("seen_urls", {})
    return data


def load_news_index() -> dict[str, Any]:
    """Load structured AI news archive index JSON."""
    if not INDEX_DATA_PATH.exists():
        return {"items": []}
    return json.loads(INDEX_DATA_PATH.read_text(encoding="utf-8"))


def strip_schema_constraints(node: Any) -> Any:
    """Recursively remove regex and length constraints to keep Gemini schemas compact."""
    if isinstance(node, dict):
        excluded = {"pattern", "minLength", "maxLength", "minItems", "maxItems"}
        return {
            key: strip_schema_constraints(value)
            for key, value in node.items()
            if key not in excluded
        }
    if isinstance(node, list):
        return [strip_schema_constraints(item) for item in node]
    return node


def request_gemini_ai_news(
    lookback_days: int,
    active_story_keys: list[str],
    candidates: list[dict[str, str]],
) -> list[AiNewsItem]:
    """Call Gemini without Google Search grounding using pre-filtered RSS candidates."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set.")

    from google import genai  # pylint: disable=import-outside-toplevel

    client = genai.Client(api_key=api_key)
    system_instruction = (
        "당신은 프론티어 AI 연구소와 컴퓨트 인프라 소식만 엄선하는 객관적 테크 리서치 에디터입니다. "
        "모든 문장은 사실 중심의 ~합니다/~입니다 체로 작성하고, 1카드 1뉴스 원칙을 반드시 지키십시오."
    )
    raw_json = call_gemini_with_retry_and_fallback(
        client=client,
        system_instruction=system_instruction,
        prompt=build_prompt(lookback_days, active_story_keys, candidates),
        schema=strip_schema_constraints(AiNewsBatchResponse.model_json_schema()),
    )
    if not raw_json:
        return []
    payload = json.loads(raw_json)
    raw_items = payload.get("items", []) if isinstance(payload, dict) else []
    if not isinstance(raw_items, list):
        return []

    validated_items: list[AiNewsItem] = []
    for raw_item in raw_items:
        try:
            validated_items.append(AiNewsItem.model_validate(raw_item))
        except ValidationError as exc:
            print(f"[SKIP invalid schema item] {exc}")
    return validated_items[:5]


def fixture_ai_news_items() -> list[AiNewsItem]:
    """Provide deterministic fixture data for offline --dry-run-fixture tests."""
    return [
        AiNewsItem(
            item_id="ANTHROPIC-20261217-API-PROMPT-CACHE",
            story_key="ANTHROPIC-CLAUDE-API-PRICING",
            lab="Anthropic",
            topic="추론 · API 가격",
            title="Anthropic, 장기 컨텍스트 프롬프트 캐싱 비용 구조 개편 발표",
            published_date="2026-12-17",
            summary=(
                "Anthropic은 대규모 에이전트 워크플로우를 대상으로 프롬프트 캐시 읽기 단가를 "
                "기존 대비 최대 50% 인하하고 기본 캐시 유지 시간을 확장했습니다."
            ),
            detail_body=(
                "이번 업데이트는 장문 코드베이스 탐색과 다단계 도구 호출을 수행하는 에이전트 환경에서 "
                "반복 컨텍스트 전송 비용을 낮추는 데 초점을 맞추고 있습니다. 신규 요금제는 API v1 "
                "워크스페이스 전역에 순차 적용됩니다."
            ),
            metrics=["캐시 읽기 -50%", "200K 컨텍스트", "API v1 즉시 적용"],
            takeaway="다단계 코딩·리서치 에이전트의 반복 토큰 비용 부담을 완화하는 인프라 가격 조정입니다.",
            source_name="Anthropic 공식 블로그",
            source_title="Anthropic Prompt Caching Pricing Update",
            source_url="https://www.anthropic.com/news",
            is_material_followup=False,
            followup_type="해당 없음",
            is_frontier_infra_scope=True,
        )
    ]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse CLI arguments for the AI news draft generator."""
    parser = argparse.ArgumentParser(description="Generate SentryRadar frontier AI news drafts.")
    parser.add_argument(
        "--lookback-days",
        type=int,
        default=2,
        help="Number of recent days to search for frontier AI releases.",
    )
    parser.add_argument(
        "--dry-run-fixture",
        action="store_true",
        help="Run offline verification with deterministic fixture data.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Prune stale records, pre-check RSS feeds, call Gemini only if needed, emit HTML."""
    args = parse_args(argv)
    now_utc = datetime.now(timezone.utc)
    now_iso = now_utc.isoformat()

    reported_payload = load_reported()
    raw_reported: dict[str, Any] = reported_payload.get("reported", {})
    raw_seen_urls: dict[str, Any] = reported_payload.get("seen_urls", {})

    reported_map = prune_expired_reports(raw_reported, now_utc, ttl_days=RETENTION_DAYS)
    seen_urls = prune_expired_reports(raw_seen_urls, now_utc, ttl_days=RETENTION_DAYS)
    pruned_changed = (len(reported_map) != len(raw_reported)) or (
        len(seen_urls) != len(raw_seen_urls)
    )
    reported_payload["reported"] = reported_map
    reported_payload["seen_urls"] = seen_urls

    active_story_keys = sorted(
        {
            str(entry.get("story_key", ""))
            for entry in reported_map.values()
            if isinstance(entry, dict) and entry.get("story_key")
        }
    )

    if args.dry_run_fixture:
        candidates_to_record: list[dict[str, str]] = []
        candidates = fixture_ai_news_items()
    else:
        rss_candidates = collect_ai_news_candidates(
            args.lookback_days,
            reported_map,
            seen_urls,
        )
        if not rss_candidates:
            print("No new frontier AI news candidates detected; skipping Gemini API call.")
            return 0
        candidates_to_record = rss_candidates
        candidates = request_gemini_ai_news(
            args.lookback_days,
            active_story_keys,
            rss_candidates,
        )

    index_payload = load_news_index()
    index_items: list[dict[str, Any]] = index_payload.setdefault("items", [])
    existing_urls = {str(entry.get("url", "")) for entry in index_items}

    created_count = 0
    POSTS_DIR.mkdir(parents=True, exist_ok=True)

    for item in candidates:
        if item.item_id in reported_map:
            print(f"[SKIP duplicate item_id] {item.item_id}")
            continue
        if not is_clean_ai_news_item(item):
            print(f"[SKIP excluded/filtered] {item.item_id}")
            continue

        story_exists = item.story_key in active_story_keys
        is_followup = False
        if story_exists:
            if not item.is_material_followup or item.followup_type not in (
                "출시",
                "가격 변경",
                "규제",
            ):
                print(f"[SKIP re-report without material update] {item.story_key}")
                continue
            is_followup = True

        slug = slugify_news(item)
        rel_url = f"posts/{slug}.html"
        post_path = POSTS_DIR / f"{slug}.html"
        if rel_url in existing_urls or post_path.exists():
            print(f"[SKIP existing file] {rel_url}")
            continue

        display_title = item.title
        if is_followup and not display_title.startswith("[후속]"):
            display_title = f"[후속] {display_title}"

        rendered_html = render_ai_news_post_html(item, slug, is_followup=is_followup)
        post_path.write_text(rendered_html, encoding="utf-8")

        reported_map[item.item_id] = {
            "story_key": item.story_key,
            "lab": item.lab,
            "title": display_title,
            "published_date": item.published_date,
            "source_url": item.source_url,
            "url": rel_url,
            "recorded_at": now_iso,
        }
        active_story_keys.append(item.story_key)
        index_items.insert(
            0,
            {
                "title": display_title,
                "url": rel_url,
                "date": item.published_date,
                "lab": item.lab,
                "topic": item.topic,
                "summary": item.summary,
                "metrics": item.metrics,
                "takeaway": item.takeaway,
                "source_name": item.source_name,
                "source_url": item.source_url,
                "is_followup": is_followup,
            },
        )
        existing_urls.add(rel_url)
        created_count += 1
        print(f"[CREATED] {rel_url}")

    if created_count > 0:
        for cand in candidates_to_record:
            seen_urls[cand["url"]] = now_iso
        REPORTED_PATH.write_text(
            json.dumps(reported_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        INDEX_DATA_PATH.write_text(
            json.dumps(index_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    elif pruned_changed:
        print("Pruned expired entries; no new frontier AI news posts created.")
    else:
        print("No new frontier AI news posts created.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
