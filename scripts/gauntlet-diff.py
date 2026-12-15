#!/usr/bin/env python3
"""Compare two gauntlet capture directories screenshot by screenshot.

    python3 scripts/gauntlet-diff.py gauntlet/round-0 gauntlet/latest

Prints, per PNG, the mean absolute channel difference (0-255) and the share of
pixels whose max channel difference exceeds 24. Used to prove refactors are
visually neutral.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def main(a: str, b: str) -> int:
    left, right = Path(a), Path(b)
    worst = 0.0
    for path in sorted(left.glob('*.png')):
        other = right / path.name
        if not other.exists():
            print(f'{path.name}: missing in {right}')
            worst = max(worst, 100.0)
            continue
        x = np.asarray(Image.open(path).convert('RGB'), dtype=np.int16)
        y = np.asarray(Image.open(other).convert('RGB'), dtype=np.int16)
        if x.shape != y.shape:
            print(f'{path.name}: size {x.shape} vs {y.shape}')
            worst = max(worst, 100.0)
            continue
        d = np.abs(x - y)
        changed = float((d.max(axis=2) > 24).mean() * 100)
        worst = max(worst, changed)
        print(f'{path.name}: mean {d.mean():.2f}  changed>24 {changed:.2f}%')
    print(f'worst changed share: {worst:.2f}%')
    return 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:3]))
