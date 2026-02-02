# Cartoony Episode Downloader

Simple script to download episodes from cartoony.net using Puppeteer.

## Setup

1. Install dependencies:
```bash
npm install
```

## Usage

### Download All Episodes (Recommended)

Download an entire series automatically:

1. Edit `download-all-episodes.js` and set your series URL and desired quality:
```javascript
const seriesUrl = 'https://cartoony.net/watch/1087'; // Series page URL
const quality = 'FULL HD'; // Options: 'FULL HD', 'HD', 'SD', 'LOW'
const delayBetweenEpisodes = 3000; // 3 seconds delay between episodes
```

2. Run the script:
```bash
node download-all-episodes.js
```

**Features:**
- Automatically downloads all episodes in the series
- Tracks progress in `download-progress.json`
- Can resume if interrupted (just run the script again)
- Shows detailed progress for each episode
- Summary report at the end

### Download Single Episode

Download just one episode:

1. Edit `download-episode.js` and set your episode URL and desired quality:
```javascript
const episodeUrl = 'https://cartoony.net/watch/1087/13724'; // Change this
const quality = 'FULL HD'; // Options: 'FULL HD', 'HD', 'SD', 'LOW'
```

2. Run the script:
```bash
node download-episode.js
```

## Quality Options

- `FULL HD` - 1920x1080
- `HD` - 1280x720
- `SD` - 854x480
- `LOW` - 640x360

## Progress Tracking

The `download-all-episodes.js` script saves progress to `download-progress.json`:
- If the script is interrupted, just run it again - it will skip already downloaded episodes
- To start fresh, delete `download-progress.json`
- Failed episodes are tracked and can be retried

## Notes

- Downloads are saved in the `downloads/` folder
- The browser will open in non-headless mode so you can see what's happening
- Videos are automatically muted during download
- The browser stays open until each download completes
- If something goes wrong, check the console output for error messages
