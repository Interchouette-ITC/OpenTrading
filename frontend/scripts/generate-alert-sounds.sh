#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1
#
# Regenerates alert sound MP3s under apps/www/public/sounds/alerts/.
# Uses @ffmpeg-installer/ffmpeg when system ffmpeg is unavailable.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/apps/www/public/sounds/alerts"
TMP="$OUT/.tmp-gen"
BITRATE="96k"

if command -v ffmpeg >/dev/null 2>&1; then
  FFMPEG="ffmpeg"
elif [[ -f "$ROOT/node_modules/@ffmpeg-installer/linux-x64/ffmpeg" ]]; then
  FFMPEG="$ROOT/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
elif [[ -f "$ROOT/node_modules/@ffmpeg-installer/darwin-x64/ffmpeg" ]]; then
  FFMPEG="$ROOT/node_modules/@ffmpeg-installer/darwin-x64/ffmpeg"
elif [[ -f "$ROOT/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg" ]]; then
  FFMPEG="$ROOT/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg"
else
  echo "ffmpeg not found (install system ffmpeg or npm install @ffmpeg-installer/ffmpeg)" >&2
  exit 1
fi

mkdir -p "$OUT" "$TMP"

# Peak-normalize so short tones sit near full scale (catalog files were ~-18 dBFS).
TARGET_PEAK_DB="-1.0"

encode_mp3() {
  local wav="$1"
  local mp3="$2"
  local max_db gain_db
  max_db=$(
    "$FFMPEG" -i "$wav" -af volumedetect -f null - 2>&1 |
      sed -n 's/.*max_volume: \([-0-9.]*\) dB.*/\1/p' | tail -n1
  )
  if [[ -z "$max_db" ]]; then
    echo "volumedetect failed for $wav" >&2
    exit 1
  fi
  gain_db=$(awk -v target="$TARGET_PEAK_DB" -v peak="$max_db" 'BEGIN { printf "%.3f", target - peak }')
  "$FFMPEG" -y -loglevel error -i "$wav" -af "volume=${gain_db}dB" \
    -codec:a libmp3lame -b:a "$BITRATE" -ac 1 "$mp3"
}

fade_out() {
  local in="$1"
  local out="$2"
  local start="$3"
  local dur="$4"
  "$FFMPEG" -y -loglevel error -i "$in" -af "afade=t=out:st=${start}:d=${dur}" "$out"
}

gen_sine() {
  local out="$1"
  local freq="$2"
  local dur="$3"
  "$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=${freq}:duration=${dur}:sample_rate=44100" "$out"
}

gen_triangle() {
  local out="$1"
  local freq="$2"
  local dur="$3"
  "$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=${freq}:duration=${dur}:sample_rate=44100" -af "lowpass=f=${freq}" "$out"
}

gen_note() {
  local out="$1"
  local freq="$2"
  local dur="$3"
  local fade_out="${4:-0.06}"
  local fade_start
  fade_start=$(awk "BEGIN {printf \"%.3f\", ${dur} - ${fade_out}}")
  "$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=${freq}:duration=${dur}:sample_rate=44100" \
    -af "lowpass=f=2800,afade=t=in:st=0:d=0.02,afade=t=out:st=${fade_start}:d=${fade_out}" "$out"
}

gen_melodic_mp3() {
  local id="$1"
  shift
  local notes=("$@")
  local list="$TMP/concat-${id}.txt"
  : > "$list"
  local i=0
  for note in "${notes[@]}"; do
    i=$((i + 1))
    local freq="${note%%:*}"
    local dur="${note##*:}"
    local wav="$TMP/${id}-note-${i}.wav"
    gen_note "$wav" "$freq" "$dur"
    echo "file '$wav'" >> "$list"
  done
  local merged="$TMP/${id}-merged.wav"
  "$FFMPEG" -y -loglevel error -f concat -safe 0 -i "$list" "$merged"
  encode_mp3 "$merged" "$OUT/${id}.mp3"
}

echo "Using ffmpeg: $FFMPEG"
echo "Generating tone-01-lumen (soft high bell)..."
gen_sine "$TMP/01.wav" 880 0.35
fade_out "$TMP/01.wav" "$TMP/01f.wav" 0.2 0.15
encode_mp3 "$TMP/01f.wav" "$OUT/tone-01-lumen.mp3"

echo "Generating tone-02-cobalt (low thud)..."
"$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=120:duration=0.3:sample_rate=44100" -af "lowpass=f=180" "$TMP/02.wav"
encode_mp3 "$TMP/02.wav" "$OUT/tone-02-cobalt.mp3"

echo "Generating tone-03-prism (metallic ping)..."
gen_sine "$TMP/03.wav" 1650 0.15
"$FFMPEG" -y -loglevel error -i "$TMP/03.wav" -af "highpass=f=800,afade=t=out:st=0.05:d=0.1" "$TMP/03f.wav"
encode_mp3 "$TMP/03f.wav" "$OUT/tone-03-prism.mp3"

echo "Generating tone-04-ember (warm mid tone)..."
gen_sine "$TMP/04.wav" 440 0.4
"$FFMPEG" -y -loglevel error -i "$TMP/04.wav" -af "lowpass=f=900,afade=t=out:st=0.25:d=0.15" "$TMP/04f.wav"
encode_mp3 "$TMP/04f.wav" "$OUT/tone-04-ember.mp3"

echo "Generating tone-05-flux (frequency sweep)..."
"$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=200:duration=0.35:sample_rate=44100" -af "asetrate=44100*3,aresample=44100,afade=t=out:st=0.2:d=0.15" "$TMP/05.wav"
encode_mp3 "$TMP/05.wav" "$OUT/tone-05-flux.mp3"

echo "Generating tone-06-knell (deep gong)..."
gen_sine "$TMP/06.wav" 220 0.6
"$FFMPEG" -y -loglevel error -i "$TMP/06.wav" -af "lowpass=f=400,afade=t=out:st=0.15:d=0.45" "$TMP/06f.wav"
encode_mp3 "$TMP/06f.wav" "$OUT/tone-06-knell.mp3"

echo "Generating tone-07-pixel (short blip)..."
gen_triangle "$TMP/07.wav" 1200 0.08
encode_mp3 "$TMP/07.wav" "$OUT/tone-07-pixel.mp3"

echo "Generating tone-08-haze (noise burst)..."
"$FFMPEG" -y -loglevel error -f lavfi -i "anoisesrc=d=0.25:c=pink:r=44100:a=0.35" -af "highpass=f=400,lowpass=f=3000,afade=t=out:st=0.1:d=0.15" "$TMP/08.wav"
encode_mp3 "$TMP/08.wav" "$OUT/tone-08-haze.mp3"

echo "Generating tone-09-jolt (dual strike)..."
"$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=800:duration=0.1:sample_rate=44100" -f lavfi -i "sine=frequency=400:duration=0.12:sample_rate=44100" -filter_complex "[0:a][1:a]concat=n=2:v=0:a=1,afade=t=out:st=0.12:d=0.08" "$TMP/09.wav"
encode_mp3 "$TMP/09.wav" "$OUT/tone-09-jolt.mp3"

echo "Generating tone-10-mirage (two-tone chime)..."
"$FFMPEG" -y -loglevel error -f lavfi -i "sine=frequency=523:duration=0.2:sample_rate=44100" -f lavfi -i "sine=frequency=784:duration=0.25:sample_rate=44100" -filter_complex "[0:a][1:a]concat=n=2:v=0:a=1,afade=t=out:st=0.3:d=0.15" "$TMP/10.wav"
encode_mp3 "$TMP/10.wav" "$OUT/tone-10-mirage.mp3"

echo "Generating tone-11-grove (mellow knock)..."
gen_sine "$TMP/11.wav" 330 0.28
"$FFMPEG" -y -loglevel error -i "$TMP/11.wav" -af "lowpass=f=600,afade=t=out:st=0.12:d=0.16" "$TMP/11f.wav"
encode_mp3 "$TMP/11f.wav" "$OUT/tone-11-grove.mp3"

echo "Generating tone-12-quartz (glassy tick)..."
gen_sine "$TMP/12.wav" 2400 0.12
"$FFMPEG" -y -loglevel error -i "$TMP/12.wav" -af "highpass=f=1200,afade=t=out:st=0.04:d=0.08" "$TMP/12f.wav"
encode_mp3 "$TMP/12f.wav" "$OUT/tone-12-quartz.mp3"

echo "Generating tone-13-duet (slow two-note rise)..."
gen_melodic_mp3 "tone-13-duet" "523:0.32" "659:0.36"

echo "Generating tone-14-dash (fast two-note skip)..."
gen_melodic_mp3 "tone-14-dash" "392:0.12" "494:0.14"

echo "Generating tone-15-harbor (slow three-note arpeggio)..."
gen_melodic_mp3 "tone-15-harbor" "262:0.28" "330:0.28" "392:0.32"

echo "Generating tone-16-stitch (fast three-note run)..."
gen_melodic_mp3 "tone-16-stitch" "330:0.1" "392:0.1" "494:0.12"

echo "Generating tone-17-solace (slow three-note fall)..."
gen_melodic_mp3 "tone-17-solace" "392:0.32" "330:0.3" "262:0.34"

echo "Generating tone-18-flourish (fast four-note climb)..."
gen_melodic_mp3 "tone-18-flourish" "262:0.09" "330:0.09" "392:0.1" "523:0.12"

echo "Generating tone-19-cascade (slow four-note cascade)..."
gen_melodic_mp3 "tone-19-cascade" "523:0.26" "392:0.24" "330:0.24" "262:0.28"

echo "Generating tone-20-glade (slow octave pair)..."
gen_melodic_mp3 "tone-20-glade" "440:0.36" "880:0.4"

echo "Generating tone-21-breeze (fast fifth pair)..."
gen_melodic_mp3 "tone-21-breeze" "294:0.13" "440:0.15"

echo "Generating tone-22-orchard (slow four-note loop)..."
gen_melodic_mp3 "tone-22-orchard" "262:0.26" "330:0.24" "392:0.26" "330:0.24"

echo "Generating tone-23-dart (fast three-note staccato)..."
gen_melodic_mp3 "tone-23-dart" "392:0.08" "494:0.08" "587:0.1"

echo "Generating tone-24-drift (slow two-note drift)..."
gen_melodic_mp3 "tone-24-drift" "330:0.38" "262:0.42"

rm -rf "$TMP"
rm -f "$OUT"/*.wav
echo "Done. MP3 files written to $OUT"
