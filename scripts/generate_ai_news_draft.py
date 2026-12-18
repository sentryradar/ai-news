"""Automated Frontier AI Labs news generator with RSS/Atom pre-check and 429 fallback."""

from __future__ import annotations

import argparse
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
REPORTED_PATH = ROOT_DIR / "data" / "reported_ai_news.json"
INDEX_DATA_PATH = ROOT_DIR / "data" / "news_index.json"
TOPIC_TAGS_PATH = ROOT_DIR / "data" / "topic_tags.json"

DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen"
RETENTION_DAYS = 14
MAX_RUN_SECONDS = 780

ATOM_NS = "{http://www.w3.org/2005/Atom}"
HTTP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; SentryRadarBot/1.0; +https://sentryradar.github.io/)",
    "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
}

AllowedLab = Literal[
    "OpenAI",
    "Anthropic",
    "Google DeepMind",
    "Nvidia",
    "DeepSeek",
    "Moonshot AI",
    "Meta AI",
    "Perplexity",
    "SpaceXSI",
    "Microsoft AI",
    "Apple",
    "Amazon",
    "Mistral AI",
    "Alibaba",
]

ALLOWED_SOURCE_DOMAINS: tuple[str, ...] = (
    "openai.com",
    "anthropic.com",
    "claude.com",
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
    "engineering.fb.com",
    "perplexity.ai",
    "x.ai",
    "microsoft.com",
    "blogs.microsoft.com",
    "apple.com",
    "machinelearning.apple.com",
    "aboutamazon.com",
    "aws.amazon.com",
    "mistral.ai",
    "qwenlm.github.io",
    "alibabacloud.com",
    "github.blog",
    "aisi.gov.uk",
    "theguardian.com",
    "techcrunch.com",
    "theverge.com",
    "reuters.com",
    "bloomberg.com",
    "cnbc.com",
    "venturebeat.com",
    "arstechnica.com",
    "wired.com",
    "technologyreview.com",
    "yna.co.kr",
    "nhk.or.jp",
    "lemonde.fr",
    "36kr.com",
    "jiqizhixin.com",
    "qbitai.com",
)

NVIDIA_CHIP_EXCLUSION_KEYWORDS: tuple[str, ...] = (
    "blackwell",
    "rubin",
    "h200",
    "b200",
    "gb200",
    "h100",
    "wafer",
    "tsmc",
    "foundry",
    "hbm",
    "semiconductor",
    "반도체",
    "웨이퍼",
    "파운드리",
    "칩셋",
    "하드웨어 칩",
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
    "perplexity",
    "spacexsi",
    "xai",
    "grok",
    "grok 3",
    "grok 4",
    "microsoft ai",
    "copilot",
    "apple intelligence",
    "bedrock",
    "mistral",
    "qwen",
    "alibaba",
    "foundation model",
    "reasoning model",
    "datacenter",
    "data center",
    "ai ethics",
    "ai 윤리",
    "저작권",
    "편향성",
    "딥페이크",
    "人工智能",
    "大模型",
    "生成式ai",
    "人工知能",
    "生成ai",
    "intelligence artificielle",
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
    "affair",
    "scandal",
    "gossip",
    "찌라시",
    "미확인 루머",
    "열애설",
    "사생활",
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


def load_topic_tags() -> list[str]:
    """Load managed single-label topic dictionary."""
    if not TOPIC_TAGS_PATH.exists():
        return ["모델 출시", "추론", "에이전트", "멀티모달", "AI 규제", "안전성", "인프라", "검색", "개발 도구", "기업 도입", "오픈소스", "투자·파트너십"]
    try:
        data = json.loads(TOPIC_TAGS_PATH.read_text(encoding="utf-8"))
        tags = data.get("tags", [])
        return [str(t).strip() for t in tags if str(t).strip()]
    except (OSError, json.JSONDecodeError):
        return []


def normalize_single_topic(raw_topic: str, known_tags: list[str]) -> str:
    """Normalize slash-combined or verbose topics into a clean single tag."""
    cleaned = str(raw_topic or "").strip()
    if "/" in cleaned:
        cleaned = cleaned.split("/", 1)[0].strip()
    lowered = cleaned.lower()
    mapping = (
        (("윤리", "저작권", "편향", "딥페이크", "ethics", "copyright", "bias"), "AI 윤리"),
        (("규제", "정책", "법안", "안전"), "AI 규제" if "규제" in lowered or "법" in lowered else "안전성"),
        (("에이전트", "어시스턴트", "agent"), "에이전트"),
        (("추론", "reasoning"), "추론"),
        (("멀티모달", "음성", "비디오", "이미지", "voice"), "멀티모달"),
        (("검색", "search"), "검색"),
        (("코딩", "개발", "api", "copilot", "sdk"), "개발 도구"),
        (("인프라", "데이터센터", "클라우드", "gpu", "hbm"), "인프라"),
        (("오픈소스", "오픈웨이트", "open"), "오픈소스"),
        (("투자", "파트너십", "리셀러", "계약"), "투자·파트너십"),
        (("기업", "엔터프라이즈"), "기업 도입"),
        (("모델", "출시", "파운데이션"), "모델 출시"),
    )
    if cleaned in known_tags:
        return cleaned
    for keywords, target in mapping:
        if any(k in lowered for k in keywords):
            return target
    if cleaned and len(cleaned) <= 24:
        if cleaned not in known_tags:
            known_tags.append(cleaned)
        return cleaned
    return "모델 출시"


class AiNewsItem(BaseModel):
    """Validated compressed card-first frontier AI lab item emitted by Gemini."""

    item_id: str = Field(..., pattern=r"^[A-Z0-9-]{6,64}$")
    story_key: str = Field(..., pattern=r"^[A-Z0-9-]{4,48}$")
    lab: AllowedLab
    source_type: Literal["공식", "뉴스"] = "공식"
    topic: str = Field(..., min_length=2, max_length=32)
    title: str = Field(..., min_length=8, max_length=140)
    published_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    summary: str = Field(..., min_length=120, max_length=520)
    takeaway: str = Field(..., min_length=12, max_length=220)
    source_name: str = Field(..., min_length=2, max_length=60)
    source_url: str = Field(..., min_length=12, max_length=400)
    is_material_followup: bool = False
    followup_type: Literal["출시", "가격 변경", "규제", "해당 없음"] = "해당 없음"
    is_frontier_infra_scope: bool = True

    @field_validator("item_id", mode="before")
    @classmethod
    def normalize_item_id(cls, value: Any) -> str:
        """Normalize item_id to uppercase alphanumeric hyphen slug."""
        cleaned = re.sub(r"[^A-Z0-9-]+", "-", str(value).strip().upper()).strip("-")
        return cleaned[:64].strip("-")

    @field_validator("story_key", mode="before")
    @classmethod
    def normalize_story_key(cls, value: Any) -> str:
        """Normalize story_key to uppercase alphanumeric hyphen slug."""
        cleaned = re.sub(r"[^A-Z0-9-]+", "-", str(value).strip().upper()).strip("-")
        return cleaned[:48].strip("-")

    @field_validator("source_url")
    @classmethod
    def validate_source_url(cls, value: str) -> str:
        """Validate source URL is HTTPS/HTTP and belongs to an allowed lab/media domain."""
        cleaned = value.strip()
        if not cleaned.startswith(("https://", "http://")):
            raise ValueError("source_url must start with https:// or http://")
        host = urlparse(cleaned).netloc.lower()
        if not any(host == dom or host.endswith(f".{dom}") for dom in ALLOWED_SOURCE_DOMAINS):
            raise ValueError(f"Unsupported AI news source domain: {host}")
        return cleaned


class AiNewsBatchResponse(BaseModel):
    """Top-level JSON container returned by Gemini."""

    items: list[AiNewsItem] = Field(default_factory=list, max_length=8)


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


def resolve_model_chain() -> list[str]:
    """Use only the primary Hydrogen model without downgrading quality."""
    model_name = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    return [model_name]


def parse_rss_pubdate(raw_date: str | None) -> datetime | None:
    """Parse RFC 2822 or ISO RSS/Atom timestamp into UTC datetime."""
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
    """Verify RSS/Atom candidate matches frontier labs/infra and excludes banned fields."""
    lowered = text.lower()
    if any(banned in lowered for banned in EXCLUDED_DOMAIN_KEYWORDS):
        return False
    return any(keyword in lowered for keyword in FRONTIER_LAB_KEYWORDS)


def _extract_feed_entries(root: ET.Element) -> list[tuple[str, str, str | None, str]]:
    """Extract normalized (title, link, raw_date, desc) tuples from RSS or Atom XML."""
    records: list[tuple[str, str, str | None, str]] = []
    rss_items = root.findall(".//item")
    if rss_items:
        for item_el in rss_items[:60]:
            title_el = item_el.find("title")
            link_el = item_el.find("link")
            pub_el = item_el.find("pubDate")
            desc_el = item_el.find("description")
            title = title_el.text.strip() if title_el is not None and title_el.text else ""
            link = link_el.text.strip() if link_el is not None and link_el.text else ""
            raw_date = pub_el.text if pub_el is not None else None
            desc = desc_el.text.strip() if desc_el is not None and desc_el.text else ""
            records.append((title, link, raw_date, desc))
        return records

    for entry_el in root.findall(f".//{ATOM_NS}entry")[:60]:
        title_el = entry_el.find(f"{ATOM_NS}title")
        pub_el = entry_el.find(f"{ATOM_NS}published")
        if pub_el is None:
            pub_el = entry_el.find(f"{ATOM_NS}updated")
        summary_el = entry_el.find(f"{ATOM_NS}summary")
        if summary_el is None:
            summary_el = entry_el.find(f"{ATOM_NS}content")
        link = ""
        for link_el in entry_el.findall(f"{ATOM_NS}link"):
            rel = (link_el.get("rel") or "alternate").lower()
            href = (link_el.get("href") or "").strip()
            if href and rel == "alternate":
                link = href
                break
            if href and not link:
                link = href
        title = title_el.text.strip() if title_el is not None and title_el.text else ""
        raw_date = pub_el.text if pub_el is not None else None
        desc = summary_el.text.strip() if summary_el is not None and summary_el.text else ""
        records.append((title, link, raw_date, desc))
    return records


def _month_bounds(target_month: str) -> tuple[str, str]:
    """Return inclusive start YYYY-MM-DD and exclusive next-month YYYY-MM-DD."""
    year, month = map(int, target_month.split("-"))
    start = f"{year:04d}-{month:02d}-01"
    if month == 12:
        end = f"{year + 1:04d}-01-01"
    else:
        end = f"{year:04d}-{month + 1:02d}-01"
    return start, end


def collect_ai_news_candidates(
    lookback_days: int,
    reported_map: dict[str, Any],
    seen_urls: dict[str, Any],
    target_month: str = "",
) -> list[dict[str, str]]:
    """Pre-check public RSS and Atom feeds for unseen frontier AI candidates."""
    if target_month:
        import urllib.parse
        start_str, end_str = _month_bounds(target_month)
        queries = [
            ("Google News Labs Backfill", f"(OpenAI OR Anthropic OR DeepMind OR Gemini OR Claude OR GPT OR DeepSeek OR Kimi OR Grok OR Mistral OR Qwen OR Perplexity) after:{start_str} before:{end_str}", "hl=en-US&gl=US&ceid=US:en"),
            ("Google News AI KR Backfill", f"(OpenAI OR 앤트로픽 OR 딥마인드 OR 제미나이 OR 클로드 OR 딥시크 OR AI 윤리 OR AI 규제) (site:yna.co.kr OR site:zdnet.co.kr OR site:etnews.com) after:{start_str} before:{end_str}", "hl=ko&gl=KR&ceid=KR:ko"),
            ("Google News AI CN Backfill", f"(DeepSeek OR Kimi OR Qwen OR 通义千问) (site:jiqizhixin.com OR site:qbitai.com OR site:36kr.com) after:{start_str} before:{end_str}", "hl=zh-CN&gl=CN&ceid=CN:zh-Hans"),
        ]
        feeds = [
            (lbl, f"https://news.google.com/rss/search?q={urllib.parse.quote(q)}&{loc}")
            for lbl, q, loc in queries
        ]
    else:
        feeds = [
        ("OpenAI Blog", "https://openai.com/news/rss.xml"),
        ("Google DeepMind", "https://deepmind.google/blog/rss.xml"),
        ("Google AI Blog", "https://blog.google/technology/ai/rss/"),
        ("Nvidia Blog", "https://blogs.nvidia.com/feed/"),
        ("Nvidia Newsroom", "https://nvidianews.nvidia.com/releases.xml"),
        ("Meta Newsroom", "https://about.fb.com/news/feed/"),
        ("Microsoft AI Blog", "https://blogs.microsoft.com/ai/feed/"),
        ("Apple ML Research", "https://machinelearning.apple.com/rss.xml"),
        ("AWS AI Blog", "https://aws.amazon.com/blogs/machine-learning/feed/"),
        ("GitHub Blog", "https://github.blog/feed/"),
        ("TechCrunch", "https://techcrunch.com/category/artificial-intelligence/feed/"),
        ("Google News Grok/SpaceXSI", "https://news.google.com/rss/search?q=Grok+AI+OR+SpaceXSI+when:7d&hl=en-US&gl=US&ceid=US:en"),
        ("The Verge", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"),
        ("Wired AI", "https://www.wired.com/feed/tag/ai/latest/rss"),
        ("MIT Technology Review", "https://www.technologyreview.com/feed/"),
        ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/technology-lab"),
        ("CNBC Tech", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910"),
        ("연합뉴스 IT/과학", "https://www.yna.co.kr/rss/science.xml"),
        ("NHK 과학·IT", "https://www3.nhk.or.jp/rss/news/cat3.xml"),
        ("Le Monde Tech", "https://www.lemonde.fr/technologies/rss_full.xml"),
        ("Google News China AI (zh-CN)", "https://news.google.com/rss/search?q=(DeepSeek+OR+Kimi+OR+%E9%80%9A%E4%B9%89%E5%8D%83%E9%97%AE+OR+Qwen+OR+Moonshot)+(site:jiqizhixin.com+OR+site:qbitai.com+OR+site:36kr.com+OR+site:reuters.com)&hl=zh-CN&gl=CN&ceid=CN:zh-Hans"),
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
        added_from_feed = 0
        try:
            resp = requests.get(feed_url, headers=HTTP_HEADERS, timeout=10)
            if not resp.ok:
                print(f"[Feed] {source_label}: HTTP {resp.status_code}", flush=True)
                continue
            root = ET.fromstring(resp.text)
            for title, link, raw_date, desc in _extract_feed_entries(root):
                if not title or not link or link in batch_urls:
                    continue
                if link in reported_source_urls or link in seen_urls:
                    continue
                pub_dt = parse_rss_pubdate(raw_date)
                if target_month:
                    if pub_dt is not None and not pub_dt.strftime("%Y-%m-%d").startswith(target_month):
                        continue
                elif pub_dt is not None and pub_dt < cutoff_dt:
                    continue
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
                added_from_feed += 1
            print(f"[Feed] {source_label}: {added_from_feed} unseen candidate(s)", flush=True)
        except (requests.RequestException, ET.ParseError) as exc:
            print(f"[Feed] {source_label}: skipped ({exc})", flush=True)
            continue

    candidates.sort(key=lambda item: item.get("published_date", ""), reverse=True)
    print(f"[Candidates] total={len(candidates)}", flush=True)
    return candidates


def build_prompt(
    lookback_days: int,
    active_story_keys: list[str],
    candidates: list[dict[str, str]],
) -> str:
    """Build deterministic prompt grounded solely on newest pre-filtered RSS/Atom candidates."""
    today_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cutoff_date = (datetime.now(timezone.utc) - timedelta(days=lookback_days)).strftime(
        "%Y-%m-%d"
    )
    active_keys_text = ", ".join(active_story_keys) if active_story_keys else "없음"
    candidates_json = json.dumps(candidates, ensure_ascii=False, indent=2)
    return (
        f"오늘 날짜(UTC): {today_utc}. 탐색 대상 기간: {cutoff_date} ~ {today_utc}.\n\n"
        "포함 범위 (오직 아래 프론티어 랩 및 컴퓨트 인프라 주제만 수집):\n"
        "- 대상 조직: OpenAI, Anthropic, Google DeepMind, Nvidia(AI 모델·소프트웨어·AI 플랫폼만), "
        "DeepSeek, Moonshot AI, Meta AI, Perplexity, xAI, Microsoft AI, Apple, Amazon, Mistral AI, Alibaba\n"
        "- 대상 주제: 파운데이션 모델, 추론 모델, 에이전트 프레임워크/API, 모델 가격 및 컨텍스트 변경, AI 검색·개발도구, AI 규제, AI 윤리(저작권·편향성·딥페이크·거버넌스)\n\n"
        "엄격한 제외 범위 (하나라도 해당하면 절대 포함하지 말 것):\n"
        "- Nvidia 반도체·GPU 칩·HBM·파운드리 등 하드웨어 칩 뉴스 (Nvidia는 오직 AI 모델·소프트웨어·AI 플랫폼 소식만 수록)\n"
        "- 피지컬 AI / 로보틱스 / 휴머노이드 / 자율주행 하드웨어\n"
        "- 임상·병원 헬스케어 AI / 의료 진단 / 환자 치료\n"
        "- 웨트랩(바이오·신약·유전체·단백질 연구)\n\n"
        "출처 및 카드 압축 작성 원칙 (Google Search 그라운딩 미사용):\n"
        "1. 아래 사전 수집된 후보 목록의 URL과 사실만 바탕으로 작성하고, 후보에 없는 수치나 URL을 지어내지 마십시오.\n"
        "2. 공신력 검증 및 source_type: 각 연구소 공식 블로그·뉴스룸 발표면 source_type='공식', 최상위 신뢰 테크·경제 언론사(TechCrunch, The Verge, Wired, MIT Technology Review, Reuters, Bloomberg, CNBC, Ars Technica) 기사면 source_type='뉴스'로 표기하십시오. 개인 사생활·열애설·미확인 루머(찌라시)는 절대 제외하십시오.\n"
        "3. 태그 규칙: topic에는 '/'로 여러 주제를 묶지 말고 반드시 단일 태그(예: '모델 출시', '추론', '에이전트', '멀티모달', 'AI 규제', 'AI 윤리', '안전성', '인프라', '검색', '개발 도구', '기업 도입', '오픈소스', '투자·파트너십') 1개만 작성하십시오.\n"
        "4. 요약 길이(2~5줄): summary는 PC 기준 최소 2줄~최대 5줄(120~520자, ~합니다/~입니다 체)로 배경·핵심 수치·기능을 충실히 요약하고, takeaway에 1줄 테크 시사점을 작성하십시오.\n"
        f"5. 최근 14일 내 이미 다룬 story_key 목록: [{active_keys_text}]. "
        "단순 재보도는 제외하고, 출시·가격 변경·규제 등 실질적 신규 사실이 있을 때만 "
        "is_material_followup=true, followup_type=('출시'|'가격 변경'|'규제')로 작성하십시오.\n"
        "6. 기준에 부합하는 신규 소식이 없으면 items를 빈 배열 []로 반환하십시오.\n\n"
        f"사전 수집된 최신 RSS/Atom 후보 목록:\n{candidates_json}\n"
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
    """Call Gemini Hydrogen with configurable timeouts and up to 5 progressive-backoff retries."""
    model_name = resolve_model_chain()[0]
    http_timeout = float(os.getenv("GEMINI_HTTP_TIMEOUT", "30") or "30")
    wall_timeout = int(os.getenv("GEMINI_WALL_TIMEOUT", "55") or "55")
    backoff_schedule = (15.0, 30.0, 45.0, 60.0)
    max_attempts = 5
    last_error: Exception | None = None

    for attempt in range(1, max_attempts + 1):
        print(
            f"[Gemini] Requesting {model_name} (attempt {attempt}/{max_attempts})...",
            flush=True,
        )
        try:
            with _wall_clock_timeout(wall_timeout):
                interaction = client.interactions.create(
                    model=model_name,
                    system_instruction=system_instruction,
                    input=prompt,
                    generation_config={
                        "thinking_level": "low",
                        "max_output_tokens": 8192,
                    },
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": schema,
                    },
                    store=False,
                    timeout=http_timeout,
                )
            return extract_json_text(interaction)
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            if not is_retryable_api_error(exc):
                raise
            if attempt < max_attempts:
                base_wait = backoff_schedule[min(attempt - 1, len(backoff_schedule) - 1)]
                wait_sec = base_wait + random.uniform(0.0, 3.0)
                print(
                    f"[Retry] {model_name} hit transient error "
                    f"({type(exc).__name__}: {str(exc)[:140]}); waiting {wait_sec:.1f}s",
                    flush=True,
                )
                time.sleep(wait_sec)
                continue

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
    """Automatically remove tracking entries older than ttl_days (14-day window)."""
    cutoff = now_utc - timedelta(days=ttl_days)
    kept: dict[str, Any] = {}
    for key, entry in reported_map.items():
        if isinstance(entry, dict):
            dt = parse_iso_date(str(entry.get("recorded_at") or entry.get("published_date") or ""))
        else:
            dt = parse_iso_date(str(entry))
        if dt is None or dt >= cutoff:
            kept[key] = entry
    return kept


def verify_live_source_url(url: str) -> bool:
    """Verify source_url is not a 404/410 or generic index/changelog redirect."""
    try:
        resp = requests.get(
            url,
            headers=HTTP_HEADERS,
            timeout=6,
            allow_redirects=True,
            stream=True,
        )
        if resp.status_code in (404, 410):
            return False
        final_path = urlparse(resp.url).path.rstrip("/").lower()
        if final_path in ("", "/changelog", "/news", "/blog", "/articles", "/press"):
            return False
        return True
    except requests.RequestException:
        return True


def is_clean_ai_news_item(item: AiNewsItem) -> bool:
    """Enforce frontier lab scope, exclude robotics/clinical/wet-lab, and reject hype slop."""
    if not item.is_frontier_infra_scope:
        return False
    combined = " ".join([item.title, item.topic, item.summary, item.takeaway])
    lowered = combined.lower()
    if any(banned in lowered for banned in EXCLUDED_DOMAIN_KEYWORDS):
        return False
    if item.lab == "Nvidia" and any(chip in lowered for chip in NVIDIA_CHIP_EXCLUSION_KEYWORDS):
        return False
    if any(slop in combined for slop in BANNED_SLOP_PHRASES):
        return False
    if not verify_live_source_url(item.source_url):
        print(f"[SKIP dead/generic URL] {item.source_url}", flush=True)
        return False
    return True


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


def request_gemini_ai_news(
    lookback_days: int,
    active_story_keys: list[str],
    candidates: list[dict[str, str]],
    backfill_mode: bool = False,
) -> list[AiNewsItem]:
    """Call Gemini in 8-item micro-batches without Search grounding."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set.")

    from google import genai  # pylint: disable=import-outside-toplevel

    client = genai.Client(api_key=api_key)
    system_instruction = (
        "당신은 프론티어 AI 연구소와 컴퓨트 인프라 소식만 엄선해 카드 한 장으로 압축하는 중립적 리서치 에디터입니다. "
        "모든 문장은 사실 중심의 ~합니다/~입니다 체로 작성하고, 1카드 1뉴스 원칙을 반드시 지키십시오."
    )
    schema = strip_schema_constraints(AiNewsBatchResponse.model_json_schema())
    validated_items: list[AiNewsItem] = []
    batch_size = 8
    total_chunks = (len(candidates) + batch_size - 1) // batch_size
    run_start = time.monotonic()
    budget_sec = 1320 if backfill_mode else MAX_RUN_SECONDS

    for chunk_idx in range(total_chunks):
        if time.monotonic() - run_start > budget_sec:
            print("[Budget] Time budget reached; saving items collected so far", flush=True)
            break
        chunk = candidates[chunk_idx * batch_size : (chunk_idx + 1) * batch_size]
        print(
            f"[Batch] AI news chunk {chunk_idx + 1}/{total_chunks} ({len(chunk)} candidates)",
            flush=True,
        )
        try:
            raw_json = call_gemini_with_retry_and_fallback(
                client=client,
                system_instruction=system_instruction,
                prompt=build_prompt(lookback_days, active_story_keys, chunk),
                schema=schema,
            )
        except Exception as exc:  # noqa: BLE001
            if is_retryable_api_error(exc):
                print(
                    f"[PartialSave] AI news chunk {chunk_idx + 1}/{total_chunks} "
                    f"exhausted 5 retries ({type(exc).__name__}); skipping chunk and keeping prior results.",
                    flush=True,
                )
                continue
            raise
        if not raw_json:
            continue
        payload = json.loads(raw_json)
        raw_items = payload.get("items", []) if isinstance(payload, dict) else []
        if not isinstance(raw_items, list):
            continue
        for raw_item in raw_items:
            try:
                validated_items.append(AiNewsItem.model_validate(raw_item))
            except ValidationError as exc:
                print(f"[SKIP invalid schema item] {exc}", flush=True)
    return validated_items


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
                "기존 대비 최대 50% 인하하고 기본 캐시 유지 시간을 확장했습니다. "
                "신규 요금제는 API v1 워크스페이스 전역에 순차 적용됩니다."
            ),
            takeaway="다단계 코딩·리서치 에이전트의 반복 토큰 비용 부담을 완화하는 인프라 가격 조정입니다.",
            source_name="Anthropic 공식 블로그",
            source_url="https://www.anthropic.com/news",
            is_material_followup=False,
            followup_type="해당 없음",
            is_frontier_infra_scope=True,
        )
    ]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse CLI arguments for the AI news draft generator."""
    parser = argparse.ArgumentParser(description="Generate SentryRadar card-first frontier AI news.")
    parser.add_argument(
        "--lookback-days",
        type=int,
        default=2,
        help="Number of recent days to search for frontier AI releases.",
    )
    parser.add_argument(
        "--month",
        default="",
        help="Optional target YYYY-MM month for historical backfill.",
    )
    parser.add_argument(
        "--backfill-mode",
        action="store_true",
        help="Enable extended 22m time budget and non-fatal partial-save retries.",
    )
    parser.add_argument(
        "--dry-run-fixture",
        action="store_true",
        help="Run offline verification with deterministic fixture data.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Prune stale records, pre-check feeds, call Gemini only if needed, update news_index.json."""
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
            target_month=args.month.strip(),
        )
        if not rss_candidates:
            print("No new frontier AI news candidates detected; skipping Gemini API call.")
            return 0
        candidates_to_record = rss_candidates
        candidates = request_gemini_ai_news(
            args.lookback_days,
            active_story_keys,
            rss_candidates,
            backfill_mode=args.backfill_mode,
        )

    index_payload = load_news_index()
    index_items: list[dict[str, Any]] = index_payload.setdefault("items", [])
    existing_ids = {str(entry.get("id", "")) for entry in index_items}
    existing_source_urls = {str(entry.get("source_url", "")) for entry in index_items}

    known_tags = load_topic_tags()
    tags_before = list(known_tags)
    created_count = 0
    for item in candidates:
        if item.item_id in reported_map or item.item_id in existing_ids:
            print(f"[SKIP duplicate item_id] {item.item_id}")
            continue
        if item.source_url in existing_source_urls:
            print(f"[SKIP duplicate source_url] {item.source_url}")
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

        display_title = item.title
        if is_followup and not display_title.startswith("[후속]"):
            display_title = f"[후속] {display_title}"

        clean_topic = normalize_single_topic(item.topic, known_tags)

        reported_map[item.item_id] = {
            "story_key": item.story_key,
            "lab": item.lab,
            "title": display_title,
            "published_date": item.published_date,
            "source_url": item.source_url,
            "recorded_at": now_iso,
        }
        active_story_keys.append(item.story_key)
        index_items.insert(
            0,
            {
                "id": item.item_id,
                "title": display_title,
                "date": item.published_date,
                "lab": item.lab,
                "source_type": item.source_type,
                "topic": clean_topic,
                "summary": item.summary,
                "takeaway": item.takeaway,
                "source_name": item.source_name,
                "source_url": item.source_url,
                "is_followup": is_followup,
            },
        )
        existing_ids.add(item.item_id)
        existing_source_urls.add(item.source_url)
        seen_urls[item.source_url] = now_iso
        created_count += 1
        print(f"[CREATED] {item.item_id} ({item.lab})")

    if known_tags != tags_before:
        TOPIC_TAGS_PATH.write_text(
            json.dumps({"tags": known_tags}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    if created_count > 0:
        REPORTED_PATH.write_text(
            json.dumps(reported_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        INDEX_DATA_PATH.write_text(
            json.dumps(index_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    elif pruned_changed:
        REPORTED_PATH.write_text(
            json.dumps(reported_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print("Pruned expired entries; no new frontier AI news cards created.")
    else:
        print("No new frontier AI news cards created.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
