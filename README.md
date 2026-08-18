# RootLens

Turn vague incidents into verified root causes.

RootLens is an AI incident investigation agent. It asks targeted questions, generates competing hypotheses, researches technical evidence with Exa, analyzes that evidence with Gemini, updates confidence, and produces a verified root-cause report.

## Setup

1. Copy `.env.example` to `.env.local`
2. Add `GEMINI_API_KEY`
3. Optionally add `EXA_API_KEY`
4. Run `npm install`
5. Run `npm run dev`

If Exa is not configured, research runs in mock mode with real documentation URLs.
