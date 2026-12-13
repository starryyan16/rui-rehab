// Deterministic four-class multinomial logistic regression, no third-party dependencies.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { trainingExamples } from "./corpus.mjs";
import { features, softmax } from "./features.mjs";

export function train() {
  const data = trainingExamples();
  const labels = ["am", "noon", "pm", "other"];
  const rows = data.map(([text,label]) => [Array.from(features(text)), labels.indexOf(label)]);
  const vocab = Array.from(new Set(rows.flatMap(([tokens]) => tokens))).sort();
  const index = new Map(vocab.map((token, i) => [token, i+1]));
  const examples = rows.map(([tokens,y]) => [[0, ...tokens.map(token => index.get(token))], y]);
  const weights = new Float64Array((vocab.length+1) * labels.length);
  const gradient = new Float64Array(weights.length);

  // Minimize class-weighted cross-entropy with L2 regularization by full-batch
  // gradient descent. The bias (row zero) is unregularized.
  const counts = labels.map((_, k) => rows.filter(([, y]) => y === k).length);
  const rate = 4, epochs = 185, l2 = 0.00035;
  for (let epoch = 0; epoch < epochs; epoch++) {
    gradient.fill(0);
    for (const [ids,y] of examples) {
      const logits = [0,0,0,0];
      for (const i of ids) for (let k=0; k<labels.length; k++) logits[k] += weights[i*labels.length+k];
      const p = softmax(logits);
      for (let k=0; k<labels.length; k++) {
        const delta = (p[k] - Number(k === y)) / (labels.length * counts[y]);
        for (const i of ids) gradient[i*labels.length+k] += delta;
      }
    }
    for (let j=0; j<weights.length; j++) {
      const penalty = j < labels.length ? 0 : l2 * weights[j];
      weights[j] -= rate * (gradient[j] + penalty);
    }
  }
  const row = i => Array.from(weights.slice(i*labels.length, (i+1)*labels.length), x => +x.toFixed(5));
  return { version:"rui-slot-zh-v1", labels, counts, rate, epochs, l2, bias:row(0),
           weights:Object.fromEntries(vocab.map((token,i) => [token,row(i+1)])) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = train();
  writeFileSync(new URL("./weights.json",import.meta.url), JSON.stringify(result) + "\n");
  console.log(result.version, "examples by class", result.counts, "features", Object.keys(result.weights).length);
}
