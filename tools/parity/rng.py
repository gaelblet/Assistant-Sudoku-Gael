"""Générateur pseudo-aléatoire minimal et stable (indépendant de la version de Python)."""
from __future__ import annotations


class Rng:
    def __init__(self, seed: int) -> None:
        self.state = (seed * 6364136223846793005 + 1442695040888963407) % (1 << 64)

    def _next(self) -> int:
        self.state = (self.state * 6364136223846793005 + 1442695040888963407) % (1 << 64)
        return self.state >> 33

    def below(self, n: int) -> int:
        return self._next() % n

    def chance(self, percent: int) -> bool:
        return self.below(100) < percent

    def pick(self, items):
        return items[self.below(len(items))]
