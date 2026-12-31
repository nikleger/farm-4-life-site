# Farm 4 Life site

The public website for Farm 4 Life, by FractiousChimp at Cartload Studios. This is the holding version for farm4.life. It is separate from the game's repo.

Pages: `/`, `/features/`, `/roadmap/`, `/devlog/`, `/press/`, `/about/`. Plain HTML and CSS, no build step. There is no Play button yet.

Everything in the pages and the devlog is written to be public:

- Use the handle FractiousChimp, never a personal name.
- No prices and no launch dates.
- Contact is studio@farm4.life.

The newsletter form is off until MailerLite is set up. The old form is in commit `d81ee1a`, if you want to bring it back.

Look at the site on this computer:

```
node scripts/serve.mjs
```

That also turns on the text editor: open http://127.0.0.1:5177/, press Edit, change the words, then Save (or Ctrl+S). It writes into the page files, and into `devlog/posts.json` for devlog posts. The public site loads the same script but never shows it.

Check links, page weight, and that no personal name or draft note is left in the pages:

```
node scripts/check-site.mjs
```
