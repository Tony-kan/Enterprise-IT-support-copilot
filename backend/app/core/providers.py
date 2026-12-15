"""Model provider errors, made safe to show (docs/adr/0015, 0016).

Every call to a model provider goes through `guarded`, which turns the
OpenAI client's errors into one error type per caller. The message names
what went wrong in words an administrator can act on and never carries the
provider's response, which can echo the request. `transient` says whether
trying again later may help.
"""

from collections.abc import Awaitable
from typing import TypeVar

import openai

T = TypeVar("T")


class ProviderError(RuntimeError):
    """`str(error)` is safe to show. `transient` says whether trying later may help."""

    def __init__(self, message: str, *, transient: bool) -> None:
        super().__init__(message)
        self.transient = transient


async def guarded(
    call: Awaitable[T], error: type[ProviderError], *, provider: str, setting: str
) -> T:
    """Await `call`, raising `error` with a safe message if the provider fails.

    `provider` names it in messages ("embedding provider"); `setting` is the
    model setting to check when a request is rejected.
    """
    try:
        return await call
    except openai.AuthenticationError as exc:
        raise error(f"The {provider} rejected the API key.", transient=False) from exc
    except openai.PermissionDeniedError as exc:
        raise error(f"The {provider} refused access to the model.", transient=False) from exc
    except openai.RateLimitError as exc:
        raise error(
            f"The {provider} is limiting requests. Try again later.", transient=True
        ) from exc
    except (openai.BadRequestError, openai.NotFoundError) as exc:
        # Gemini answers a bad API key with 400, not 401.
        raise error(
            f"The {provider} rejected the request (check {setting} and the API key).",
            transient=False,
        ) from exc
    except openai.APIError as exc:
        # Connection failures, timeouts and server errors.
        raise error(f"The {provider} could not be reached.", transient=True) from exc
