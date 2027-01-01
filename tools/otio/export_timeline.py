"""Optional OpenTimelineIO exporter. Requires the official installed OTIO 0.18.x.
Exports cut references only; no network, render, mix, or approval."""
import argparse
import hashlib
import json
from pathlib import Path
import re

UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
SHA = re.compile(r"^[0-9a-f]{64}$")

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def verified_media(root, asset, suffix):
    item_id = asset.get("assetId", "")
    require(isinstance(item_id, str) and UUID.fullmatch(item_id), "Invalid asset ID")
    require(isinstance(asset.get("sha256"), str) and SHA.fullmatch(asset["sha256"]), "Invalid SHA")
    path = root / (item_id + suffix)
    require(path.is_file() and not path.is_symlink() and path.stat().st_nlink == 1, "Media missing or not private regular file")
    require(path.stat().st_size == asset.get("bytes") and 0 < asset["bytes"] <= 2 * 1024**3, "Byte count mismatch")
    with path.open("rb") as handle:
        actual = hashlib.file_digest(handle, "sha256").hexdigest()
    require(actual == asset["sha256"], "Media SHA mismatch")
    return path

def manifest_digest(manifest):
    payload={key:value for key,value in manifest.items() if key!="manifestSha256"}
    return hashlib.sha256(json.dumps(payload,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode("utf8")).hexdigest()

def build_timeline(manifest, media_dir):
    import opentimelineio as otio
    require(manifest.get("schemaVersion") == 1 and manifest.get("kind") == "office-editorial-cut", "Unsupported editorial manifest")
    require(manifest.get("manifestSha256")==manifest_digest(manifest),"Manifest digest mismatch")
    fps = manifest.get("fps")
    require(type(fps) is int and fps in (24,25,30,60), "Invalid frame rate")
    shots = manifest.get("shots")
    require(isinstance(shots, list) and 1 <= len(shots) <= 60, "Invalid shot list")
    root = Path(media_dir).resolve(strict=True)
    timeline = otio.schema.Timeline(name=manifest.get("title","Editorial cut"))
    track = otio.schema.Track(name="Approved video cuts",kind=otio.schema.TrackKind.Video)
    total=0
    seen=set()
    for shot in shots:
        identifier=shot.get("shotId","")
        require(isinstance(identifier,str) and UUID.fullmatch(identifier) and identifier not in seen,"Invalid or repeated shot ID")
        seen.add(identifier)
        frames=shot.get("durationFrames")
        duration_ms=shot.get("sourceDurationMs")
        require(type(frames) is int and 0 < frames <= 600 * fps and type(duration_ms) is int and 0 < duration_ms <= 600000,"Invalid duration")
        require(shot.get("requiresPadding") is False and (duration_ms+1)*fps >= frames*1000,"Shot requires padding; normalize explicitly first")
        path=verified_media(root,shot,".mp4")
        reference=otio.schema.ExternalReference(target_url=path.as_uri())
        clip=otio.schema.Clip(name=identifier,media_reference=reference,source_range=otio.opentime.TimeRange(
            otio.opentime.RationalTime(0,fps),otio.opentime.RationalTime(frames,fps)))
        clip.metadata["office"]={"versionId":shot["versionId"],"sha256":shot["sha256"]}
        track.append(clip);total+=frames
    require(total == manifest.get("durationFrames") and total <= 600*fps,"Timeline duration mismatch")
    timeline.tracks.append(track)
    dialogue=manifest.get("dialogue")
    if dialogue is not None:
        require(dialogue.get("mode") in ("replace","mix"),"Unknown dialogue mode")
        path=verified_media(root,dialogue,".wav")
        duration=dialogue.get("durationMs")
        require(type(duration) is int and 0 < duration and duration*fps <= total*1000,"Invalid dialogue duration")
        audio=otio.schema.Track(name="Dialogue reference (final mix not recreated)",kind=otio.schema.TrackKind.Audio)
        audio.append(otio.schema.Clip(name="Dialogue",media_reference=otio.schema.ExternalReference(target_url=path.as_uri()),
            source_range=otio.opentime.TimeRange(otio.opentime.RationalTime(0,fps),otio.opentime.RationalTime(duration*fps/1000,fps))))
        timeline.tracks.append(audio)
    timeline.metadata["office"]={"episodeId":manifest.get("episodeId"),"finalMixRecreated":False,"publicationAuthorized":False}
    return timeline

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("manifest",type=Path)
    parser.add_argument("--media-dir",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    require(args.manifest.stat().st_size <= 1024*1024,"Manifest too large")
    manifest=json.loads(args.manifest.read_text(encoding="utf8"))
    timeline=build_timeline(manifest,args.media_dir)
    import opentimelineio as otio
    data=otio.adapters.write_to_string(timeline,adapter_name="otio_json")
    # Round-trip official parser before publishing the new local file.
    restored=otio.adapters.read_from_string(data,adapter_name="otio_json")
    require(restored.duration().to_frames(manifest["fps"]) == manifest["durationFrames"],"OTIO round-trip duration mismatch")
    with args.output.open("x",encoding="utf8") as out:
        out.write(data)
    print("Verified local OTIO editorial cut, not the final audio mix")

if __name__=="__main__":
    main()
