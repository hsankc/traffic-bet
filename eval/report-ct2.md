# CT2 · DEMO vehicle counting

10 recorded clips on AMD Ryzen 7 5700U with Radeon Graphics, one camera at a time. Human totals cover 0/10 clips.

No 12-thread grid setting leaves 25% of the frame interval free on every clip. See the [lower-thread full-clip check](#lower-thread-full-clip-check).
Accuracy and MAE require human totals in `eval/truth.json`. The throughput choice, when available, maximizes worst-clip headroom.

## Full-clip grid

The first configuration uses `model=s threads=12 nms-iou=0.45 tracker=v1 classes=2,3,5,7 min-score-moto=0.3 fps=8 upscale=1 min-score=0.3 anchor=center max-step=0.0938 max-missed=4 min-hits=1`. The table lists the varied settings. See the [CT2 handoff](../collab/HANDOFF.md#ct2--dense-traffic-counting) for separate full-clip thread trials on the demo PC.

All runs use 12 intra-op threads, one inter-op thread and full graph optimization. Frame delivery, YOLOX preprocessing and inference, class-aware NMS, evidence rounding and the growing-window recount are timed. Model and decoder startup are excluded. The decoder limits input width to 640 px. Variants at the same model and FPS share inference on identical frames.

Real-time requires every clip mean to fit the frame interval. The 25% reserve allows 93.75 ms/frame at 8 fps or 75 ms/frame at 10 fps. Overall mean is frame-weighted. MAE gives each labeled clip equal weight.

| Model | FPS | NMS IoU | Tracker | MAE | Mean ms/frame | Slowest ms/frame | Headroom | Real-time |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 0.45 | v1 | — | 206.3 | 264.2 | -111.3% | no |
| s | 8 | 0.45 | iou-v2 | — | 206.1 | 264.0 | -111.2% | no |
| s | 8 | 0.6 | v1 | — | 205.6 | 263.8 | -111.1% | no |
| s | 8 | 0.6 | iou-v2 | — | 206.0 | 263.8 | -111.1% | no |
| s | 10 | 0.45 | v1 | — | 202.9 | 324.6 | -224.6% | no |
| s | 10 | 0.45 | iou-v2 | — | 203.1 | 324.2 | -224.2% | no |
| s | 10 | 0.6 | v1 | — | 202.0 | 323.8 | -223.8% | no |
| s | 10 | 0.6 | iou-v2 | — | 202.6 | 324.1 | -224.1% | no |
| tiny | 8 | 0.45 | v1 | — | 72.9 | 153.3 | -22.7% | no |
| tiny | 8 | 0.45 | iou-v2 | — | 72.8 | 152.9 | -22.3% | no |
| tiny | 8 | 0.6 | v1 | — | 72.5 | 152.8 | -22.2% | no |
| tiny | 8 | 0.6 | iou-v2 | — | 72.9 | 152.8 | -22.2% | no |
| tiny | 10 | 0.45 | v1 | — | 70.5 | 123.5 | -23.5% | no |
| tiny | 10 | 0.45 | iou-v2 | — | 70.5 | 124.0 | -24.0% | no |
| tiny | 10 | 0.6 | v1 | — | 70.0 | 123.3 | -23.3% | no |
| tiny | 10 | 0.6 | iou-v2 | — | 70.3 | 124.8 | -24.8% | no |

### id-yogya-gambiran-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 160 | 0.45 | v1 | 5 | — | — | 218.8 | no |
| s | 8 | 160 | 0.45 | iou-v2 | 5 | — | — | 218.4 | no |
| s | 8 | 160 | 0.6 | v1 | 5 | — | — | 218.1 | no |
| s | 8 | 160 | 0.6 | iou-v2 | 5 | — | — | 218.2 | no |
| s | 10 | 200 | 0.45 | v1 | 5 | — | — | 173.6 | no |
| s | 10 | 200 | 0.45 | iou-v2 | 5 | — | — | 173.2 | no |
| s | 10 | 200 | 0.6 | v1 | 5 | — | — | 173.2 | no |
| s | 10 | 200 | 0.6 | iou-v2 | 5 | — | — | 173.2 | no |
| tiny | 8 | 160 | 0.45 | v1 | 5 | — | — | 153.3 | no |
| tiny | 8 | 160 | 0.45 | iou-v2 | 5 | — | — | 152.9 | no |
| tiny | 8 | 160 | 0.6 | v1 | 5 | — | — | 152.8 | no |
| tiny | 8 | 160 | 0.6 | iou-v2 | 5 | — | — | 152.8 | no |
| tiny | 10 | 200 | 0.45 | v1 | 5 | — | — | 122.2 | no |
| tiny | 10 | 200 | 0.45 | iou-v2 | 5 | — | — | 121.9 | no |
| tiny | 10 | 200 | 0.6 | v1 | 5 | — | — | 121.9 | no |
| tiny | 10 | 200 | 0.6 | iou-v2 | 5 | — | — | 121.9 | no |

### id-yogya-kyaimojo-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 160 | 0.45 | v1 | 1 | — | — | 264.2 | no |
| s | 8 | 160 | 0.45 | iou-v2 | 1 | — | — | 264.0 | no |
| s | 8 | 160 | 0.6 | v1 | 1 | — | — | 263.8 | no |
| s | 8 | 160 | 0.6 | iou-v2 | 1 | — | — | 263.8 | no |
| s | 10 | 200 | 0.45 | v1 | 1 | — | — | 174.7 | no |
| s | 10 | 200 | 0.45 | iou-v2 | 1 | — | — | 174.5 | no |
| s | 10 | 200 | 0.6 | v1 | 1 | — | — | 174.4 | no |
| s | 10 | 200 | 0.6 | iou-v2 | 1 | — | — | 174.4 | no |
| tiny | 8 | 160 | 0.45 | v1 | 0 | — | — | 66.0 | yes |
| tiny | 8 | 160 | 0.45 | iou-v2 | 0 | — | — | 65.8 | yes |
| tiny | 8 | 160 | 0.6 | v1 | 0 | — | — | 65.7 | yes |
| tiny | 8 | 160 | 0.6 | iou-v2 | 0 | — | — | 65.7 | yes |
| tiny | 10 | 200 | 0.45 | v1 | 0 | — | — | 65.5 | yes |
| tiny | 10 | 200 | 0.45 | iou-v2 | 0 | — | — | 65.2 | yes |
| tiny | 10 | 200 | 0.6 | v1 | 0 | — | — | 65.1 | yes |
| tiny | 10 | 200 | 0.6 | iou-v2 | 0 | — | — | 65.1 | yes |

### id-yogya-pingit-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 160 | 0.45 | v1 | 0 | — | — | 168.0 | no |
| s | 8 | 160 | 0.45 | iou-v2 | 0 | — | — | 167.8 | no |
| s | 8 | 160 | 0.6 | v1 | 0 | — | — | 167.3 | no |
| s | 8 | 160 | 0.6 | iou-v2 | 0 | — | — | 167.7 | no |
| s | 10 | 200 | 0.45 | v1 | 0 | — | — | 227.1 | no |
| s | 10 | 200 | 0.45 | iou-v2 | 0 | — | — | 227.0 | no |
| s | 10 | 200 | 0.6 | v1 | 0 | — | — | 226.5 | no |
| s | 10 | 200 | 0.6 | iou-v2 | 0 | — | — | 227.3 | no |
| tiny | 8 | 160 | 0.45 | v1 | 0 | — | — | 106.1 | yes |
| tiny | 8 | 160 | 0.45 | iou-v2 | 0 | — | — | 106.5 | yes |
| tiny | 8 | 160 | 0.6 | v1 | 0 | — | — | 105.8 | yes |
| tiny | 8 | 160 | 0.6 | iou-v2 | 0 | — | — | 106.7 | yes |
| tiny | 10 | 200 | 0.45 | v1 | 0 | — | — | 123.5 | no |
| tiny | 10 | 200 | 0.45 | iou-v2 | 0 | — | — | 124.0 | no |
| tiny | 10 | 200 | 0.6 | v1 | 1 | — | — | 123.3 | no |
| tiny | 10 | 200 | 0.6 | iou-v2 | 1 | — | — | 124.8 | no |

### id-yogya-terban-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 160 | 0.45 | v1 | 8 | — | — | 223.2 | no |
| s | 8 | 160 | 0.45 | iou-v2 | 9 | — | — | 222.8 | no |
| s | 8 | 160 | 0.6 | v1 | 8 | — | — | 222.6 | no |
| s | 8 | 160 | 0.6 | iou-v2 | 9 | — | — | 222.6 | no |
| s | 10 | 200 | 0.45 | v1 | 8 | — | — | 171.0 | no |
| s | 10 | 200 | 0.45 | iou-v2 | 9 | — | — | 170.8 | no |
| s | 10 | 200 | 0.6 | v1 | 8 | — | — | 170.6 | no |
| s | 10 | 200 | 0.6 | iou-v2 | 9 | — | — | 170.7 | no |
| tiny | 8 | 160 | 0.45 | v1 | 8 | — | — | 59.8 | yes |
| tiny | 8 | 160 | 0.45 | iou-v2 | 9 | — | — | 59.3 | yes |
| tiny | 8 | 160 | 0.6 | v1 | 8 | — | — | 59.2 | yes |
| tiny | 8 | 160 | 0.6 | iou-v2 | 9 | — | — | 59.2 | yes |
| tiny | 10 | 200 | 0.45 | v1 | 8 | — | — | 61.1 | yes |
| tiny | 10 | 200 | 0.45 | iou-v2 | 9 | — | — | 60.7 | yes |
| tiny | 10 | 200 | 0.6 | v1 | 8 | — | — | 60.6 | yes |
| tiny | 10 | 200 | 0.6 | iou-v2 | 9 | — | — | 60.8 | yes |

### la-i10-highland-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 20 | — | — | 200.2 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 34 | — | — | 200.0 | no |
| s | 8 | 240 | 0.6 | v1 | 20 | — | — | 200.0 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 34 | — | — | 200.1 | no |
| s | 10 | 300 | 0.45 | v1 | 19 | — | — | 162.3 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 36 | — | — | 162.1 | no |
| s | 10 | 300 | 0.6 | v1 | 19 | — | — | 162.0 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 36 | — | — | 162.3 | no |
| tiny | 8 | 240 | 0.45 | v1 | 19 | — | — | 69.4 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 34 | — | — | 69.1 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 19 | — | — | 68.9 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 34 | — | — | 69.0 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 19 | — | — | 56.4 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 34 | — | — | 56.1 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 19 | — | — | 55.8 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 34 | — | — | 55.9 | yes |

### la-i10-highland-2

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 10 | — | — | 242.6 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 17 | — | — | 241.9 | no |
| s | 8 | 240 | 0.6 | v1 | 10 | — | — | 241.7 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 17 | — | — | 241.9 | no |
| s | 10 | 300 | 0.45 | v1 | 9 | — | — | 187.1 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 19 | — | — | 187.1 | no |
| s | 10 | 300 | 0.6 | v1 | 9 | — | — | 186.9 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 19 | — | — | 187.0 | no |
| tiny | 8 | 240 | 0.45 | v1 | 9 | — | — | 83.4 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 12 | — | — | 82.8 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 9 | — | — | 82.5 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 12 | — | — | 82.4 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 9 | — | — | 59.4 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 14 | — | — | 58.9 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 9 | — | — | 58.7 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 14 | — | — | 58.8 | yes |

### la-i20-barksdale-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 5 | — | — | 204.2 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 7 | — | — | 203.9 | no |
| s | 8 | 240 | 0.6 | v1 | 5 | — | — | 203.6 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 7 | — | — | 203.7 | no |
| s | 10 | 300 | 0.45 | v1 | 5 | — | — | 196.1 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 10 | — | — | 195.5 | no |
| s | 10 | 300 | 0.6 | v1 | 5 | — | — | 195.2 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 10 | — | — | 195.4 | no |
| tiny | 8 | 240 | 0.45 | v1 | 5 | — | — | 54.5 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 6 | — | — | 54.1 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 5 | — | — | 54.0 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 6 | — | — | 54.1 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 5 | — | — | 52.6 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 6 | — | — | 52.4 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 5 | — | — | 52.4 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 6 | — | — | 52.4 | yes |

### la-i20-barksdale-2

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 10 | — | — | 184.8 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 15 | — | — | 184.5 | no |
| s | 8 | 240 | 0.6 | v1 | 10 | — | — | 184.2 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 15 | — | — | 184.3 | no |
| s | 10 | 300 | 0.45 | v1 | 11 | — | — | 324.6 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 15 | — | — | 324.2 | no |
| s | 10 | 300 | 0.6 | v1 | 11 | — | — | 323.8 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 15 | — | — | 324.1 | no |
| tiny | 8 | 240 | 0.45 | v1 | 10 | — | — | 52.2 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 11 | — | — | 52.0 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 10 | — | — | 51.8 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 11 | — | — | 52.0 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 10 | — | — | 54.9 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 11 | — | — | 54.5 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 10 | — | — | 54.4 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 11 | — | — | 54.6 | yes |

### la-us61-goodwood-1

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 19 | — | — | 190.3 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 31 | — | — | 190.9 | no |
| s | 8 | 240 | 0.6 | v1 | 19 | — | — | 189.0 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 34 | — | — | 191.0 | no |
| s | 10 | 300 | 0.45 | v1 | 19 | — | — | 186.8 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 35 | — | — | 188.4 | no |
| s | 10 | 300 | 0.6 | v1 | 20 | — | — | 186.4 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 35 | — | — | 188.2 | no |
| tiny | 8 | 240 | 0.45 | v1 | 16 | — | — | 52.7 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 25 | — | — | 53.2 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 20 | — | — | 52.3 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 32 | — | — | 53.4 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 17 | — | — | 88.1 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 28 | — | — | 89.5 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 18 | — | — | 86.8 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 31 | — | — | 87.1 | yes |

### la-us61-goodwood-2

| Model | FPS | Frames | NMS IoU | Tracker | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| s | 8 | 240 | 0.45 | v1 | 19 | — | — | 182.7 | no |
| s | 8 | 240 | 0.45 | iou-v2 | 29 | — | — | 183.0 | no |
| s | 8 | 240 | 0.6 | v1 | 19 | — | — | 182.2 | no |
| s | 8 | 240 | 0.6 | iou-v2 | 32 | — | — | 183.0 | no |
| s | 10 | 300 | 0.45 | v1 | 20 | — | — | 203.5 | no |
| s | 10 | 300 | 0.45 | iou-v2 | 30 | — | — | 205.9 | no |
| s | 10 | 300 | 0.6 | v1 | 20 | — | — | 200.4 | no |
| s | 10 | 300 | 0.6 | iou-v2 | 29 | — | — | 201.8 | no |
| tiny | 8 | 240 | 0.45 | v1 | 20 | — | — | 62.7 | yes |
| tiny | 8 | 240 | 0.45 | iou-v2 | 31 | — | — | 63.2 | yes |
| tiny | 8 | 240 | 0.6 | v1 | 19 | — | — | 63.0 | yes |
| tiny | 8 | 240 | 0.6 | iou-v2 | 30 | — | — | 64.6 | yes |
| tiny | 10 | 300 | 0.45 | v1 | 19 | — | — | 51.1 | yes |
| tiny | 10 | 300 | 0.45 | iou-v2 | 27 | — | — | 51.6 | yes |
| tiny | 10 | 300 | 0.6 | v1 | 19 | — | — | 51.0 | yes |
| tiny | 10 | 300 | 0.6 | iou-v2 | 27 | — | — | 51.7 | yes |

## Detector thread comparison

Same first 24 decoded samples from id-yogya-gambiran-1 at 8 fps. The first warms each session. Timings include detection and NMS at IoU 0.45.

| Model | Threads | Timed frames | Detector ms/frame |
| --- | ---: | ---: | ---: |
| s | 4 | 23 | 148.0 |
| s | 8 | 23 | 214.7 |
| s | 12 | 23 | 298.8 |
| s | 14 | 23 | 538.3 |
| tiny | 4 | 23 | 156.5 |
| tiny | 8 | 23 | 113.8 |
| tiny | 12 | 23 | 115.9 |
| tiny | 14 | 23 | 166.1 |

## Motorcycle NMS trial

Full clip id-yogya-gambiran-1, tiny, 12 threads, 8 fps, iou-v2. Only the suppression threshold varies.

| NMS IoU | Count | Truth | Diff | ms/frame |
| ---: | ---: | ---: | ---: | ---: |
| 0.45 | 5 | — | — | 152.9 |
| 0.55 | 5 | — | — | 152.8 |
| 0.65 | 5 | — | — | 152.8 |

## Lower-thread full-clip check

The 12-thread grid missed the reserve. This follow-up used `model=tiny threads=6 nms-iou=0.45 tracker=iou-v2 classes=2,3,5,7 min-score-moto=0.3 fps=8 upscale=1 min-score=0.3 anchor=center max-step=0.0938 max-missed=4 min-hits=1`.
**Recommended for throughput.** The slowest clip averaged 93.0 ms/frame, leaving 25.6% headroom. Labeled MAE is unavailable.

| Clip | Count | Truth | Diff | ms/frame | Real-time |
| --- | ---: | ---: | ---: | ---: | --- |
| id-yogya-gambiran-1 | 5 | — | — | 92.1 | yes |
| id-yogya-kyaimojo-1 | 0 | — | — | 47.0 | yes |
| id-yogya-pingit-1 | 0 | — | — | 93.0 | yes |
| id-yogya-terban-1 | 9 | — | — | 58.6 | yes |
| la-i10-highland-1 | 34 | — | — | 51.6 | yes |
| la-i10-highland-2 | 12 | — | — | 49.6 | yes |
| la-i20-barksdale-1 | 6 | — | — | 49.3 | yes |
| la-i20-barksdale-2 | 11 | — | — | 49.2 | yes |
| la-us61-goodwood-1 | 25 | — | — | 49.8 | yes |
| la-us61-goodwood-2 | 31 | — | — | 49.5 | yes |
