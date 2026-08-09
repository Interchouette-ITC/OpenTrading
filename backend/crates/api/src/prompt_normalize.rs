// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Mechanical whitespace and markdown-table padding cleanup for prompt text.

const MAX_CONSECUTIVE_BLANK_LINES: usize = 2;

/// Normalizes prompt text: CRLF→LF, trim line ends, collapse excess blank lines, strip table separators and cell padding.
#[must_use]
pub fn normalize_prompt_text(raw: &str) -> String {
    let lf = raw.replace("\r\n", "\n");
    let mut lines: Vec<String> = lf.lines().map(|l| l.trim_end().to_string()).collect();
    while lines.last().is_some_and(String::is_empty) {
        lines.pop();
    }
    let collapsed = collapse_blank_lines(&lines);
    let table_cleaned: Vec<String> = collapsed
        .iter()
        .filter_map(|line| normalize_table_line(line))
        .collect();
    let mut out = table_cleaned.join("\n");
    if !out.is_empty() {
        out.push('\n');
    }
    out
}

fn collapse_blank_lines(lines: &[String]) -> Vec<String> {
    let mut out = Vec::with_capacity(lines.len());
    let mut blank_run = 0usize;
    for line in lines {
        if line.is_empty() {
            blank_run += 1;
            if blank_run <= MAX_CONSECUTIVE_BLANK_LINES {
                out.push(String::new());
            }
        } else {
            blank_run = 0;
            out.push(line.clone());
        }
    }
    out
}

fn is_table_separator(line: &str) -> bool {
    let t = line.trim();
    if !t.starts_with('|') || !t.ends_with('|') {
        return false;
    }
    t.chars()
        .all(|c| c == '|' || c == '-' || c == ':' || c.is_whitespace())
}

fn is_table_row(line: &str) -> bool {
    let t = line.trim();
    t.starts_with('|') && t.ends_with('|') && t.len() > 1
}

fn normalize_table_line(line: &str) -> Option<String> {
    if !is_table_row(line) {
        return Some(line.to_string());
    }
    if is_table_separator(line) {
        return None;
    }
    let inner = line.trim().trim_start_matches('|').trim_end_matches('|');
    let cells: Vec<&str> = inner.split('|').map(str::trim).collect();
    if cells.is_empty() {
        return Some(line.to_string());
    }
    let joined = cells
        .iter()
        .map(ToString::to_string)
        .collect::<Vec<_>>()
        .join("|");
    Some(format!("|{joined}|"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const VISION_RAW: &str = include_str!("../../../prompts/pattern_recognition_vision_prompt.md");
    const DEFS_RAW: &str = include_str!("../../../prompts/pattern_recognition_definitions.md");
    const ID_LIST_RAW: &str = include_str!("../../../prompts/pattern_recognition_id_list.md");

    #[test]
    fn shortens_vision_and_definitions() {
        let vision = normalize_prompt_text(VISION_RAW);
        let defs = normalize_prompt_text(DEFS_RAW);
        assert!(vision.len() < VISION_RAW.len(), "vision should shrink");
        assert!(defs.len() < DEFS_RAW.len(), "definitions should shrink");
    }

    #[test]
    fn vision_invariants_preserved() {
        let out = normalize_prompt_text(VISION_RAW);
        for needle in [
            "last_candle_index",
            "two_boundary",
            "Minimum 2",
            "bear_flag",
            "Per-family geometry requirements",
        ] {
            assert!(out.contains(needle), "missing invariant: {needle}");
        }
    }

    #[test]
    fn definitions_table_row_count_unchanged() {
        let raw_rows = DEFS_RAW
            .lines()
            .filter(|l| {
                let t = l.trim();
                t.starts_with('|') && !is_table_separator(t) && t.contains('`')
            })
            .count();
        let norm_rows = normalize_prompt_text(DEFS_RAW)
            .lines()
            .filter(|l| {
                let t = l.trim();
                t.starts_with('|') && !is_table_separator(t) && t.contains('`')
            })
            .count();
        assert_eq!(raw_rows, norm_rows, "pattern id table rows must match");
    }

    #[test]
    fn strips_separator_and_padding() {
        let raw = "| Family                | ids |\n| --------------------- | --- |\n| `hs_family`           | `head_and_shoulders` |\n";
        let out = normalize_prompt_text(raw);
        assert!(!out.contains("---"));
        assert!(out.contains("|Family|ids|"));
        assert!(out.contains("|`hs_family`|`head_and_shoulders`|"));
    }

    #[test]
    fn id_list_shortens() {
        let out = normalize_prompt_text(ID_LIST_RAW);
        assert!(out.len() < ID_LIST_RAW.len());
    }
}
