import logging
import time
from dataclasses import dataclass
from django.conf import settings

logger = logging.getLogger('ai_engine')

DEFAULT_AI_TIMEOUT_SECONDS = 20.0


@dataclass
class AIResult:
    text: str
    provider: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_ms: int = 0
    status: str = 'success'


class BaseAIProvider:
    name: str = 'base'
    default_model: str = ''
    pro_model: str = ''

    def is_configured(self) -> bool:
        raise NotImplementedError

    def generate(
        self,
        messages: list[dict],
        *,
        is_pro: bool = False,
        max_tokens: int = 800,
        temperature: float = 0.7,
        timeout: float = DEFAULT_AI_TIMEOUT_SECONDS,
    ) -> AIResult:
        raise NotImplementedError


class GeminiProvider(BaseAIProvider):
    name = 'gemini'
    default_model = 'gemini-3.8-flash'
    pro_model = 'gemini-3.8-flash'

    def is_configured(self) -> bool:
        return bool(getattr(settings, 'GEMINI_API_KEY', ''))

    def generate(self, messages, *, is_pro=False, max_tokens=800, temperature=0.7, timeout=DEFAULT_AI_TIMEOUT_SECONDS):
        model_name = self.pro_model if is_pro else self.default_model
        prompt_text = '\n\n'.join(f"{m['role'].capitalize()}: {m['content']}" for m in messages)
        start = time.perf_counter()

        try:
            from google import genai
            from google.genai import types
            http_opts = types.HttpOptions(timeout=max(1000, int(timeout * 1000)))
            client = genai.Client(api_key=settings.GEMINI_API_KEY, http_options=http_opts)
            resp = client.models.generate_content(model=model_name, contents=prompt_text)
            text = (resp.text or '').strip()
            usage = getattr(resp, 'usage_metadata', None)
            p_tok = int(getattr(usage, 'prompt_token_count', 0) or 0)
            c_tok = int(getattr(usage, 'candidates_token_count', 0) or 0)
        except ImportError:
            import google.generativeai as genai_legacy
            genai_legacy.configure(api_key=settings.GEMINI_API_KEY)
            legacy_model = 'gemini-pro' if not is_pro else 'gemini-1.5-pro'
            model = genai_legacy.GenerativeModel(legacy_model)
            resp = model.generate_content(prompt_text)
            text = (resp.text or '').strip()
            model_name = legacy_model
            p_tok = 0
            c_tok = 0

        if not text:
            raise RuntimeError('Gemini returned an empty response.')

        return AIResult(
            text=text,
            provider=self.name,
            model=model_name,
            prompt_tokens=p_tok,
            completion_tokens=c_tok,
            latency_ms=int((time.perf_counter() - start) * 1000),
        )


class GroqProvider(BaseAIProvider):
    name = 'groq'
    default_model = 'openai/gpt-oss-20b'
    pro_model = 'openai/gpt-oss-120b'

    def is_configured(self) -> bool:
        return bool(getattr(settings, 'GROQ_API_KEY', ''))

    def generate(self, messages, *, is_pro=False, max_tokens=800, temperature=0.7, timeout=DEFAULT_AI_TIMEOUT_SECONDS):
        from groq import Groq
        model_name = self.pro_model if is_pro else self.default_model
        start = time.perf_counter()
        client = Groq(api_key=settings.GROQ_API_KEY, timeout=timeout)
        response = client.chat.completions.create(
            model=model_name,
            messages=messages,
            max_tokens=max_tokens,
            temperature=temperature,
        )
        text = (response.choices[0].message.content or '').strip()
        if not text:
            raise RuntimeError('Groq returned an empty response.')

        usage = getattr(response, 'usage', None)
        return AIResult(
            text=text,
            provider=self.name,
            model=model_name,
            prompt_tokens=int(getattr(usage, 'prompt_tokens', 0) or 0),
            completion_tokens=int(getattr(usage, 'completion_tokens', 0) or 0),
            latency_ms=int((time.perf_counter() - start) * 1000),
        )


class OpenAIProvider(BaseAIProvider):
    name = 'openai'
    default_model = 'gpt-4o-mini'
    pro_model = 'gpt-4o'

    def is_configured(self) -> bool:
        return bool(getattr(settings, 'OPENAI_API_KEY', ''))

    def generate(self, messages, *, is_pro=False, max_tokens=800, temperature=0.7, timeout=DEFAULT_AI_TIMEOUT_SECONDS):
        from openai import OpenAI
        model_name = self.pro_model if is_pro else self.default_model
        start = time.perf_counter()
        client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=timeout)
        response = client.chat.completions.create(
            model=model_name,
            messages=messages,
            max_tokens=max_tokens,
            temperature=temperature,
        )
        text = (response.choices[0].message.content or '').strip()
        if not text:
            raise RuntimeError('OpenAI returned an empty response.')

        usage = getattr(response, 'usage', None)
        return AIResult(
            text=text,
            provider=self.name,
            model=model_name,
            prompt_tokens=int(getattr(usage, 'prompt_tokens', 0) or 0),
            completion_tokens=int(getattr(usage, 'completion_tokens', 0) or 0),
            latency_ms=int((time.perf_counter() - start) * 1000),
        )


DEFAULT_PROVIDERS: tuple[BaseAIProvider, ...] = (
    GeminiProvider(),
    GroqProvider(),
    OpenAIProvider(),
)


def execute_with_fallback(
    messages: list[dict],
    *,
    is_pro: bool = False,
    max_tokens: int = 800,
    temperature: float = 0.7,
    providers: tuple[BaseAIProvider, ...] = DEFAULT_PROVIDERS,
) -> AIResult | None:
    """
    Execute chat completion across configured providers in priority order
    (Gemini -> Groq -> OpenAI). Returns None if no providers are configured.
    Raises RuntimeError if all configured providers fail.
    """
    configured = [p for p in providers if p.is_configured()]
    if not configured:
        return None

    last_exc = None
    for idx, provider in enumerate(configured):
        try:
            result = provider.generate(
                messages,
                is_pro=is_pro,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if idx > 0:
                result.status = 'fallback'
            logger.info(
                'AI call succeeded provider=%s model=%s latency_ms=%s tokens=%s+%s status=%s',
                result.provider,
                result.model,
                result.latency_ms,
                result.prompt_tokens,
                result.completion_tokens,
                result.status,
            )
            return result
        except Exception as exc:
            last_exc = exc
            logger.warning(
                'AI provider %s failed (attempt %d/%d): %s',
                provider.name,
                idx + 1,
                len(configured),
                exc,
            )

    raise RuntimeError(f'All configured AI providers failed: {last_exc}') from last_exc
