// Binary character features. Keep exact clock tokens intact so 12:30 and 20:30
// cannot appear similar solely through ":30". Inputs are normalized before use.
export function features(text) {
  const tokens = text.match(/\d\d:\d\d|./gu) ?? [];
  const terms = new Set(tokens);
  for (let i = 1; i < tokens.length; i++) terms.add(tokens[i-1] + tokens[i]);
  return terms;
}

export function softmax(logits) {
  const max = Math.max(...logits);
  const values = logits.map(x => Math.exp(x - max));
  const sum = values.reduce((a,b) => a + b, 0);
  return values.map(v => v / sum);
}
