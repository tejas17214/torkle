# Torkle

A Wordle-style word game with a twist: every answer starts with **T**, **K**, **V** or **J**. Guess the five-letter word in six tries.

## Features

- **Daily mode:** one word per day, the same for everyone
- **Practice mode:** unlimited games
- **Hard mode:** revealed hints must be used in later guesses
- **Stats:** win percentage, streaks and guess distribution
- **Share:** copy your result as colored squares, without spoilers
- **Light and dark themes**
- Works on desktop and mobile

## Built with

Python, Flask, HTML, CSS and vanilla JavaScript. Guesses are scored on the server, so the answer isn't sent to the browser until the game is lost.

## Run it locally

```bash
git clone https://github.com/tejas17214/torkle.git
cd torkle
python -m venv venv
venv\Scripts\activate        # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python app.py
```

Then open http://127.0.0.1:5000.