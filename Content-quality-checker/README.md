# Content Quality Checker (Netlify)

Paste text or a URL and get an overall score plus Value, Originality, Readiness, Grammar, Uniqueness, E-E-A-T, Trust and Valuable information scores, with issues and fixes.

## Deploy
Functions need a real deploy, so use one of these (drag-and-drop may skip the functions):
1. Push this folder to GitHub, then Netlify > Add new site > Import from Git (no build command, publish dir `public`, already set in netlify.toml), or
2. `npm i -g netlify-cli`, then `netlify deploy --prod` in this folder.

## Environment variables (Site configuration > Environment variables)
| Name | Required | Example |
|---|---|---|
| `AI_API_KEY` | yes | your provider key |
| `AI_BASE_URL` | yes | any OpenAI-compatible endpoint, e.g. `https://api.deepseek.com` or `https://openrouter.ai/api/v1` |
| `AI_MODEL` | yes | model name from your provider, e.g. `deepseek-chat` |
| `BRAVE_API_KEY` | recommended | Brave Search API key (free tier) for reliable uniqueness checks. Without it, a best-effort DuckDuckGo fallback is used and may be blocked. |

Keys stay on the server inside the functions; they are never sent to the browser.

## Notes
- Analysis calls take longer than Netlify's default 10 s synchronous function limit on some plans. If you see timeouts, raise the function timeout in Netlify settings (limits depend on your plan) or use a faster model.
- Small models (around 7B) may return weaker scores or invalid JSON. A larger model gives better results.
- Uniqueness checks 5 sampled passages against web search. It is not a full plagiarism scan.
- URL fetching blocks localhost and private network addresses. Pages that need login or render content with JavaScript may return little text; paste the text instead.

## Files
- `public/index.html` the app
- `netlify/functions/extract.js` reads a page from a URL
- `netlify/functions/analyze.js` AI scoring for 7 checks
- `netlify/functions/uniqueness.js` online uniqueness check
- `netlify/lib/util.js` shared helpers
