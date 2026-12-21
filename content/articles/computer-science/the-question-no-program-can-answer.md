---
title: The Question No Program Can Answer
subtitle: In 1936 Alan Turing proved that some problems can never be solved by any computer, no matter how powerful — before practical computers existed.
teaser: Can a program tell whether any other program will eventually stop? Turing proved the answer is no.
domain: computer-science
subtopic: Theory of computation
concepts: [computability, mathematical-logic]
published: 2026-11-17
reflection: Does it comfort or unsettle you that there are questions no machine can ever answer?
sources:
  - title: "On Computable Numbers, with an Application to the Entscheidungsproblem"
    publisher: Proceedings of the London Mathematical Society (A. M. Turing)
    type: journal
    date: "1936"
  - title: Turing Machines
    publisher: Stanford Encyclopedia of Philosophy
    type: encyclopedia
    url: https://plato.stanford.edu/entries/turing-machine/
  - title: Halting problem
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/Halting_problem
---

Anyone who has written software knows the frustration of a program that hangs. Wouldn't it be useful to have a tool that inspects any program and its input and tells you, in advance, whether it will eventually finish or loop forever? In 1936 the 23-year-old Alan Turing showed that no such general tool can exist.

## A machine on paper

Turing was responding to a challenge posed by the mathematician David Hilbert: the *Entscheidungsproblem*, or decision problem — is there a mechanical procedure that can decide whether any given mathematical statement is provable? To answer it, Turing first had to define precisely what a "mechanical procedure" is.

He imagined an abstract device, now called a Turing machine: an infinitely long tape divided into cells, a head that reads and writes symbols, and a finite table of rules. Despite its simplicity, Turing argued, it could carry out any computation that a person following fixed rules could perform. He also described a *universal* machine that could simulate any other machine given its description — a theoretical forerunner of the stored-program computer.

> Turing defined what computers could do before anyone had built one — and in the same stroke, what they never could.

## The argument

The proof is a form of self-reference. Suppose a program `Halts` could always correctly decide whether a program will halt on a given input. Build a new program, `Trouble`, that takes a program as input, asks `Halts` whether that program halts when given itself as input — and then does the opposite: if the answer is "halts," `Trouble` loops forever; if "loops," it stops.

Now feed `Trouble` to itself. If it halts, it must loop; if it loops, it must halt. The contradiction shows that `Halts` cannot exist. Using related reasoning, Turing showed that the answer to Hilbert's decision problem is no. The American logician Alonzo Church reached the same conclusion independently, using a different formalism, the lambda calculus.

## Practical consequences

The result is not a mere curiosity. It implies that no tool can perfectly detect all bugs, infinite loops or malicious behaviour in arbitrary code. Real-world analysers work around this by being cautious — flagging possible problems, handling only some kinds of programs, or sometimes answering "I don't know." The limits Turing discovered still frame what software can and cannot promise.
