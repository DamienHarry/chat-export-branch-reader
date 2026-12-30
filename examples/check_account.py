"""Compare a fixed set of shuffled, mixed-provider archives with an independent path walk."""
import argparse
from itertools import takewhile
import json
from pathlib import Path
from random import Random
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def ancestry(parents, endpoint):
    path = []
    while endpoint is not None:
        path.append(endpoint)
        endpoint = parents[endpoint]
    return path[::-1]


def trial(key, account, rng):
    size = rng.randint(4, 21)
    parents = [None] + [rng.randrange(i) for i in range(1, size)]
    left = rng.randrange(size)
    right = rng.randrange(size)
    if key % 4 == 0:
        right = left
    change = rng.randrange(size) if key % 3 else None
    before, after = ancestry(parents, left), ancestry(parents, right)
    prefix = sum(1 for _ in takewhile(lambda pair: pair[0] == pair[1], zip(before, after)))
    unchanged = before.index(change) if change in before[:prefix] else prefix
    if before == after:
        kind = "same" if change is None else "changed" if change in before else "side"
    elif before == after[:len(before)]:
        kind = "longer"
    elif after == before[:len(after)]:
        kind = "cut"
    else:
        kind = "branch"
    wanted = dict(kind=kind, lengthA=len(before), lengthB=len(after),
                  shared=prefix, unchanged=unchanged)
    moved = dict(movedOff=len(set(before) - set(after)), movedOn=len(set(after) - set(before)),
                 edited=int(change is not None), kept=size - int(change is not None))
    identity = "same-id-" + str(key)
    title = "Shared title"
    # Both providers have the same conversation and message key strings.
    def build(second):
        rows = []
        for i, parent in enumerate(parents):
            body = "SYNTHETIC-TEXT-" + str(i) + (" revised" if second and change == i else "")
            parent_id = None if parent is None else str(parent)
            if account:
                rows.append(dict(uuid=str(i), sender="assistant" if i % 2 else "human",
                                 parent_message_uuid=parent_id,
                                 content=[{"type": "text", "text": body}]))
            else:
                rows.append((str(i), {"parent": parent_id,
                            "message": {"author": {"role": "assistant" if i % 2 else "user"},
                                        "content": {"content_type": "text", "parts": [body]}}}))
        rng.shuffle(rows)
        tip = str(right if second else left)
        if account:
            return dict(name=title, uuid=identity, chat_messages=rows, current_leaf_message_uuid=tip)
        return dict(title=title, id=identity, mapping=dict(rows), current_node=tip)
    return build(False), build(True), wanted, moved


def check(count, cli):
    if not 1 <= count <= 2000:
        raise ValueError("Choose between 1 and 2,000 pairs")
    rng = Random(48231)
    cases = [trial(i, account, rng) for i in range(count) for account in (False, True)]
    orders = [rng.sample(range(len(cases)), len(cases)) for _ in range(2)]
    with tempfile.TemporaryDirectory() as folder:
        zips = [Path(folder) / (label + ".zip") for label in ("A", "B")]
        for j, filename in enumerate(zips):
            docs = [cases[i][j] for i in orders[j]]
            with zipfile.ZipFile(filename, "w", zipfile.ZIP_DEFLATED) as out:
                out.writestr("archive/conversations.json", json.dumps(docs))
                out.writestr("other.txt", "SYNTHETIC-IGNORED")
        result = subprocess.run(["node", str(cli), *map(str, zips), "--rows"],
                                check=True, capture_output=True, timeout=75)
        assert not result.stderr
        for private in (b"Shared title", b"same-id-", b"SYNTHETIC", b"A.zip", b"B.zip"):
            assert private not in result.stdout
        report = json.loads(result.stdout)
    assert report["matched"] == len(cases) == len(report["rows"])
    seen = set()
    for item in report["rows"]:
        i = orders[0][item["a"][1] - 1]
        assert i not in seen and i == orders[1][item["b"][1] - 1]
        seen.add(i)
        _, _, wanted, moved = cases[i]
        for field, value in wanted.items():
            assert item[field] == value, (i, field, item[field], value)
        for field, value in moved.items():
            assert item["messages"][field] == value, (i, field, item["messages"][field], value)
    print(f"Checked {count} colliding IDs across {len(seen)} chat pairs, both archives shuffled.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pairs", type=int, default=128)
    parser.add_argument("--cli", type=Path, default=ROOT / "dist/compare.cjs")
    args = parser.parse_args()
    check(args.pairs, args.cli.resolve())
