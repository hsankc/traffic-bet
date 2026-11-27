import { load } from '@tensorflow-models/coco-ssd';
import * as tf from '@tensorflow/tfjs';
import type { Box, EvidenceFrame } from '@traffic-bet/client';
import { pixelRoi, type Frame, type Roi } from './frames.ts';

const vehicleClasses = new Set(['car', 'truck', 'bus', 'motorcycle']);

export async function detectCoco(frames: Frame[], fractions: Roi): Promise<EvidenceFrame[]> {
  await tf.setBackend('cpu');
  await tf.ready();
  const model = await load({ base: 'lite_mobilenet_v2' });
  try {
    const evidenceFrames: EvidenceFrame[] = [];
    for (const frame of frames) {
      const roi = pixelRoi(frame, fractions);
      const rowBytes = roi.width * 3;
      const rgb = new Uint8Array(rowBytes * roi.height);
      for (let row = 0; row < roi.height; row++) {
        const start = ((roi.y + row) * frame.width + roi.x) * 3;
        rgb.set(frame.data.subarray(start, start + rowBytes), row * rowBytes);
      }

      const input = tf.tensor3d(rgb, [roi.height, roi.width, 3], 'int32');
      try {
        const detections = await model.detect(input, 50, 0.3);
        const boxes = detections.filter(({ class: name }) => vehicleClasses.has(name))
          .map(({ bbox: [x, y, w, h], score }): Box => [roi.x + x, roi.y + y, w, h, score]);
        evidenceFrames.push({ t: frame.t, boxes });
      } finally {
        input.dispose();
      }
    }
    return evidenceFrames;
  } finally {
    model.dispose();
  }
}
