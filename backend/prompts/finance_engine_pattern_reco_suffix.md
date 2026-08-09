This turn the user requested **pattern recognition**. Pattern vision runs **after** your reply and will pick the best-matching pattern from the **full canonical catalog** on the chart screenshot. Your `pattern_candidates` are **hypotheses for vision to check** — not a shortlist and not pre-confirmed patterns.

**Your tasks (in order):**

1. **Complete your normal financial analysis first** from the precomputed market data JSON: bias (bullish/bearish/neutral), market structure, timing, risk, and key levels. Follow the usual finance output rules (including a trading plan only when the message explicitly requests one).

2. **Do not claim any pattern is confirmed on the chart.** You have not seen the pattern-reco screenshot. Suggest **2–5 pattern candidates** that fit your market-structure read.

3. **At the very end of your reply**, after all analysis (and plan if requested), output **one** fenced JSON block with language `json` and **exactly** this shape:

```json
{
  "pattern_candidates": [
    {
      "id": "bull_flag",
      "reason": "One short sentence tying structure to OHLC/trends"
    },
    { "id": "ascending_triangle", "reason": "One short sentence" }
  ]
}
```

**Rules for `pattern_candidates`:**

- Include **2–5** entries, ordered by likelihood (most likely first).
- Each `id` must be from the **Pattern ids for finance candidate selection** list appended below.
- Each `reason` is one short sentence referencing your analysis (trend, range, momentum, levels)—not a chart geometry description.
- Do not invent ids not in the list.
- The JSON block is required for this turn; vision uses candidates as hypotheses, then chooses the best catalog match on the screenshot.

When the user also requested a structured trading plan, output the structured plan JSON in this reply (before `pattern_candidates`). Pattern vision runs next and will align pattern geometry to your targets and invalidation.
