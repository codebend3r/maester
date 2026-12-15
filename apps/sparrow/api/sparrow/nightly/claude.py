"""The two things the nightly job asks Claude: which library fits a title, and the report."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

import anthropic

DEFAULT_MODEL = "claude-sonnet-5-5"

# Asks with a system prompt and a user prompt, for at most so many tokens; the answer's text.
AskClaude = Callable[[str, str, int], Awaitable[str]]


def make_ask(api_key: str, model: str) -> AskClaude:
    client = anthropic.AsyncAnthropic(api_key=api_key)

    async def ask(system: str, prompt: str, max_tokens: int) -> str:
        message = await client.messages.create(
            model=model,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
        )
        return "".join(b.text for b in message.content if b.type == "text").strip()

    return ask
