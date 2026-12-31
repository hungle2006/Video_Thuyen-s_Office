#!/usr/bin/env python3
"""CPU-only mechanical video/audio QC. Scene, freeze, silence flags require review.
The report cannot award an aesthetic, acting, anatomy or lip-sync pass.
Uses only Python standard library + ffmpeg/ffprobe.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path


def run(cmd: list[str], timeout: float) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)


def read_float(value):
    try:
        v = float(value)
        return v if math.isfinite(v) else None
    except (ValueError, TypeError):
        return None


def last_number(log: str, pattern: str) -> float | None:
    matches = re.findall(pattern, log, flags=re.I | re.M)
    return read_float(matches[-1]) if matches else None


def events(log: str, start_key: str, end_key: str, duration: float | None) -> list[dict]:
    """Pair sequential diagnostics; represent unfinished intervals at EOF explicitly."""
    matches = re.findall(rf"\b({re.escape(start_key)}|{re.escape(end_key)}):\s*(-?[0-9]+(?:\.[0-9]+)?)", log)
    out = []
    start = None
    for k, v in matches:
        t = float(v)
        if k == start_key:
            start = t
        elif start is not None:
            out.append({"start_s": start, "end_s": t, "duration_s": max(0, t-start), "closed_at_eof": False})
            start = None
    if start is not None:
        out.append({"start_s": start, "end_s": duration, "duration_s": max(0, duration-start) if duration is not None else None, "closed_at_eof": True})
    return out


def check_cfr(frames: list[dict], time_base, fps: Fraction) -> dict:
    """Assess presented timestamps, not merely average and advertised frame rates."""
    try:
        base = Fraction(time_base)
        if base <= 0 or fps <= 0 or not frames:
            raise ValueError("missing/invalid frame timestamps")
        pts = [int(f["best_effort_timestamp"]) for f in frames]
    except (KeyError, ValueError, TypeError, ZeroDivisionError):
        return {"ok": False, "error": "missing/invalid frame timestamps", "frames": len(frames)}
    period = 1 / fps
    # Allow timestamp quantization, but not a duplicate/dropped frame on coarse timebases.
    tolerance = min(base, period/8)
    violations = []
    origin = pts[0]
    for i, pt in enumerate(pts):
        cumulative = abs((pt-origin)*base - i*period)
        step = (pt-pts[i-1])*base if i else None
        step_error = abs(step-period) if step is not None else Fraction(0)
        if cumulative > tolerance or (step is not None and (step <= 0 or step_error > tolerance)):
            violations.append({"frame": i, "timestamp_s": float((pt-origin)*base), "expected_s": float(i*period)})
    return {
        "ok": not violations,
        "frames": len(frames),
        "fps_expected": str(fps),
        "time_base": str(base),
        "tolerance_s": float(tolerance),
        "start_s": float(origin * base),
        "span_plus_frame_s": float((pts[-1]-origin)*base+period),
        "violation_count": len(violations),
        "first_violations": violations[:20],
    }


def audit(path: Path, *, fps: Fraction = Fraction(24), width=720, height=1280,
           expected_frames: int | None = None, require_audio=True, timeout=180,
           peak_limit_db=-1.0, silence_db=-40, silence_duration=0.3) -> dict:
    report = {
        "schema": "thuyen-office-media-mechanical-qa/v1",
        "file": path.name,
        "checks": {},
        "flags_for_review": [],
        "manual_review_required": ["aesthetics", "acting", "anatomy", "shot_continuity", "lip_sync", "audio_content"],
        "aesthetic_status": "NOT_EVALUATED",
        "aesthetic_pass": False,
        "release_allowed": False,
    }
    checks = report["checks"]
    flags = report["flags_for_review"]

    def record(key, ok, **info):
        checks[key] = {"ok": bool(ok), **info}

    def command(key, args):
        try:
            proc = run(args, timeout)
        except (FileNotFoundError, subprocess.TimeoutExpired, OSError) as exc:
            record(key, False, error=str(exc))
            return None
        if proc.returncode:
            record(key, False, exit_code=proc.returncode, error=proc.stderr[-3000:])
            return None
        return proc

    def finalize():
        report["mechanical_status"] = "PASS" if checks and all(v.get("ok") for v in checks.values()) else "FAIL"
        # Automatic PASS deliberately never confers release approval.
        return report

    if not path.is_file():
        record("file_exists", False)
        return finalize()
    with path.open("rb") as f:
        report["sha256"] = hashlib.file_digest(f, "sha256").hexdigest()
    report["size_bytes"] = path.stat().st_size
    path_str = str(path.resolve())
    p = command("probe", ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path_str])
    if p is None:
        return finalize()
    try:
        probe = json.loads(p.stdout)
        videos = [s for s in probe.get("streams", []) if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")]
        audios = [s for s in probe.get("streams", []) if s.get("codec_type") == "audio"]
    except (ValueError, TypeError, KeyError) as exc:
        record("probe", False, error=str(exc))
        return finalize()
    record("probe", bool(videos), video_stream_count=len(videos), audio_stream_count=len(audios))
    if not videos:
        return finalize()
    vs = videos[0]
    record("primary_video_dimensions", vs.get("width") == width and vs.get("height") == height,
           actual=[vs.get("width"), vs.get("height")], expected=[width, height])
    record("single_video_stream", len(videos) == 1, count=len(videos))
    if len(audios) > 1:
        flags.append({"type": "extra_audio_streams", "count": len(audios), "note": "inspect all alternate tracks before release"})
    record("audio_presence", bool(audios) or not require_audio, required=require_audio)
    dur = read_float(vs.get("duration")) or read_float(probe.get("format", {}).get("duration"))
    frameproc = command("cfr_timestamps", ["ffprobe", "-v", "error", "-select_streams", str(vs["index"]), "-show_frames",
                                            "-show_entries", "frame=best_effort_timestamp",
                                            "-of", "json", path_str])
    if frameproc:
        try:
            framecheck = check_cfr(json.loads(frameproc.stdout).get("frames", []), vs.get("time_base"), fps)
        except (ValueError, TypeError) as exc:
            framecheck = {"ok": False, "error": str(exc)}
        checks["cfr_timestamps"] = framecheck
        count = framecheck.get("frames")
        if count is not None:
            record("expected_frame_count", expected_frames is None or expected_frames == count,
                   actual=count, expected=expected_frames)
            if framecheck.get("span_plus_frame_s") is not None:
                dur = framecheck["span_plus_frame_s"]
    # Independently decode every video/audio stream. A corrupt frame fails regardless of metadata.
    d = command("full_decode", ["ffmpeg", "-nostdin", "-hide_banner", "-v", "error", "-xerror",
                                "-i", path_str, "-map", "0:v?", "-map", "0:a?", "-f", "null", "-"])
    if d is not None:
        record("full_decode", True)

    # Visual diagnostics are *flags*, not fail/pass acceptance of animation quality.
    d = command("visual_diagnostics", ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-v", "info",
                                     "-i", path_str, "-map", f"0:{vs['index']}", "-an",
                                     "-vf", "scdet=t=10,freezedetect=n=-60dB:d=0.5,blackdetect=d=0.25:pix_th=0.10",
                                     "-f", "null", "-"])
    if d is not None:
        record("visual_diagnostics", True, scene_threshold=10, freeze_duration_s=0.5, black_duration_s=0.25)
        for m in re.finditer(r"lavfi\.scd\.time:\s*([0-9.e+-]+)", d.stderr):
            t = read_float(m.group(1))
            if t is not None:
                flags.append({"type": "scene_cut", "time_s": t, "note": "compare to authored edit list"})
        for interval in events(d.stderr, "lavfi.freezedetect.freeze_start", "lavfi.freezedetect.freeze_end", dur):
            flags.append({"type": "freeze", **interval, "note": "intentional held pose vs unwanted freeze"})
        # blackdetect logs start/end/duration in one line, including end-of-file handling.
        for m in re.finditer(r"black_start:([0-9.e+-]+)\s+black_end:([0-9.e+-]+)\s+black_duration:([0-9.e+-]+)", d.stderr):
            t0, t1, dt = map(float, m.groups())
            flags.append({"type": "black", "start_s": t0, "end_s": t1, "duration_s": dt, "note": "inspect deliberate darkness"})
    for i, au in enumerate(audios):
        k = f"audio_{i}_diagnostics"
        d = command(k, ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-v", "info",
                        "-i", path_str, "-map", f"0:{au['index']}", "-vn",
                        "-af", f"silencedetect=n={silence_db}dB:d={silence_duration},ebur128=peak=true:framelog=verbose,astats=metadata=0:reset=0",
                        "-f", "null", "-"])
        if d is None:
            continue
        log = d.stderr
        # Overall astats section's last value. EBU R128 explicitly measures oversampled true peak.
        sample_peak = last_number(log, r"Peak level dB:\s*([+-]?(?:inf|\d+(?:\.\d+)?))")
        summary = log.rsplit("Summary:", 1)[-1]
        true_peak = last_number(summary, r"True peak:\s*\n\s*Peak:\s*([+-]?(?:inf|\d+(?:\.\d+)?))")
        loudness = last_number(summary, r"\bI:\s*([+-]?(?:inf|\d+(?:\.\d+)?))\s*LUFS")
        # -inf is valid silence (None in JSON), not a missing metric.
        silent_peak = bool(re.search(r"True peak:\s*\n\s*Peak:\s*-inf\b", summary, flags=re.I))
        peak_ok = (true_peak is not None and true_peak <= peak_limit_db) or silent_peak
        sample_ok = sample_peak is None or sample_peak < 0
        record(k, peak_ok and sample_ok,
               true_peak_dbtp=true_peak, sample_peak_dbfs=sample_peak,
               integrated_loudness_lufs=loudness, all_silent=silent_peak,
               true_peak_limit_dbtp=peak_limit_db, sample_peak_below_full_scale=sample_ok)
        if not peak_ok:
            flags.append({"type": "audio_peak", "stream": i, "true_peak_dbtp": true_peak, "note": "repair loudness/headroom or verify missing measurement"})
        if silent_peak:
            flags.append({"type": "all_silent_audio", "stream": i})
        a_dur = read_float(au.get("duration"))
        if a_dur is None:
            flags.append({"type": "audio_duration_metadata_missing", "stream": i})
        for interval in events(log, "silence_start", "silence_end", a_dur):
            flags.append({"type": "silence", "stream": i, **interval, "note": "verify planned beat, no speech truncation"})
        if dur is not None and a_dur is not None:
            delta = abs(dur - a_dur)
            tol = max(0.08, float(2/fps))
            record(f"audio_{i}_duration", delta <= tol, video_s=dur, audio_s=a_dur, delta_s=delta, tolerance_s=tol)
        ast = read_float(au.get("start_time"))
        vst = read_float(vs.get("start_time"))
        if ast is not None and vst is not None:
            delta = abs(ast-vst)
            tol = max(0.08, float(2/fps))
            record(f"audio_{i}_start_offset", delta <= tol, video_start_s=vst, audio_start_s=ast, delta_s=delta, tolerance_s=tol)
    return finalize()


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("video", type=Path)
    p.add_argument("--fps", type=Fraction, default=Fraction(24))
    p.add_argument("--width", type=int, default=720)
    p.add_argument("--height", type=int, default=1280)
    p.add_argument("--expected-frames", type=int)
    p.add_argument("--allow-no-audio", action="store_true")
    p.add_argument("--peak-limit-db", type=float, default=-1.0)
    p.add_argument("--silence-db", type=float, default=-40)
    p.add_argument("--silence-duration", type=float, default=.3)
    p.add_argument("--timeout", type=float, default=180)
    p.add_argument("--json", type=Path, help="save JSON to this path (otherwise stdout only)")
    a = p.parse_args(argv)
    if a.fps <= 0 or a.width <= 0 or a.height <= 0 or a.timeout <= 0 or a.silence_duration <= 0 or (a.expected_frames is not None and a.expected_frames < 1):
        p.error("expected positive fps, geometry, timeout, silence duration and frame count")
    report = audit(a.video, fps=a.fps, width=a.width, height=a.height, expected_frames=a.expected_frames,
                   require_audio=not a.allow_no_audio, peak_limit_db=a.peak_limit_db,
                   silence_db=a.silence_db, silence_duration=a.silence_duration, timeout=a.timeout)
    s = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)+"\n"
    if a.json:
        a.json.write_text(s, encoding="utf-8")
    else:
        print(s, end="")
    return 0 if report["mechanical_status"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
