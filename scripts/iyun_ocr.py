"""Produce raw OCR review files for this Seder Dach printing.

Run from the repository root. See README for the Hebrew model and dependencies.
This produces intermediate files only. Do not overwrite edited transcriptions.
"""

import argparse
import concurrent.futures as cf
import os
import subprocess
from pathlib import Path

import cv2
import fitz
import numpy as np

cv2.setNumThreads(1)

os.environ["OMP_THREAD_LIMIT"] = "1"
# Source page and regions in reading order. Coordinates in PDF points are
# top, bottom and optionally left, right. b = body, g = grey context,
# n = reference block and h = grey reference block. Mixed lines are
# reconciled by hand in iyun_sources.json. Page 35 has a printed key.
zones = {}


def add(n, *regions):
    zones[n] = []
    for z in regions:
        tag, t, b, *xs = z.split()
        l, r = map(float, xs or [25, 407])
        zones[n].append((tag, l, float(t), r, float(b)))


add(36, "g 68 446", "b 448 609")
add(37, "b 68 611")
add(38, "b 70 347", "g 351 609")
add(39, "g 70 112", "b 117 364", "n 382 610")
add(40, "b 73 222", "g 226 307", "h 321 397", "n 410 516", "h 517 610")
add(41, "g 44 271", "b 274 606")
add(42, "b 45 119", "g 121 594")
add(43, "g 70 334", "b 335 612")
add(44, "b 72 601")
add(45, "b 72 103", "g 102 599")
add(46, "g 75 300", "b 301 599")
add(47, "b 72 606")
add(48, "b 72 365", "g 366 606")
add(49, "g 71 601 216 397", "b 71 601 31 214")
add(50, "b 71 601 217 405", "b 71 601 29 214")
add(51, "b 71 601 217 403", "b 71 110 30 215", "g 111 601 30 215")
add(52, "g 67 110", "b 118 500", "n 516 571", "h 579 601")
add(53, "b 68 209", "g 211 422", "n 438 455", "h 457 559", "h 571 601")
add(54, "g 68 203", "b 252 556", "n 572 594")
add(55, "b 70 563", "n 580 602")
add(56, "b 70 557", "h 562 602")
add(
    57,
    "g 89 199",
    "b 200 379",
    "h 413 574 217 391",
    "h 586 614 217 391",
    "h 413 434 38 216",
    "n 435 614 38 216",
)
add(58, "b 55 515 48 396", "n 534 613 218 400", "n 534 613 38 217")
add(59, "b 54 484 32 385", "n 496 613 213 391", "n 496 613 32 212")
add(60, "b 55 505 50 398", "n 521 613 218 399", "n 521 613 43 216")
add(77, "b 58 518 23 389", "n 540 615 23 389")
add(78, "b 58 497 41 404", "n 512 581 41 404", "n 589 618 41 404")
add(79, "b 58 553", "n 578 618")
add(
    80,
    "g 93 443 222 421",
    "b 444 470 222 421",
    "b 95 471 30 219",
    "h 477 572 222 421",
    "h 477 487 22 219",
    "n 487 570 22 219",
)
add(
    81,
    "b 89 148 213 405",
    "g 149 460 213 405",
    "g 89 460 14 212",
    "n 469 479 213 406",
    "h 479 571 213 406",
    "h 469 571 14 212",
)
add(82, "g 54 143", "b 144 344", "g 401 563", "n 579 606")
add(83, "g 54 426 218 424", "b 427 563 218 416", "b 54 128 15 215", "g 129 563 15 215")
add(84, "g 60 367 217 418", "b 368 559 217 418", "b 60 559 15 216")
add(85, "b 60 555 218 418", "b 60 555 15 217")
add(86, "b 60 301 217 415", "g 308 555 217 415", "g 60 555 15 216")
add(87, "g 62 235", "b 236 401", "h 415 535", "n 535 605")
add(88, "b 62 409", "g 414 507", "n 525 604")
add(89, "g 59 490", "b 491 619")
add(90, "b 54 615")
add(91, "b 51 568", "g 568 615")


def run(task, root, models):
    i, j = task
    tag, l, t, r, b = zones[i][j]
    img = cv2.imread(str(root / f"p{i}.png"), 0)[
        round(4 * t) : round(4 * b), round(4 * l) : round(4 * r)
    ]
    # Increase contrast and enlarge the smallest type before recognition.
    ink = 255 - img
    val = max(20, np.percentile(ink, 97))
    if i in (80, 81, 91) and tag in "gh" or (i, j) in [(91, 1), (40, 4), (81, 3), (80, 5)]:
        amount = cv2.dilate(ink, np.ones((21, 21), np.uint8))
        val = np.maximum(40, amount.astype(float))
    s = 1.35 if tag in "nh" or i in range(80, 87) else 1
    img = np.uint8(np.clip(255.0 - ink.astype(float) * 255 / val, 0, 255))
    img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    img = cv2.copyMakeBorder(img, 24, 24, 24, 24, cv2.BORDER_CONSTANT, value=255)
    name = str(root / f"{i}-{j}")
    cv2.imwrite(name + ".png", img)
    subprocess.run(
        [
            "tesseract",
            name + ".png",
            name,
            "--tessdata-dir",
            str(models),
            "-l",
            "heb",
            "--psm",
            "6",
            "-c",
            "tessedit_create_txt=1",
            "-c",
            "tessedit_create_tsv=1",
        ],
        check=True,
    )
    print(i, j, tag, len(Path(name + ".txt").read_text()), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path, help="Directory containing heb.traineddata")
    parser.add_argument("output", type=Path, help="Directory for raw crops, text and TSV")
    parser.add_argument(
        "pages", nargs="*", type=int, choices=None, help="Optional subset of PDF pages"
    )
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    tasks = []
    with fitz.open("books/iyun.pdf") as pdf:
        for i in args.pages or zones:
            if i not in zones:
                parser.error(f"No OCR regions defined on page {i}")
            pix = pdf[i - 1].get_pixmap(matrix=fitz.Matrix(4, 4), colorspace=fitz.csGRAY)
            pix.save(str(args.output / f"p{i}.png"))
            tasks.extend((i, j) for j in range(len(zones[i])))
    with cf.ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda task: run(task, args.output, args.models), tasks))
