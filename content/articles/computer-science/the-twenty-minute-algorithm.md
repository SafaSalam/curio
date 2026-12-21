---
title: The Twenty-Minute Algorithm
subtitle: Edsger Dijkstra designed his famous shortest-path algorithm in his head at an Amsterdam café. It now runs inside almost every navigation system.
teaser: No pencil, no paper — just a coffee and a question about the fastest route from Rotterdam to Groningen.
domain: computer-science
subtopic: Algorithms
concepts: [algorithms, graph-theory]
published: 2026-11-30
reflection: Which of your best ideas came when you weren't sitting at a desk?
sources:
  - title: "An Interview with Edsger W. Dijkstra"
    publisher: Communications of the ACM, vol. 53, no. 8 (Thomas J. Misa, ed.)
    type: journal
    date: "2010"
  - title: "A Note on Two Problems in Connexion with Graphs"
    publisher: Numerische Mathematik, vol. 1 (E. W. Dijkstra)
    type: journal
    date: "1959"
  - title: Dijkstra's algorithm
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/Dijkstra%27s_algorithm
---

In 1956 the young Dutch computer scientist Edsger Dijkstra needed a demonstration for the new ARMAC computer at the Mathematical Centre in Amsterdam — something that non-specialists could understand. He chose a practical question: what is the shortest route between two Dutch cities?

In a later interview, Dijkstra recalled designing the solution while sitting on a café terrace with his fiancée after a morning of shopping, without pencil and paper. He described it as a twenty-minute invention. He published it three years later, in 1959, in a paper of just under three pages.

## How it works

Imagine a map as a *graph*: cities are nodes, and roads are edges with lengths. Start at your origin, which has distance zero. Every other city begins with an unknown, effectively infinite, distance.

1. Pick the unvisited city with the smallest known distance.
2. For each neighbouring city, check whether going through the current city gives a shorter route. If so, update its distance.
3. Mark the current city as settled — its shortest distance is now final.
4. Repeat until you reach the destination or every city is settled.

The key insight is the order. Because the algorithm always expands the closest unsettled city, once a city is settled no later discovery can produce a shorter route to it — provided no road has a negative length.

> Dijkstra later suggested that working without pencil and paper forced him to avoid avoidable complexity.

## Everywhere, quietly

Variants of the algorithm underpin route-planning, network routing protocols such as OSPF, and many games. Modern navigation systems add refinements — such as the A* algorithm, which uses an estimate of the remaining distance to search more efficiently, and preprocessing techniques that make continental-scale maps fast to query — but Dijkstra's idea remains at the core.

Dijkstra went on to shape the field profoundly, contributing to structured programming, concurrency and operating systems, and he received the Turing Award in 1972. He was famously particular about elegance. The shortest-path algorithm is perhaps the best illustration of his belief that simple, well-reasoned ideas outlast clever complications.
