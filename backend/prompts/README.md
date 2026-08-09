# Backend prompts

System prompts and fixed instruction text for LLM calls. Loaded at compile time via `open_trading_api::prompts` and normalized by `open_trading_api::prompt_normalize`.

**License:** All files here are (c) Interchouette-ITC, BUSL-1.1 — see [NOTICE](NOTICE) and the repository root [LICENSE](../../LICENSE). Do **not** add copyright or SPDX lines inside `*.md` prompt bodies; those files are sent verbatim to LLMs via `include_str!`.

| File                                                                           | Loader function                       | Use                                                                                                      |
| ------------------------------------------------------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [chat_system_prompt.md](chat_system_prompt.md)                                 | `chat_system_prompt()`                | Main chat model: conversation, tools, request_plan and data-only rules.                                  |
| [finance_engine_system_prompt.md](finance_engine_system_prompt.md)             | `finance_engine_system_prompt()`      | Finance model: financial analysis from tool results; optional structured plan when request_plan is true. |
| [finance_engine_pattern_reco_suffix.md](finance_engine_pattern_reco_suffix.md) | `finance_pattern_reco_user_suffix()`  | Finance user-message suffix when request_pattern_reco is true (concatenated with id list).               |
| [pattern_recognition_id_list.md](pattern_recognition_id_list.md)               | (included in finance pattern suffix)  | Compact pattern id list for finance candidate selection.                                                 |
| [vision_summary_prompt.md](vision_summary_prompt.md)                           | `vision_summary_system_prompt()`      | Standard vision model: screenshot to text summary.                                                       |
| [pattern_recognition_vision_prompt.md](pattern_recognition_vision_prompt.md)   | `pattern_recognition_vision_prompt()` | Pattern vision system prompt (concatenated with definitions).                                            |
| [pattern_recognition_definitions.md](pattern_recognition_definitions.md)       | (included in pattern vision prompt)   | Canonical pattern id list for pattern recognition.                                                       |
| [pattern_illustration_prompt.md](pattern_illustration_prompt.md)               | `pattern_illustration_prompt()`       | Pattern chart image-edit instructions (overlay annotations on screenshot).                               |

Frozen pre-normalization copies live in [archive/](archive/README.md).

Dynamic parts (e.g. context injected into the user message) stay in code; only the system prompt and fixed instruction text live here.

Anti-exfiltration rules for system-prompt and secret requests live in [chat_system_prompt.md](chat_system_prompt.md) and [finance_engine_system_prompt.md](finance_engine_system_prompt.md).
