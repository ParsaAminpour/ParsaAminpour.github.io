# Parsa Amini: Personal Site

Hugo site for [parsaamini.github.io](https://ParsaAminpour.github.io). Plain static HTML and CSS built by Hugo, with light and dark themes.

## Local dev

```bash
hugo server
# → http://localhost:1313
```

## Deploy

Push to `main`. GitHub Actions builds with Hugo `0.128.0` and deploys to GitHub Pages automatically.

## File map

```
hugo.toml                # Hugo config, no theme
layouts/index.html       # Homepage template
layouts/blog/single.html # Article and coming soon template
layouts/partials/        # Shared pieces
data/experience.yaml     # Work experience
data/skills.yaml         # Skills
data/posts.yaml          # Article list
static/css/site.css      # Colours, base styles, top bar (shared)
static/css/home.css      # Homepage styles
static/css/article.css   # Article styles
static/js/theme.js       # Light/dark toggle
static/js/scene.js       # Hero artwork: the pixel art room
static/js/portraits.js   # The two framed portraits in the hero
static/js/article.js     # Contents list and image zoom
content/blog/*.html      # Articles
static/blog/images/      # Article images
static/images/           # Avatar and logos
```

## How to migrate from the old hugo-coder setup

1. **Replace your existing repo contents** with this folder's contents and keep the `.git/` folder.
2. Remove the `.gitmodules` file and the `themes/` submodule (no longer used).
3. Delete `resources/`, `public/`, `.hugo_build.lock` if present (build artifacts).
4. Commit and push.

```bash
# In your existing repo:
git rm --cached -r themes/
git rm .gitmodules
rm -rf themes/ resources/ public/ .hugo_build.lock

# Then copy the new files in and commit
git add .
git commit -m "Redesign: dark theme with floating dock nav"
git push origin main
```

GitHub Pages will rebuild in ~1 minute.

## Editing content

- Jobs, skills and the article list: edit the files in `data/`.
- About, contact and newsletter text: edit `layouts/index.html`.
- New article: copy a file in `content/blog/`, edit the settings at the top, then add it to `data/posts.yaml`.
  Give each `<h2>` an `id` so it shows in the contents list.
- Coming soon article: set `comingSoon: true`. Remove that line and the `build` lines once it is written.
- Link to the X post: set `xPost` to its address.
