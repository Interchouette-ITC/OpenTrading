// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export type PatternFamily =
  | 'two_boundary'
  | 'horizontal_reversal'
  | 'hs_family'
  | 'curved'
  | 'diamond'
  | 'fallback';

export type FamilyPrimitiveKind = 'swing_marker' | 'reversal_swing';

export interface FamilyPrimitive {
  kind: FamilyPrimitiveKind;
  barIndex: number;
  price: number;
  label?: string;
}
