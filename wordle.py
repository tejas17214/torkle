from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent

def load_words(filename):
    path = HERE / filename
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        words = [line.strip().lower() for line in f]
    return [w for w in words if len(w) == 5 and w.isalpha()]

def score(guess, secret):
    """Return 5 labels: 'correct', 'present' or 'absent'."""
    result = ["absent"] * 5
    remaining = Counter()

    # pass 1: exact matches; count the secret letters left over
    for i in range(5):
        if guess[i] == secret[i]:
            result[i] = "correct"
        else:
            remaining[secret[i]] += 1

    # pass 2: right letter, wrong spot (only while leftovers last)
    for i in range(5):
        if result[i] == "correct":
            continue
        if remaining[guess[i]] > 0:
            result[i] = "present"
            remaining[guess[i]] -= 1

    return result

ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"]

def hard_mode_error(word, guesses, results):
    """Return a message if `word` ignores a hint from earlier guesses, else None."""
    # green letters must stay in place
    for prev, res in zip(guesses, results):
        for i in range(5):
            if res[i] == "correct" and word[i] != prev[i]:
                return f"{ORDINALS[i]} letter must be {prev[i].upper()}."
    # green and yellow letters must be reused
    for prev, res in zip(guesses, results):
        needed = Counter(prev[i] for i in range(5) if res[i] != "absent")
        have = Counter(word)
        for letter, count in needed.items():
            if have[letter] < count:
                return f"Guess must contain {letter.upper()}."
    return None

if __name__ == "__main__":
    print(score("crane", "crane"))
    print(score("paper", "apple"))
    print(score("speed", "abide"))
    assert score("speed", "abide") == ["absent", "absent", "present", "absent", "present"]
    assert score("paper", "apple") == ["present", "present", "correct", "present", "absent"]
    print("score() works")