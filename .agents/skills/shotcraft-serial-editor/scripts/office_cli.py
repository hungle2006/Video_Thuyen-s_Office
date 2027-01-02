"""Local film QC and read-only GitHub run lookup. No render or network writes."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from validate_board import validate

SHA = re.compile(r"^[a-f0-9]{64}$")
COMMIT = re.compile(r"^[a-f0-9]{40}$")
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
RUN = re.compile(r"^[1-9][0-9]*$")


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def command(argv, timeout=120):
    return subprocess.run(argv, capture_output=True, text=True, timeout=timeout, check=True)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def check_media(path, sha, frames, fps, width, height):
    if not SHA.fullmatch(sha) or digest(path) != sha:
        raise ValueError("media SHA-256 mismatch")
    probe = json.loads(command(["ffprobe", "-v", "error", "-select_streams", "v:0",
                                "-count_frames", "-show_entries",
                                "stream=width,height,avg_frame_rate,nb_read_frames",
                                "-of", "json", str(path)]).stdout)["streams"]
    if len(probe) != 1:
        raise ValueError("expected one primary video stream")
    stream = probe[0]
    a, b = map(int, stream["avg_frame_rate"].split("/"))
    if not b or a != fps*b or int(stream["nb_read_frames"]) != frames:
        raise ValueError("frame count or FPS mismatch")
    if (stream["width"], stream["height"]) != (width, height):
        raise ValueError("resolution mismatch")
    log = command(["ffmpeg", "-hide_banner", "-nostdin", "-xerror", "-i", str(path),
                   "-map", "0:v:0", "-vf", "freezedetect=n=-50dB:d=0.8,blackdetect=d=0.3:pix_th=0.10",
                   "-an", "-f", "null", "-"]).stderr
    flags = len(re.findall(r"freeze_start:", log)) + len(re.findall(r"black_start:", log))
    return {"frames": frames, "fps": fps, "sha256": sha,
            "freeze_or_black_flags": flags, "decode": "PASS"}


def run_status(repo, run, head, attempt):
    if not REPO.fullmatch(repo) or not RUN.fullmatch(str(run)) or not COMMIT.fullmatch(head):
        raise ValueError("invalid GitHub repository, run or commit")
    if type(attempt) is not int or attempt < 1:
        raise ValueError("invalid run attempt")
    info = json.loads(command(["gh", "api", f"repos/{repo}/actions/runs/{run}"]).stdout)
    if (str(info["id"]) != str(run) or info["head_sha"] != head
            or info["run_attempt"] != attempt or info["repository"]["full_name"] != repo):
        raise ValueError("GitHub run identity mismatch")
    return {"repo": repo, "run_id": str(run), "head_sha": head, "attempt": attempt,
            "status": info["status"], "conclusion": info["conclusion"],
            "url": f"https://github.com/{repo}/actions/runs/{run}",
            "film_accepted": False}


def board_status(board, receipts, media_root, width, height, verify=False):
    validate(board)
    if not isinstance(receipts, dict):
        raise ValueError("receipts must be a shot-ID object")
    known = {s["id"] for s in board["shots"]}
    if set(receipts) - known:
        raise ValueError("unknown shot receipts")
    root = Path(media_root).resolve()
    rows = []
    for s in board["shots"]:
        ident = s["id"]
        r = receipts.get(ident, {})
        state = "HOLD" if s["route"] == "hold" else "MISSING"
        row = {"id": ident, "route": s["route"], "state": state}
        if r:
            if r.get("state") in ("queued", "running", "failed"):
                row["state"] = "REPORTED_" + r["state"].upper()
                row["provider_verified"] = False
            elif r.get("state") == "rendered":
                try:
                    # Constrain all media lookups to the supplied private media directory.
                    p = (root / r["file"]).resolve()
                    if not p.is_relative_to(root) or not p.is_file():
                        raise ValueError("media outside private root or missing")
                    if not verify:
                        row["state"] = "UNVERIFIED_MEDIA"
                    else:
                        qc = check_media(p, r["sha256"], s["end_frame"]-s["start_frame"],
                                         board["fps"], width, height)
                        row.update(qc)
                        row["state"] = "REVIEW_FLAGS" if qc["freeze_or_black_flags"] else "TECHNICAL_PASS"
                except (KeyError, TypeError, ValueError, OSError, subprocess.SubprocessError) as exc:
                    row["state"] = "QC_FAILED"
                    row["error"] = type(exc).__name__
            else:
                row["state"] = "INVALID_RECEIPT"
        rows.append(row)
    good = sum(r["state"] == "TECHNICAL_PASS" for r in rows)
    return {"status": "READY_FOR_HUMAN_REVIEW" if good == len(rows) else "INCOMPLETE",
            "total_shots":len(rows), "technical_pass":good,
            "remaining":[r["id"] for r in rows if r["state"] != "TECHNICAL_PASS"],
            "shots":rows, "film_accepted":False, "dispatch":False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="action", required=True)
    for name in ("status", "check"):
        s = sub.add_parser(name)
        s.add_argument("board")
        s.add_argument("--receipts", help="private JSON mapping shot IDs to receipts")
        s.add_argument("--media-root", default=".")
        s.add_argument("--width", type=int, default=720)
        s.add_argument("--height", type=int, default=1280)
    g = sub.add_parser("github-run")
    g.add_argument("--repo", required=True)
    g.add_argument("--run-id", required=True)
    g.add_argument("--head", required=True)
    g.add_argument("--attempt", required=True, type=int)
    args = p.parse_args()
    if args.action == "github-run":
        out = run_status(args.repo, args.run_id, args.head, args.attempt)
    else:
        out = board_status(read_json(args.board), read_json(args.receipts) if args.receipts else {},
                           args.media_root, args.width, args.height, args.action == "check")
    print(json.dumps(out, indent=2))
    if args.action == "check" and out["status"] != "READY_FOR_HUMAN_REVIEW":
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
