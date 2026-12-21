---
title: The Machine That Was Supposed to Walk and Talk
subtitle: In 1958 the perceptron was hailed as the embryo of a thinking machine. A decade later it helped trigger an "AI winter." Both reactions were wrong.
teaser: The ancestor of today's neural networks was overhyped, then dismissed. Its story is a lesson in technological cycles.
domain: artificial-intelligence
subtopic: History of AI
concepts: [neural-networks, history-of-ai]
published: 2026-11-29
reflection: Which technology today do you think is overhyped — and which might be unfairly dismissed?
sources:
  - title: "The Perceptron: A Probabilistic Model for Information Storage and Organization in the Brain"
    publisher: Psychological Review, vol. 65, no. 6 (Frank Rosenblatt)
    type: journal
    date: "1958"
  - title: "Perceptrons: An Introduction to Computational Geometry"
    publisher: MIT Press (Marvin Minsky and Seymour Papert)
    type: book
    date: "1969"
  - title: Perceptron
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/Perceptron
  - title: AI winter
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/AI_winter
---

In 1958 the psychologist Frank Rosenblatt, working at the Cornell Aeronautical Laboratory, introduced the *perceptron*: a mathematical model loosely inspired by neurons that could learn to classify inputs from examples. Funded by the US Office of Naval Research, it was later built as custom hardware, the Mark I Perceptron, which used an array of photocells to learn to recognise simple shapes.

Press coverage was breathless. A *New York Times* report in 1958 described the Navy expecting the machine to be the embryo of a computer that would one day walk, talk, see, write, reproduce itself and be conscious of its existence.

## How a perceptron learns

A perceptron takes several inputs, multiplies each by a weight, adds them up and outputs "yes" if the total passes a threshold. Training is simple: show it an example; if it answers wrongly, nudge the weights in the direction that would have produced the right answer. Rosenblatt and others proved that if the categories can be separated by a straight line (or flat plane), this procedure will eventually find a separating line.

That "if" mattered.

> The perceptron was neither the dawn of machine consciousness nor a dead end. It was a first step.

## The critique

In 1969 Marvin Minsky and Seymour Papert of MIT published *Perceptrons*, a rigorous mathematical analysis. They showed that single-layer perceptrons cannot compute certain simple functions — the classic example is "exclusive or" (XOR), which outputs yes when exactly one of two inputs is on. They were also sceptical about whether multi-layer networks could be trained effectively.

The book is often blamed for a collapse in funding for neural network research in the 1970s, part of what became known as the first "AI winter," although historians note that broader disappointments with AI's progress and changes in government funding policy also played major roles.

## The thaw

Multi-layer networks can solve XOR easily. What was missing was an efficient way to train them. In 1986 David Rumelhart, Geoffrey Hinton and Ronald Williams popularised backpropagation for this purpose, reviving the field. Decades later, with far more data and computing power, deep neural networks — descendants of the perceptron — became the foundation of modern AI.

Rosenblatt died in a boating accident in 1971 and did not see the revival. His story is a reminder that early technologies are often judged by inflated promises, and that the real verdict can take decades.
