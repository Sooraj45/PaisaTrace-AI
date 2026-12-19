# Saathi's multilingual question router

The live demo runs a small intent classifier in the browser. It recognizes questions about payments, payment methods, bank settlements, bills, customer balances, overdue customers, goals, support tickets, credit offers and the pilot. The router selects a topic. The application separately checks permissions and calculates the answer using the current demo records.

## Model and training data

`semantic-corpus.json` contains locally authored, labelled examples in English, Hindi, Marathi and Roman-script Hindi and Marathi. On initialization the router learns feature weights from the distribution of words, word pairs and character trigrams across the labelled topics. It compares each incoming question with these examples and the compact topic projection. A low score or a narrow lead over a competing topic produces an unknown result. Support is limited to these topics.

`semantic-projection.json` adds semantic evidence from a pretrained multilingual model. Its values are rounded cosine similarities between whole vocabulary words and topic prototypes. The projection uses the 256-dimensional embeddings from [MinishLab’s multilingual Model2Vec checkpoint](https://huggingface.co/minishlab/potion-multilingual-128M), distributed under the MIT license, through [Soubruno’s pinned int8 conversion](https://huggingface.co/soubruno/potion-multilingual-128M-int8/tree/416a7ac28500ceeefc6d84e5d556532fe5ed2d30).

To reproduce the projection, download `tokenizer.json` and `model.safetensors` from that pinned conversion, then run `node fit-semantic.mjs /path/to/tokenizer.json /path/to/model.safetensors`. The published site bundles the resulting projection and examples into the app. Questions and demo records stay in the browser in this mode.

## Upstream MIT attribution

Copyright (c) 2024 Thomas van Dongen. Multilingual checkpoint by MinishLab. Int8 conversion by soubruno.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
