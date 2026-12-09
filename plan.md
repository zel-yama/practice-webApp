# English Learning Platform: Project Plan

A web platform to practice the four English skills (speaking, listening, reading, writing) using free APIs. Saved words connect all modules together.

---

## 1. Core Idea

```
Reading (news) --> hard word --> WORD BUFFER --> Word game
                                      |
Speaking (AI)  <-- uses saved words --+--> Writing (daily notes)
Listening (YouGlish) <-- search saved words
```

The **Word Buffer** (saved words) is the center of the app. Every module reads from it or adds to it.

---

## 2. Modules

### 2.1 Speaking: Talk with AI
- User speaks, the browser converts speech to text, AI answers, the browser reads the answer aloud.
- AI acts as a conversation partner and gently corrects mistakes.
- Optional: the AI is told to use the user's saved words in the conversation.

**Free tools**
| Need | Option | Notes |
|---|---|---|
| Speech to text | Browser **Web Speech API** (`SpeechRecognition`) | Free, no key. Works best in Chrome/Edge. |
| Text to speech | Browser **SpeechSynthesis** | Free, no key. |
| Better speech to text | **Groq** Whisper (`whisper-large-v3`) | Free tier with rate limits. |
| AI brain | **Google Gemini API** (free tier) | Key from Google AI Studio. |
| AI brain (alternative) | **Groq** (Llama models) | Very fast, free tier. |
| AI brain (alternative) | **OpenRouter** (models marked `:free`) | One API for many models. |

**Suggested system prompt**
```
You are a friendly English speaking partner for a [level] learner.
Keep replies short (2-3 sentences) and end with a question.
If the user makes a mistake, repeat the sentence correctly in one line, then continue.
Try to use these words naturally: {saved_words}
```

### 2.2 Listening: YouGlish
- User picks a word (from the buffer) and watches real YouTube clips of people saying it.

**Important:** YouGlish does **not** offer a normal REST API. It offers a free **JavaScript widget** you embed in your page (it has limits and terms of use; check https://youglish.com/api/doc/js-api). It is enough for this use case: the widget lets you search a word/phrase, choose accent (US/UK/AU), and move to the next clip.

**Backup options if YouGlish limits you**
- YouTube IFrame Player API (free) plus caption search.
- TED talks transcripts, or podcasts with transcripts (BBC Learning English).

### 2.3 Reading: News by Interest
- User chooses interests (technology, sports, health, ...). The app fetches matching news.
- User taps/clicks any word to see meaning, pronunciation, and an example. A button **"Save word"** sends it to the Word Buffer.

**Free news APIs**
| API | Free limit | Notes |
|---|---|---|
| **GNews** | ~100 requests/day | Good for production-like use of small apps. |
| **NewsData.io** | ~200 credits/day | Categories and languages filters. |
| **The Guardian Open Platform** | Free key | Gives full article text. Great for reading. |
| **NewsAPI.org** | 100 requests/day | Developer plan is for development only, not for production. |

**Free dictionary / word APIs**
| API | Use |
|---|---|
| **Free Dictionary API** (`dictionaryapi.dev`) | Definition, phonetics, audio, examples. No key. |
| **Datamuse** | Related words, synonyms, rhymes. No key. |
| **MyMemory** or **LibreTranslate** | Translate the word to the user's native language. Free limits. |

**Tip:** cache news and word lookups in your database so you do not hit the daily limits.

### 2.4 Word Buffer (saved words)
Fields for each saved word:
```
id, user_id, word, definition, translation, example_sentence,
source_article_url, date_added, times_reviewed, mastery_level
```
Features: list, search, delete, mark as learned, review with spaced repetition (simple: review after 1, 3, 7, 14 days).

### 2.5 Word Game (inspired by Word-wheel / crossword games)
- Build a letter wheel from the letters of a saved word.
- The user finds words that can be made from the letters, and the crossword grid fills in.
- Prioritize saved words as the hidden answers; use Datamuse or a word list to validate other words.
- Reward: coins/stars, streaks, and mark a word as "mastered" after it is found a few times.
- Note: use your own name, art, and design. Do not copy the original game's branding.

### 2.6 Writing: Daily Notes with AI Correction
- Page with a text area: "Write about your day".
- On submit, the AI returns:
  1. The corrected text
  2. A list of mistakes with a short explanation of **why** it was wrong
  3. A better, more natural version
  4. 3 new useful words or phrases (one-click save to Word Buffer)
- Store notes by date so the user sees progress and a calendar/streak.

**Suggested prompt**
```
You are an English teacher. The learner's level is [level].
Return JSON only:
{
  "corrected_text": "...",
  "mistakes": [{"original": "...", "correction": "...", "explanation": "..."}],
  "natural_version": "...",
  "new_vocabulary": [{"word": "...", "meaning": "..."}]
}
Learner text: {text}
```
Use JSON mode / structured output so the UI can display each part nicely.

---

## 3. Suggested Tech Stack (all have free tiers)

| Layer | Option |
|---|---|
| Frontend | **Next.js** (React) or plain React + Vite |
| Styling | Tailwind CSS |
| Backend | Next.js API routes (keeps API keys secret) |
| Database + Auth | **Supabase** (Postgres + login) or Firebase |
| Hosting | **Vercel** or Netlify |

**Security:** never put API keys in frontend code. Call the AI and news APIs from your backend routes.

---

## 4. Database Tables (simple)

```
users            (id, email, level, interests[])
saved_words      (id, user_id, word, definition, translation, example, source_url, mastery, created_at)
daily_notes      (id, user_id, date, original_text, corrected_text, feedback_json)
conversations    (id, user_id, created_at, transcript)
game_progress    (id, user_id, level, coins, streak)
```

---

## 5. Roadmap

| Phase | Goal | Time estimate |
|---|---|---|
| 1 | Project setup, login, database | 2-3 days |
| 2 | Reading page with news and tap-to-define + Word Buffer | 1 week |
| 3 | Writing page with AI correction | 3-4 days |
| 4 | Speaking page (speech recognition + AI + voice) | 1 week |
| 5 | Listening page (YouGlish widget linked to buffer) | 2-3 days |
| 6 | Word game based on saved words | 1-2 weeks |
| 7 | Progress dashboard, streaks, polish, deploy | 1 week |

Build the **Reading + Word Buffer** first, because every other module depends on it.

---

## 6. Things to Watch

- **Rate limits:** free tiers have daily limits. Cache results and add friendly error messages.
- **Browser support:** Web Speech API recognition works best in Chrome/Edge; Safari/Firefox support is limited.
- **Terms of use:** check YouGlish and news API terms before launching publicly (some free plans are non-commercial or development-only).
- **Privacy:** users' voice and writing are personal data. Tell users what you store.
- **Free tiers change:** verify current limits on each provider's website before you start.

---

## 7. Useful Links

- Google AI Studio (Gemini): https://aistudio.google.com
- Groq: https://console.groq.com
- OpenRouter: https://openrouter.ai
- YouGlish widget docs: https://youglish.com/api/doc/js-api
- Free Dictionary API: https://dictionaryapi.dev
- Datamuse: https://www.datamuse.com/api/
- GNews: https://gnews.io
- NewsData.io: https://newsdata.io
- The Guardian Open Platform: https://open-platform.theguardian.com
- Supabase: https://supabase.com
- Vercel: https://vercel.com
- MDN Web Speech API: https://developer.mozilla.org/docs/Web/API/Web_Speech_API