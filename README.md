# Cambodiano

A Cambodian Golden Era music player: a Spotify-style layout with a sidebar, track list and a player bar that keeps playing while you browse, built on the Inkline theme for [Astro](https://astro.build). It is a static site: no server, no database, and it deploys to Cloudflare.

## Features

- Browse (cover grid) and Library (track table) views, with "Play all"
- A persistent player: previous, play/pause, next, seek, volume, and lock-screen controls on phones
- Playlists you make yourself, saved in the visitor's own browser
- Light and dark themes with a toggle, no flash on load
- Space bar plays and pauses
- Covers are generated from each track (a gradient and its first letter) unless you add artwork
- Works on phones: a compact top bar and player
- Add songs by dropping files in a folder and running one command

## Get started

Requires Node 22.23.4 or newer.

```sh
npm install
npm run dev
```

The project comes with three short sample tones so the player works straight away. Delete them when you add your own music.

## Add your music

1. Put your audio files in `public/audio/`. Name them `Artist - Title.mp3` and the artist and title are picked up automatically. Tags inside the files (ID3) are used first when they exist.
2. Run:

   ```sh
   npm run tracks
   ```

   This reads every file and writes `src/data/tracks.json` (title, artist, album, year, duration).
3. Open `src/data/tracks.json` to fix any title or artist by hand. Run `npm run tracks` again whenever you add or remove files: your edits are kept.

Optional fields per track: `album`, `year`, and `cover` (for example `"cover": "/covers/song.jpg"`, with the image in `public/covers/`).

### File size and format

- Use **MP3 or M4A** (about 128 to 256 kbps, roughly 3 to 6 MB a song). WAV and FLAC files are usually too large.
- Cloudflare allows at most **25 MiB per file** on static hosting, and 20,000 files per site on the free plan. A deploy fails if a file is bigger.
- Your GitHub repository also grows with every song. For a large library, host the audio in Cloudflare R2 (or similar) with a public address, and set each track's `src` in `tracks.json` to the full web address, such as `https://media.example.com/song.mp3`.

### Rights

Make sure you have the right to publish every recording. Golden Era music often has complicated ownership, and having a file is not the same as having permission to stream it.

## Make it yours

| You want to change | Edit |
| --- | --- |
| Site name, heading, description, address, maker credit | `src/config.ts` |
| The About page | `src/pages/about.astro` |
| Colors, fonts, spacing | the tokens at the top of `src/styles/global.css` |
| Songs and their details | `src/data/tracks.json` |
| Social image design | `src/utils/og.ts` |
| Favicon | `public/favicon.svg` |

Khmer text uses your device's Khmer fonts (the font list is in `global.css`).

## Deploy to Cloudflare

`wrangler.jsonc` installs dependencies, builds the site, and publishes the `dist` folder.

**Check first:** the top level of your repository must contain `package.json`, `wrangler.jsonc`, `astro.config.ts` and `src/`, not inside another folder.

1. Push the project to GitHub:

   ```sh
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
   git push -u origin main
   ```

   Use git or GitHub Desktop rather than GitHub's web uploader, which tends to miss hidden files such as `.gitignore`.

2. In the Cloudflare dashboard go to **Workers & Pages → Create → Import a repository** and choose your repo.
3. Name the project `cambodiano` (or change `name` in `wrangler.jsonc` to match). Leave **Build command** empty and keep the **Deploy command** as `npx wrangler deploy`.
4. Deploy. Every push to `main` redeploys.
5. For your own domain, open the Worker, then **Settings → Domains & Routes → Add**. Keep `url` in `src/config.ts` in step with it.

To try it from your computer first: `npm install`, `npx wrangler login`, `npm run deploy`.

### Troubleshooting

| What you see | Cause | Fix |
| --- | --- | --- |
| `Could not read package.json`, `No dependencies detected`, or `Could not detect a directory containing static files` | The project files aren't at the top level of the repo | Move them there, or set **Root directory** in **Settings → Build** |
| The deploy fails on a large file | A file is over 25 MiB | Use MP3/M4A, or host the audio in R2 |
| `Node.js v… is not supported by Astro` | The build image's Node is too old | Add a build variable `NODE_VERSION` set to `24` |
| A track won't play | The browser can't play that format, or the file path in `tracks.json` is wrong | Use MP3 or M4A, and run `npm run tracks` again |
| Dragging the progress bar jumps back to the start | The server doesn't support partial file requests | Try it on the deployed site, and tell me if it still happens |
| Playlists are missing on another device | Playlists are saved per browser | This is by design: there are no accounts |

## License

MIT
