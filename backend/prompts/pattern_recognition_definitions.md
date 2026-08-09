# Pattern Recognition – Canonical Pattern List

This file defines the **authoritative list of chart patterns** the vision model is allowed to recognize in pattern-recognition mode.  
Each entry has:

- **id**: stable identifier used in JSON (`pattern_id`)
- **name**: human-readable label
- **bias**: typical directional bias the pattern implies
- **description**: 1–2 line description for the model

## Reversal patterns

| id                         | name                       | bias    | description                                                                                                                                                       |
| -------------------------- | -------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| head_and_shoulders         | Head and Shoulders         | bearish | Three peaks where the middle peak (head) is higher than the two shoulders; neckline break to the downside usually signals a bullish trend turning bearish.        |
| inverse_head_and_shoulders | Inverse Head and Shoulders | bullish | Upside-down head and shoulders: three lows where the middle (head) is the lowest; neckline break to the upside usually signals a bearish trend reversing bullish. |
| double_top                 | Double Top                 | bearish | Two peaks at roughly the same resistance level after an advance; failure to break higher and neckline break down signal a bearish reversal.                       |
| double_bottom              | Double Bottom              | bullish | Two troughs at roughly the same support level after a decline; failure to break lower and neckline break up signal a bullish reversal.                            |
| triple_top                 | Triple Top                 | bearish | Three peaks near the same resistance; repeated failure to break higher and neckline break down signal a strong bearish reversal.                                  |
| triple_bottom              | Triple Bottom              | bullish | Three lows near the same support; repeated failure to break lower and neckline break up signal a strong bullish reversal.                                         |
| rounding_top               | Rounding Top               | bearish | A smooth, dome-shaped topping pattern where momentum gradually shifts from buyers to sellers; break of support confirms a bearish transition.                     |
| rounding_bottom            | Rounding Bottom            | bullish | A smooth, saucer-shaped bottom where selling pressure fades and accumulation builds; break above resistance confirms a bullish transition.                        |
| diamond_top                | Diamond Top                | bearish | Volatile, expanding then contracting price action forming a diamond shape at the top of a trend; downside break often signals a sharp bearish reversal.           |
| diamond_bottom             | Diamond Bottom             | bullish | Diamond-shaped consolidation at the bottom of a downtrend; upside break often signals a strong bullish reversal.                                                  |
| bullish_diamond            | Bullish Diamond            | bullish | Diamond pattern whose breakout is to the upside; treat as a strong bullish reversal or continuation depending on context.                                         |
| bearish_diamond            | Bearish Diamond            | bearish | Diamond pattern whose breakout is to the downside; treat as a strong bearish reversal or continuation depending on context.                                       |
| rising_wedge_reversal      | Rising Wedge (reversal)    | bearish | Two rising, converging trendlines after an up-move; higher highs appear but momentum weakens and a downside break is usually bearish.                             |
| falling_wedge_reversal     | Falling Wedge (reversal)   | bullish | Two falling, converging trendlines after a down-move; lower lows appear but momentum fades and an upside break is usually bullish.                                |

## Continuation / consolidation patterns

| id                      | name                      | bias    | description                                                                                                                                                     |
| ----------------------- | ------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bull_flag               | Bull Flag                 | bullish | Sharp impulsive rally followed by a small, downward-sloping channel; breakout in the direction of the prior uptrend typically continues higher.                 |
| bear_flag               | Bear Flag                 | bearish | Sharp impulsive selloff followed by a small, upward-sloping channel; breakout in the direction of the prior downtrend typically continues lower.                |
| bull_pennant            | Bull Pennant              | bullish | Strong bullish move into a small, compact symmetrical triangle; upside break usually resumes the prior uptrend.                                                 |
| bear_pennant            | Bear Pennant              | bearish | Strong bearish move into a small, compact symmetrical triangle; downside break usually resumes the prior downtrend.                                             |
| ascending_triangle      | Ascending Triangle        | bullish | Flat or nearly flat resistance line with rising swing lows; repeated tests of resistance with higher lows favor an upside breakout.                             |
| descending_triangle     | Descending Triangle       | bearish | Flat or nearly flat support line with falling swing highs; repeated tests of support with lower highs favor a downside breakout.                                |
| symmetrical_triangle    | Symmetrical Triangle      | neutral | Converging trendlines with lower highs and higher lows; a volatility contraction that can break in either direction, usually resolving with trend continuation. |
| bullish_triangle        | Bullish Triangle          | bullish | Triangle where context and breakout direction are upward; treat as continuation of an uptrend.                                                                  |
| bearish_triangle        | Bearish Triangle          | bearish | Triangle where context and breakout direction are downward; treat as continuation of a downtrend.                                                               |
| rectangle_range         | Rectangle (Trading Range) | neutral | Horizontal support and resistance forming a sideways range; breakout above favors bulls, breakout below favors bears.                                           |
| bullish_rectangle       | Bullish Rectangle         | bullish | Horizontal consolidation range in an uptrend; upside break usually continues the bullish move.                                                                  |
| bearish_rectangle       | Bearish Rectangle         | bearish | Horizontal consolidation range in a downtrend; downside break usually continues the bearish move.                                                               |
| cup_and_handle          | Cup and Handle            | bullish | Rounded bottom (cup) followed by a smaller pullback (handle) under resistance; upside breakout from the handle is typically bullish continuation.               |
| inverted_cup_and_handle | Inverted Cup and Handle   | bearish | Inverted rounded top followed by a smaller upward pullback; downside break from the handle is typically bearish continuation.                                   |

## Wedge patterns (continuation or reversal depending on context)

| id            | name          | bias    | description                                                                                                                  |
| ------------- | ------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| rising_wedge  | Rising Wedge  | bearish | Two upward-sloping, converging trendlines; price rises but range narrows and a downside break is usually bearish.            |
| falling_wedge | Falling Wedge | bullish | Two downward-sloping, converging trendlines; price falls but range narrows and an upside break is usually bullish.           |
| bullish_wedge | Bullish Wedge | bullish | Wedge whose context and breakout direction are upward; treat as bullish continuation or reversal depending on prior trend.   |
| bearish_wedge | Bearish Wedge | bearish | Wedge whose context and breakout direction are downward; treat as bearish continuation or reversal depending on prior trend. |

## Channel patterns

| id                 | name               | bias    | description                                                                                                                             |
| ------------------ | ------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| ascending_channel  | Ascending Channel  | bullish | Price oscillates between two roughly parallel, upward-sloping trendlines; overall bullish structure unless the lower boundary breaks.   |
| descending_channel | Descending Channel | bearish | Price oscillates between two roughly parallel, downward-sloping trendlines; overall bearish structure unless the upper boundary breaks. |
| horizontal_channel | Horizontal Channel | neutral | Sideways channel where price moves between horizontal support and resistance; breakout direction defines bullish or bearish resolution. |
| bullish_channel    | Bullish Channel    | bullish | Upward channel whose context and breakout favor continuation of an uptrend.                                                             |
| bearish_channel    | Bearish Channel    | bearish | Downward channel whose context and breakout favor continuation of a downtrend.                                                          |
