/**
 * Simple logistic regression baseline (no external ML deps).
 * Trains on historical samples: P(top4) from features.
 */

export interface BaselineSample {
  formScore: number;
  oddsPrior: number;
  drawFactor: number;
  jockeyFactor: number;
  label: number; // 1 if finish <= 4
}

export interface BaselineModel {
  weights: number[];
  trained: boolean;
  sampleSize: number;
  accuracy: number;
}

const FEATURE_COUNT = 4;

function sigmoid(z: number): number {
  if (z > 20) return 1;
  if (z < -20) return 0;
  return 1 / (1 + Math.exp(-z));
}

function sampleToVector(s: BaselineSample): number[] {
  return [1, s.formScore, s.oddsPrior, s.drawFactor, s.jockeyFactor];
}

export function trainLogisticBaseline(
  samples: BaselineSample[],
  epochs = 80,
  lr = 0.08,
): BaselineModel {
  const empty: BaselineModel = {
    weights: new Array(FEATURE_COUNT + 1).fill(0),
    trained: false,
    sampleSize: 0,
    accuracy: 0,
  };
  if (samples.length < 30) return empty;

  const w = new Array(FEATURE_COUNT + 1).fill(0);

  for (let e = 0; e < epochs; e++) {
    for (const s of samples) {
      const x = sampleToVector(s);
      const z = x.reduce((acc, xi, i) => acc + xi * w[i], 0);
      const pred = sigmoid(z);
      const err = pred - s.label;
      for (let i = 0; i < w.length; i++) {
        w[i] -= lr * err * x[i];
      }
    }
  }

  let correct = 0;
  for (const s of samples) {
    const x = sampleToVector(s);
    const z = x.reduce((acc, xi, i) => acc + xi * w[i], 0);
    const pred = sigmoid(z) >= 0.5 ? 1 : 0;
    if (pred === s.label) correct++;
  }

  return {
    weights: w,
    trained: true,
    sampleSize: samples.length,
    accuracy: correct / samples.length,
  };
}

export function predictBaselineTop4(
  model: BaselineModel,
  features: Omit<BaselineSample, "label">,
): number {
  if (!model.trained) return 0.2;
  const x = sampleToVector({ ...features, label: 0 });
  return sigmoid(x.reduce((acc, xi, i) => acc + xi * model.weights[i], 0));
}
