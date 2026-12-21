---
title: Secrets in Plain Sight
subtitle: Public-key cryptography lets two strangers agree on a secret while everyone listens. It was discovered twice — once in secret.
teaser: How can you share a secret with someone you've never met, over a channel anyone can read? In 1976 two researchers showed the world how.
domain: computer-science
subtopic: Cryptography
concepts: [cryptography, internet-security]
published: 2026-10-22
reflection: What do you trust every time you see the padlock icon in your browser?
sources:
  - title: "New Directions in Cryptography"
    publisher: IEEE Transactions on Information Theory, vol. 22, no. 6 (Whitfield Diffie and Martin Hellman)
    type: journal
    date: "1976"
  - title: Public-key cryptography
    publisher: Wikipedia
    type: encyclopedia
    url: https://en.wikipedia.org/wiki/Public-key_cryptography
  - title: "A.M. Turing Award laureates: Whitfield Diffie and Martin Hellman"
    publisher: Association for Computing Machinery
    type: website
    url: https://amturing.acm.org/
---

For most of history, encryption had a chicken-and-egg problem. To send a secret message, you and your correspondent needed to share a secret key in advance. But how do you share that key securely without already having a secure channel? Armies and diplomats relied on couriers and codebooks.

## A public conversation, a private result

In 1976 Whitfield Diffie and Martin Hellman, working at Stanford, published "New Directions in Cryptography." They described a method — now called Diffie–Hellman key exchange — by which two people can agree on a shared secret over a completely public channel.

A popular analogy uses paint. Alice and Bob publicly agree on a common colour. Each secretly picks a private colour, mixes it with the common one, and sends the mixture to the other. Each then adds their own private colour to what they received. Both end up with the same final mixture, but an eavesdropper who saw only the public colour and the two mixtures cannot easily "unmix" them to find it.

In the real version, mixing paint is replaced by modular exponentiation — a mathematical operation that is easy to perform but, for well-chosen numbers, believed to be extremely hard to reverse.

> The breakthrough was realising that a lock and its key do not have to be the same thing.

## Public and private keys

Diffie and Hellman also described the broader idea of public-key cryptography: each person has a public key that anyone can use to encrypt messages to them, and a private key that only they hold to decrypt. In 1977 Ron Rivest, Adi Shamir and Leonard Adleman published the RSA algorithm, a practical way to do this based on the difficulty of factoring large numbers. Public-key methods also enable digital signatures, proving a message really came from its sender.

## The secret history

In 1997 the British signals intelligence agency GCHQ revealed that its researchers had reached similar ideas earlier: James Ellis proposed "non-secret encryption" in 1970, Clifford Cocks devised an RSA-like scheme in 1973, and Malcolm Williamson found an approach equivalent to Diffie–Hellman around 1974. Their work remained classified for decades.

Today, every secure website connection relies on these ideas. Diffie and Hellman received the ACM Turing Award for 2015. Researchers are now developing new "post-quantum" schemes, because large quantum computers could break the mathematical problems behind today's public-key systems.
