// Regenerate the compact term-to-topic projection:
// node fit-semantic.mjs PATH/TO/tokenizer.json PATH/TO/model.safetensors
// Obtain both files from https://huggingface.co/soubruno/potion-multilingual-128M-int8/tree/416a7ac28500ceeefc6d84e5d556532fe5ed2d30
// The checkpoint is a quantization of MinishLab's MIT-licensed multilingual
// Model2Vec. Only quantized cosine scores to our own topic prototypes ship.
import { readFileSync, writeFileSync } from 'node:fs';

const anchors = {
  transactions: 'sales revenue turnover earnings transaction बिक्री कमाई आमदनी विक्री उलाढाल उत्पन्न व्यवहार',
  methods: 'card cash debit digital contactless cashless यूपीआई कार्ड नकद रोख पद्धती',
  settlements: 'settlement deduction deductions payout deposited commission surcharge refund शुल्क कटौती जमा कपात परतावा',
  bills: 'bill bills biller utility electricity recharge billing invoice बिजली बिल गैस वीज देयक',
  khata: 'ledger receivables debtors indebted owes debtor किताब बही उधार उधारी देनदार कर्जदार',
  late: 'late delay delayed delinquent overdue tardy delinquency देरी विलंब उशीर विलंबित थकीत',
  savings: 'savings saving saved thrift nestegg बटुआ बचत जमा बचाना साठवण बचती',
  tickets: 'complaint complaints grievance dispute ticket support unresolved शिकायत निवारण तक्रार निराकरण',
  credit: 'loan loans borrowing lending lender interest tenure कर्ज ब्याज ऋण व्याज मुदत',
  pilot: 'pilot cohort retention adoption वापरकर्ते पायलट प्रतिधारण',
  unknown: 'weather cricket politics poetry stocks forecast prediction recipe passwords profit inventory forecasts मौसम क्रिकेट सट्टा नफा साठा भविष्यवाणी',
};

const [tokenizerPath, weightsPath] = process.argv.slice(2);
if (!tokenizerPath || !weightsPath) throw Error('Supply tokenizer.json and model.safetensors paths.');
const vocab = JSON.parse(readFileSync(tokenizerPath, 'utf8')).model.vocab;
const ids = new Map(vocab.map(([token], index) => [token, index]));
const checkpoint = readFileSync(weightsPath);
const headerSize = Number(checkpoint.readBigUInt64LE(0));
const start = 8 + headerSize;
const { embeddings, weights } = JSON.parse(checkpoint.subarray(8, start).toString());
const [rows, width] = embeddings.shape;
if (rows !== vocab.length || width !== 256 || embeddings.dtype !== 'I8' || checkpoint.length !== start + weights.data_offsets[1]) {
  throw Error('Unexpected or incomplete checkpoint');
}
const values = new Int8Array(checkpoint.buffer, checkpoint.byteOffset + start + embeddings.data_offsets[0], rows * width);
function unitVector(index) {
  // The checkpoint uses one dequantisation scale per row. Unit-normalisation
  // cancels that scale exactly for cosine similarity.
  const row = values.subarray(index * width, (index + 1) * width);
  let squareSum = 0;
  for (const x of row) squareSum += x * x;
  const norm = Math.sqrt(squareSum) || 1;
  return Float32Array.from(row, x => x / norm);
}
const topics = Object.keys(anchors);
const prototypes = Object.values(anchors).map(terms => {
  const centroid = new Float32Array(width);
  for (const term of terms.split(' ')) {
    const index = ids.get('▁' + term) ?? ids.get(term);
    if (index === undefined) continue;
    const vector = unitVector(index);
    vector.forEach((x, d) => { centroid[d] += x; });
  }
  const norm = Math.hypot(...centroid);
  if (!norm) throw Error('No known terms for ' + terms);
  return centroid.map(x => x / norm);
});
const results = topics.map(() => [[], []]);
for (let index = 0; index < rows; index++) {
  const token = vocab[index][0];
  if (!/^▁(?:[A-Za-z]{3,}|[\u0900-\u097F]{3,})$/.test(token)) continue;
  const word = token.slice(1).toLowerCase();
  const script = /^[a-z]/.test(word) ? 0 : 1;
  const vector = unitVector(index);
  const scores = prototypes.map(prototype => {
    let dot = 0;
    for (let j = 0; j < width; j++) dot += prototype[j] * vector[j];
    return dot;
  });
  const top = Math.max(...scores);
  const winner = scores.indexOf(top);
  const runner = Math.max(...scores.filter((_, i) => i !== winner));
  const margin = top - runner;
  if (top >= 0.42 && margin >= 0.07) results[winner][script].push({word, top, margin});
}
const projection = {};
for (const [i, topic] of topics.entries()) {
  projection[topic] = {};
  for (const script of results[i]) {
    script.sort((a, b) => b.top + b.margin - a.top - a.margin);
    for (const {word, top} of script.slice(0, 120)) projection[topic][word] = Math.round(100 * top);
  }
}
writeFileSync(new URL('./semantic-projection.json', import.meta.url), JSON.stringify(projection) + '\n');
