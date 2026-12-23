import random
import secrets
from flask import Flask, jsonify, render_template, request
from wordle import load_words, score, hard_mode_error
from datetime import date, datetime, timedelta, timezone

app = Flask(__name__)

ANSWERS = [w for w in load_words("answers.txt") if w.startswith(("t", "k", "v", "j"))]
EXTRA = load_words("valid.txt")  # optional bigger list of allowed guesses
VALID = set(ANSWERS) | set(EXTRA)
MAX_GUESSES = 6
GAMES = {}  # game_id -> {"secret": str, "guesses": list, "over": bool}

FIRST_DAY = date(2026, 12, 23)  # the day of Torkle #1
DAILY_ORDER = ANSWERS[:]
random.Random(2026).shuffle(DAILY_ORDER)


def add_guess(game, word):
    result = score(word, game["secret"])
    game["guesses"].append(word)
    game["results"].append(result)
    if word == game["secret"]:
        status = "won"
    elif len(game["guesses"]) >= MAX_GUESSES:
        status = "lost"
    else:
        status = "playing"
    game["over"] = status != "playing"
    return result, status


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/new", methods=["POST"])
def new_game():
    data = request.get_json(silent=True) or {}
    daily = bool(data.get("daily"))
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    day = (today - FIRST_DAY).days + 1 if daily else None
    game = {
        "secret": (
            DAILY_ORDER[(day - 1) % len(DAILY_ORDER)]
            if daily
            else random.choice(ANSWERS)
        ),
        "guesses": [],
        "results": [],
        "hard": bool(data.get("hard")),
        "over": False,
    }
    status = "playing"

    # replay guesses already made today
    old = data.get("guesses")
    if daily and data.get("day") == day and isinstance(old, list) and old:
        game["hard"] = bool(data.get("saved_hard"))
        for word in old[:MAX_GUESSES]:
            if not isinstance(word, str) or word not in VALID:
                break
            _, status = add_guess(game, word)
            if game["over"]:
                break

    game_id = secrets.token_hex(8)
    GAMES[game_id] = game
    reply = {
        "game_id": game_id,
        "day": day,
        "hard": game["hard"],
        "status": status,
        "guesses": game["guesses"],
        "results": game["results"],
    }
    if status == "lost":
        reply["answer"] = game["secret"]
    return jsonify(reply)


@app.route("/api/guess", methods=["POST"])
def guess():
    data = request.get_json(silent=True) or {}
    game = GAMES.get(data.get("game_id"))
    if game is None:
        return jsonify(error="Unknown game. Start a new one."), 404
    if game["over"]:
        return jsonify(error="This game is over. Start a new one."), 400

    word = str(data.get("guess", "")).lower().strip()
    if len(word) != 5 or not word.isalpha():
        return jsonify(error="Enter a 5-letter word."), 400
    if EXTRA and word not in VALID:  # only enforced if valid.txt exists
        return jsonify(error="Not in the word list."), 400
    if game["hard"]:
        problem = hard_mode_error(word, game["guesses"], game["results"])
        if problem:
            return jsonify(error=problem), 400

    result, status = add_guess(game, word)

    reply = {"result": result, "status": status, "guesses_used": len(game["guesses"])}
    if status == "lost":
        reply["answer"] = game["secret"]  # only revealed once you've lost
    return jsonify(reply)


if __name__ == "__main__":
    app.run(debug=True)
