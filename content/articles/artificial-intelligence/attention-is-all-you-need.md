---
title: The Paper That Taught Machines to Pay Attention
subtitle: A 2017 research paper from Google introduced the Transformer — the architecture behind today's large language models.
teaser: An eight-author paper with a Beatles-inspired title quietly reshaped artificial intelligence.
domain: artificial-intelligence
subtopic: Machine learning
concepts: [transformers, neural-networks]
published: 2026-10-21
reflection: When reading a sentence, how do you decide which earlier words matter for understanding the next one?
sources:
  - title: "Attention Is All You Need"
    publisher: arXiv:1706.03762 (Vaswani et al.), Advances in Neural Information Processing Systems 30
    type: journal
    date: "2017"
    url: https://arxiv.org/abs/1706.03762
  - title: "Neural Machine Translation by Jointly Learning to Align and Translate"
    publisher: arXiv:1409.0473 (Bahdanau, Cho and Bengio)
    type: journal
    date: "2014"
    url: https://arxiv.org/abs/1409.0473
  - title: Transformer (deep learning architecture)
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)
---

In June 2017 eight researchers, mostly at Google, posted a paper titled "Attention Is All You Need." It proposed a new neural network design for translating between languages, called the *Transformer*. Within a few years, Transformers had become the basis of most leading systems for language and, increasingly, for images, audio and more.

## The problem with reading in order

Before the Transformer, the dominant approach to language used *recurrent* neural networks, which read a sentence one word at a time, carrying a running summary forward. This had two drawbacks. Information from early words could fade by the time the network reached the end of a long sentence. And because each step depended on the one before, training was hard to parallelise on modern hardware.

Researchers had already added an *attention* mechanism to these networks, notably in work by Dzmitry Bahdanau, Kyunghyun Cho and Yoshua Bengio, allowing a translation model to look back at relevant words of the source sentence as it produced each new word.

> The Transformer's bet was that attention alone — without reading word by word — could be enough.

## Attention everywhere

The Transformer dropped recurrence entirely. In *self-attention*, every word in a sequence computes how relevant every other word is to it, and builds a new representation by mixing in information accordingly. In "The animal didn't cross the street because it was too tired," a well-trained model can learn to connect "it" strongly with "animal."

The model runs several attention computations in parallel — "multi-head" attention — so different heads can track different kinds of relationships. Because word order would otherwise be lost, it adds *positional encodings* to tell the model where each word sits. And since every position can be processed at once, Transformers train efficiently on graphics processors.

## From translation to everything

The paper reported state-of-the-art results on English–German and English–French translation benchmarks. Its larger impact came from what followed: models such as BERT and the GPT series showed that Transformers trained on vast amounts of text could be adapted to many tasks. Scaling these models up produced the large language models in wide use today.

The architecture has limitations — the cost of attention grows quickly with sequence length, which has inspired a great deal of follow-up research. But few single papers have so directly shaped a technology that so many people now use daily.
