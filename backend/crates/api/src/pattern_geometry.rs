// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Infers triangle/wedge pattern ids from boundary line geometry and reconciles vision output.

const FLAT_PRICE_FRAC: f64 = 0.0015;
const MIN_BAR_SPAN: f64 = 3.0;
const AUTO_CORRECT_CONFIDENCE_CAP: f64 = 0.75;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum LineShape {
    Flat,
    Rising,
    Falling,
}

#[derive(Clone, Debug)]
pub struct PatternLineInput {
    pub label: String,
    pub from_time: f64,
    pub from_price: f64,
    pub to_time: f64,
    pub to_price: f64,
}

#[derive(Clone, Debug)]
pub struct TriangleReconcileInput {
    pub id: String,
    pub name: String,
    pub bias: String,
    pub confidence: f64,
    pub comment: String,
    pub lines: Vec<PatternLineInput>,
}

#[derive(Clone, Debug)]
pub struct TriangleReconcileResult {
    pub id: String,
    pub name: String,
    pub confidence: f64,
    pub comment: String,
    pub changed: bool,
    pub old_id: Option<String>,
    pub new_id: Option<String>,
}

fn normalize_label(label: &str) -> String {
    label.trim().to_lowercase()
}

fn line_label_hints_upper(label: &str) -> bool {
    let normalized = normalize_label(label);
    normalized.contains("upper") || normalized.contains("resistance") || normalized.contains("top")
}

fn line_label_hints_lower(label: &str) -> bool {
    let normalized = normalize_label(label);
    normalized.contains("lower") || normalized.contains("support") || normalized.contains("bottom")
}

const fn line_avg_price(line: &PatternLineInput) -> f64 {
    f64::midpoint(line.from_price, line.to_price)
}

fn line_bar_span(line: &PatternLineInput) -> f64 {
    (line.to_time - line.from_time).abs()
}

fn pick_best_labeled_boundary<'a>(lines: &[&'a PatternLineInput]) -> Option<&'a PatternLineInput> {
    lines.iter().copied().max_by(|a, b| {
        line_bar_span(a)
            .partial_cmp(&line_bar_span(b))
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                a.to_time
                    .partial_cmp(&b.to_time)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    })
}

fn classify_boundary_lines(
    lines: &[PatternLineInput],
) -> (Option<&PatternLineInput>, Option<&PatternLineInput>) {
    let mut labeled_upper: Vec<&PatternLineInput> = Vec::new();
    let mut labeled_lower: Vec<&PatternLineInput> = Vec::new();

    for line in lines {
        if line_label_hints_upper(&line.label) {
            labeled_upper.push(line);
        } else if line_label_hints_lower(&line.label) {
            labeled_lower.push(line);
        }
    }

    if !labeled_upper.is_empty() && !labeled_lower.is_empty() {
        return (
            pick_best_labeled_boundary(&labeled_upper),
            pick_best_labeled_boundary(&labeled_lower),
        );
    }

    if lines.len() < 2 {
        return (None, None);
    }

    let mut sorted: Vec<&PatternLineInput> = lines.iter().collect();
    sorted.sort_by(|a, b| {
        line_avg_price(b)
            .partial_cmp(&line_avg_price(a))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let upper = if labeled_upper.is_empty() {
        sorted.first().copied()
    } else {
        pick_best_labeled_boundary(&labeled_upper)
    };
    let lower = if labeled_lower.is_empty() {
        sorted.last().copied()
    } else {
        pick_best_labeled_boundary(&labeled_lower)
    };

    (upper, lower)
}

fn line_shape(line: &PatternLineInput) -> Option<LineShape> {
    let bar_span = (line.to_time - line.from_time).abs();
    if bar_span < MIN_BAR_SPAN {
        return None;
    }
    let avg_price = line_avg_price(line);
    if avg_price <= f64::EPSILON {
        return None;
    }
    let price_delta = (line.to_price - line.from_price).abs();
    if price_delta / avg_price < FLAT_PRICE_FRAC {
        return Some(LineShape::Flat);
    }
    if line.to_price > line.from_price {
        Some(LineShape::Rising)
    } else if line.to_price < line.from_price {
        Some(LineShape::Falling)
    } else {
        Some(LineShape::Flat)
    }
}

fn is_reconcilable_id(id: &str) -> bool {
    matches!(
        id,
        "ascending_triangle"
            | "descending_triangle"
            | "symmetrical_triangle"
            | "bullish_triangle"
            | "bearish_triangle"
            | "rising_wedge"
            | "falling_wedge"
    )
}

fn catalog_name(id: &str) -> &'static str {
    match id {
        "ascending_triangle" => "Ascending Triangle",
        "descending_triangle" => "Descending Triangle",
        "symmetrical_triangle" => "Symmetrical Triangle",
        "bullish_triangle" => "Bullish Triangle",
        "bearish_triangle" => "Bearish Triangle",
        "rising_wedge" => "Rising Wedge",
        "falling_wedge" => "Falling Wedge",
        _ => "Pattern",
    }
}

fn canonical_bias(id: &str) -> &'static str {
    match id {
        "ascending_triangle" | "bullish_triangle" => "bullish",
        "descending_triangle" | "bearish_triangle" | "rising_wedge" | "falling_wedge" => "bearish",
        _ => "neutral",
    }
}

fn normalize_declared_id(id: &str) -> &str {
    match id {
        "bullish_triangle" => "ascending_triangle",
        "bearish_triangle" => "descending_triangle",
        other => other,
    }
}

fn infer_triangle_id(
    upper: LineShape,
    lower: LineShape,
    declared_id: &str,
) -> Option<&'static str> {
    match (upper, lower) {
        (LineShape::Flat, LineShape::Rising) => Some("ascending_triangle"),
        (LineShape::Falling, LineShape::Flat) => Some("descending_triangle"),
        (LineShape::Falling, LineShape::Rising) => Some("symmetrical_triangle"),
        (LineShape::Rising, LineShape::Rising) if is_reconcilable_id(declared_id) => {
            Some("rising_wedge")
        }
        (LineShape::Falling, LineShape::Falling) if is_reconcilable_id(declared_id) => {
            Some("falling_wedge")
        }
        _ => None,
    }
}

fn geometry_description(inferred_id: &str) -> &'static str {
    match inferred_id {
        "ascending_triangle" => "flat resistance, rising support",
        "descending_triangle" => "falling resistance, flat support",
        "symmetrical_triangle" => "falling resistance, rising support",
        "rising_wedge" => "rising converging boundaries",
        "falling_wedge" => "falling converging boundaries",
        _ => "boundary line geometry",
    }
}

fn append_comment(existing: &str, suffix: &str) -> String {
    let trimmed = existing.trim();
    if trimmed.is_empty() {
        suffix.to_string()
    } else {
        format!("{trimmed} {suffix}")
    }
}

fn biases_conflict(inferred_id: &str, declared_bias: &str) -> bool {
    let declared = declared_bias.trim().to_lowercase();
    if declared.is_empty() {
        return false;
    }
    canonical_bias(inferred_id) != declared.as_str()
}

/// Reconciles triangle/wedge id and name from boundary line geometry when confident.
pub fn reconcile_triangle_pattern(input: &TriangleReconcileInput) -> TriangleReconcileResult {
    let unchanged = TriangleReconcileResult {
        id: input.id.clone(),
        name: input.name.clone(),
        confidence: input.confidence,
        comment: input.comment.clone(),
        changed: false,
        old_id: None,
        new_id: None,
    };

    if !is_reconcilable_id(&input.id) || input.lines.len() < 2 {
        return unchanged;
    }

    let (Some(upper_line), Some(lower_line)) = classify_boundary_lines(&input.lines) else {
        return unchanged;
    };

    let (Some(upper_shape), Some(lower_shape)) = (line_shape(upper_line), line_shape(lower_line))
    else {
        return unchanged;
    };

    let Some(inferred_id) = infer_triangle_id(upper_shape, lower_shape, &input.id) else {
        return unchanged;
    };

    let declared_norm = normalize_declared_id(&input.id);
    let inferred_norm = normalize_declared_id(inferred_id);
    if declared_norm == inferred_norm {
        return unchanged;
    }

    let old_id = input.id.clone();
    let mut comment = append_comment(
        &input.comment,
        &format!(
            "Id auto-corrected from {old_id} to {inferred_id} based on boundary line geometry."
        ),
    );

    if biases_conflict(inferred_id, &input.bias) {
        comment = append_comment(
            &comment,
            &format!(
                "Geometry matches {inferred_id} ({desc}); {bias} bias kept — may reflect rejection at resistance rather than typical {canonical} resolution.",
                desc = geometry_description(inferred_id),
                bias = input.bias.trim(),
                canonical = canonical_bias(inferred_id),
            ),
        );
    }

    let confidence = if input.confidence > 0.0 {
        input.confidence.min(AUTO_CORRECT_CONFIDENCE_CAP)
    } else {
        input.confidence
    };

    TriangleReconcileResult {
        id: inferred_id.to_string(),
        name: catalog_name(inferred_id).to_string(),
        confidence,
        comment,
        changed: true,
        old_id: Some(old_id),
        new_id: Some(inferred_id.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(
        label: &str,
        from_time: f64,
        from_price: f64,
        to_time: f64,
        to_price: f64,
    ) -> PatternLineInput {
        PatternLineInput {
            label: label.to_string(),
            from_time,
            from_price,
            to_time,
            to_price,
        }
    }

    #[test]
    fn picks_longest_labeled_boundary_lines() {
        let lines = vec![
            line("upper_a", 10.0, 62_000.0, 30.0, 62_000.0),
            line("upper_trendline", 50.0, 62_000.0, 79.0, 62_010.0),
            line("lower_a", 10.0, 58_000.0, 25.0, 59_000.0),
            line("lower_trendline", 55.0, 58_500.0, 79.0, 61_200.0),
        ];
        let (upper, lower) = classify_boundary_lines(&lines);
        assert_eq!(upper.unwrap().label, "upper_trendline");
        assert_eq!(lower.unwrap().label, "lower_trendline");
    }

    #[test]
    fn corrects_descending_to_ascending_when_flat_upper_rising_lower() {
        let input = TriangleReconcileInput {
            id: "descending_triangle".to_string(),
            name: "Descending Triangle".to_string(),
            bias: "bearish".to_string(),
            confidence: 0.7,
            comment: String::new(),
            lines: vec![
                line("upper_trendline", 50.0, 62_000.0, 79.0, 62_010.0),
                line("lower_trendline", 55.0, 58_500.0, 79.0, 61_200.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(result.changed);
        assert_eq!(result.id, "ascending_triangle");
        assert_eq!(result.name, "Ascending Triangle");
        assert!((result.confidence - 0.7).abs() < f64::EPSILON);
        assert!(result.comment.contains("auto-corrected"));
        assert!(result.comment.contains("bearish bias kept"));
    }

    #[test]
    fn no_op_when_id_matches_geometry() {
        let input = TriangleReconcileInput {
            id: "ascending_triangle".to_string(),
            name: "Ascending Triangle".to_string(),
            bias: "bullish".to_string(),
            confidence: 0.8,
            comment: String::new(),
            lines: vec![
                line("upper", 10.0, 62_000.0, 90.0, 62_050.0),
                line("lower", 20.0, 58_000.0, 90.0, 61_500.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(!result.changed);
        assert_eq!(result.id, "ascending_triangle");
    }

    #[test]
    fn no_op_when_slopes_ambiguous() {
        let input = TriangleReconcileInput {
            id: "descending_triangle".to_string(),
            name: "Descending Triangle".to_string(),
            bias: "bearish".to_string(),
            confidence: 0.8,
            comment: String::new(),
            lines: vec![
                line("upper", 10.0, 62_000.0, 90.0, 65_000.0),
                line("lower", 20.0, 60_000.0, 90.0, 58_000.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(!result.changed);
    }

    #[test]
    fn infers_symmetrical_triangle() {
        let input = TriangleReconcileInput {
            id: "descending_triangle".to_string(),
            name: "Descending Triangle".to_string(),
            bias: "bearish".to_string(),
            confidence: 0.85,
            comment: String::new(),
            lines: vec![
                line("upper", 10.0, 65_000.0, 90.0, 62_000.0),
                line("lower", 20.0, 58_000.0, 90.0, 61_000.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(result.changed);
        assert_eq!(result.id, "symmetrical_triangle");
    }

    #[test]
    fn infers_falling_wedge() {
        let input = TriangleReconcileInput {
            id: "rising_wedge".to_string(),
            name: "Rising Wedge".to_string(),
            bias: "bearish".to_string(),
            confidence: 0.85,
            comment: String::new(),
            lines: vec![
                line("upper", 10.0, 65_000.0, 90.0, 62_000.0),
                line("lower", 20.0, 60_000.0, 90.0, 58_000.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(result.changed);
        assert_eq!(result.id, "falling_wedge");
        assert_eq!(result.name, "Falling Wedge");
    }

    #[test]
    fn skips_non_triangle_ids() {
        let input = TriangleReconcileInput {
            id: "bull_flag".to_string(),
            name: "Bull Flag".to_string(),
            bias: "bullish".to_string(),
            confidence: 0.8,
            comment: String::new(),
            lines: vec![
                line("upper", 10.0, 62_000.0, 90.0, 62_010.0),
                line("lower", 20.0, 58_000.0, 90.0, 61_500.0),
            ],
        };
        let result = reconcile_triangle_pattern(&input);
        assert!(!result.changed);
    }
}
