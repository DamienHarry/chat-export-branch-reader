"""Generate two local ZIPs of invented conversations for follow-mode experiments."""

import argparse
import json
import zipfile
from pathlib import Path

SOURCE = Path(__file__).resolve().parent


def encoded(item):
    return json.dumps(item, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def write_pair_member(zip_path, size, later):
    rows = json.loads((SOURCE / ("after.json" if later else "before.json")).read_bytes())
    target = encoded(next(item for item in rows if item.get("conversation_id") == "hall"))
    user = {
        "author": {"role": "user"},
        "content": {"content_type": "text", "parts": ["🌊𠮷我们", "x" * 131072]},
    }
    filler = encoded({
        "title": "Fictional route map",
        "id": "ID01234567",
        "current_node": "q",
        "mapping": {"q": {"parent": None, "message": user}},
    })
    # Account for a second, empty part, outer brackets and a comma per filler.
    count, gap = divmod(size - 4 - len(target), len(filler) + 1)
    position = count - 17 if later else 3

    def member(name):
        info = zipfile.ZipInfo("local/" + name)
        info.compress_type = zipfile.ZIP_DEFLATED
        return info

    with zipfile.ZipFile(zip_path, "x") as bundle:
        bundle.writestr(member("conversations-0002.json"), b"[]")
        with bundle.open(member("conversations-0003.json"), "w") as stream:
            stream.write(b"[")
            for i in range(count + 1):
                if i:
                    stream.write(b",")
                message = target if i == position else filler.replace(
                    b"ID01234567", f"ID{i:08d}".encode("ascii")
                )
                stream.write(message)
            stream.write(b" " * gap + b"]")
    with zipfile.ZipFile(zip_path) as check:
        assert sum(entry.file_size for entry in check.infolist()) == size
    print(f"{zip_path.name} · {count + 1:,} entries · part 2 · row {position + 1:,}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="new output folder, must not exist yet")
    parser.add_argument("--mib", type=int, default=80, help="4–512 MiB of uncompressed JSON per ZIP")
    args = parser.parse_args()
    if not 4 <= args.mib <= 512:
        parser.error("Choose a size from 4 to 512 MiB.")
    if args.folder.exists():
        parser.error("Please choose a new folder. Existing paths are never replaced.")
    args.folder.mkdir(parents=True, exist_ok=False)
    for side in ("A", "B"):
        write_pair_member(args.folder / (side + ".zip"), args.mib * 2**20, side == "B")
    print("In Compare two exports, enable Follow a phrase from A. Enter 18:30 and read A, then B.")
    print("Expect one matched chat and an edited answer at 19:30.")


if __name__ == "__main__":
    main()
