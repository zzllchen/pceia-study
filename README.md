# PCEIA 备考

Study notes, practice questions and timed mock exams for the Malaysian PCEIA insurance agent exam, Part A and Part B, in Chinese with an English switch.

**Open it: https://pceia.marketing-wfcsystems.workers.dev**

- 11 chapters of notes, 627 multiple-choice questions with a reason for every option, 270 revision cards
- A day plan that works back from the exam date
- Works offline after the first visit; progress stays in the browser

This is a self-study tool, not an official Aii site. The notes and questions are our own words. No past papers are included, because Aii has not released any.

## Change something

`content/` holds the notes and questions, `src/` the app. Then:

```
node tools/validate.mjs
node tools/test-core.mjs
node tools/build.mjs
npx wrangler deploy
```

A push to `main` also publishes the GitHub Pages copy from `site/`.
