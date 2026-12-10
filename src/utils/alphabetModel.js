// MIT-licensed model weights from salam0z/Real-Time-Sign-Language-Recognition.
// This model recognizes 24 static fingerspelled letters; J and Z need motion.
const WEIGHTS_URL = 'https://huggingface.co/spaces/salam0z/Real-Time-Sign-Language-Recognition/resolve/af6df5145433ccd5f2585ec367f2992384d351bc/weights.json';
let loading;

function dense(input, layer) {
  const output = Float64Array.from(layer.b);
  for (let i = 0; i < layer.in; i += 1) {
    const offset = i * layer.out;
    for (let j = 0; j < layer.out; j += 1) output[j] += input[i] * layer.w[offset + j];
  }
  return output;
}

function batchNorm(input, layer, epsilon) {
  return input.map((value, i) => Math.max(0,
    layer.gamma[i] * (value - layer.mean[i]) / Math.sqrt(layer.var[i] + epsilon) + layer.beta[i]));
}

export function normalizeAlphabetHand(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length !== 21) return null;
  const wrist = landmarks[0];
  const relative = landmarks.map((point) => [point.x - wrist.x, point.y - wrist.y, point.z - wrist.z]);
  const scale = Math.max(...relative.map(([x, y, z]) => Math.hypot(x, y, z)));
  if (!Number.isFinite(scale) || scale < 0.001) return null;
  return relative.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}

export function predictLetter(model, landmarks) {
  const features = normalizeAlphabetHand(landmarks);
  if (!features) return null;
  let values = Float64Array.from(features, (value, i) =>
    (value - model.scaler_mean[i]) / model.scaler_scale[i]);
  for (let i = 0; i < 3; i += 1) values = batchNorm(dense(values, model.dense[i]), model.bn[i], model.bn_eps);
  const logits = dense(values, model.dense[3]);
  const highest = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(value - highest));
  const total = exponentials.reduce((sum, value) => sum + value, 0);
  const index = exponentials.indexOf(Math.max(...exponentials));
  const confidence = exponentials[index] / total;
  return confidence >= model.min_confidence ? { id: model.classes[index], word: model.classes[index], confidence } : null;
}

export function loadAlphabetModel() {
  if (!loading) loading = fetch(WEIGHTS_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Letter model download failed (${response.status}).`);
      return response.json();
    })
    .then((model) => {
      if (model.classes?.length !== 24 || model.dense?.length !== 4 || model.bn?.length !== 3) {
        throw new Error('Letter model has an unexpected format.');
      }
      return model;
    })
    .catch((error) => { loading = null; throw error; });
  return loading;
}
