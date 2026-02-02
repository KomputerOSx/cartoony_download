const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

//test
// Helper function to wait/delay
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// File to track progress
const PROGRESS_FILE = path.resolve(__dirname, "download-progress.json");

// Load progress from file
function loadProgress() {
  if (fs.existsSync(PROGRESS_FILE)) {
    const data = fs.readFileSync(PROGRESS_FILE, "utf8");
    return JSON.parse(data);
  }
  return { completed: [], failed: [] };
}

// Save progress to file
function saveProgress(progress) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
}

async function getAllEpisodeLinks(page, seriesUrl) {
  console.log("Navigating to series page to get episode list...");
  await page.goto(seriesUrl, { waitUntil: "networkidle2" });

  console.log("Extracting episode URLs...");
  const episodeLinks = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll("a.episode-list-item"));
    return links.map((link) => ({
      url: link.href,
      title:
        link.querySelector("span.fw-light")?.textContent.trim() || "Unknown",
    }));
  });

  console.log(`Found ${episodeLinks.length} episodes!`);
  return episodeLinks;
}

async function downloadEpisode(
  page,
  client,
  episodeUrl,
  episodeTitle,
  quality = "FULL HD"
) {
  let downloadCompleted = false;

  // Set up download progress listener
  const progressHandler = (event) => {
    if (event.state === "completed") {
      downloadCompleted = true;
    }
  };
  client.on("Browser.downloadProgress", progressHandler);

  try {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`Downloading: ${episodeTitle}`);
    console.log(`URL: ${episodeUrl}`);
    console.log(`${"=".repeat(60)}\n`);

    await page.goto(episodeUrl, { waitUntil: "networkidle2" });

    console.log("Clicking video player to start loading...");
    await page.waitForSelector("button.play-icon-button", { timeout: 10000 });
    await page.click("button.play-icon-button");

    // Mute the video
    await delay(500);
    await page.evaluate(() => {
      const video = document.querySelector("video");
      if (video) {
        video.muted = true;
      }
    });
    console.log("Video muted");

    console.log("Waiting for download button to enable...");
    await page.waitForFunction(
      () => {
        const btn = document.querySelector("button.download-button");
        return btn && window.getComputedStyle(btn).opacity !== "0.5";
      },
      { timeout: 30000 }
    );

    console.log("Download button is now enabled!");
    await delay(1000);

    console.log("Clicking download button...");
    await page.click("button.download-button");

    console.log("Waiting for modal to appear...");
    await page.waitForSelector(".dialog.rtl-dialog", { timeout: 5000 });
    await delay(500);

    console.log(`Selecting ${quality} quality...`);
    await page.evaluate((selectedQuality) => {
      const qualityButtons = document.querySelectorAll(".quality-item");
      for (const button of qualityButtons) {
        const label = button.querySelector(".quality-label");
        if (label && label.textContent.trim() === selectedQuality) {
          button.click();
          return;
        }
      }
    }, quality);

    console.log("Download initiated! Waiting for download to complete...");
    await delay(2000);

    // Wait for download to complete
    let waitTime = 0;
    const maxWaitTime = 600000; // 10 minutes
    while (!downloadCompleted && waitTime < maxWaitTime) {
      await delay(2000);
      waitTime += 2000;
    }

    if (downloadCompleted) {
      console.log(`✓ Download complete: ${episodeTitle}`);
      return true;
    } else {
      console.log(`✗ Download timed out: ${episodeTitle}`);
      return false;
    }
  } catch (error) {
    console.error(`✗ Error downloading ${episodeTitle}:`, error.message);
    return false;
  } finally {
    // Remove listener
    client.off("Browser.downloadProgress", progressHandler);
    downloadCompleted = false;
  }
}

async function downloadAllEpisodes(
  seriesUrl,
  quality = "FULL HD",
  delayBetweenEpisodes = 3000
) {
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();

  // Set download path
  const downloadPath = path.resolve(__dirname, "downloads");
  const client = await page.target().createCDPSession();
  await client.send("Page.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: downloadPath,
  });
  await client.send("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: downloadPath,
    eventsEnabled: true,
  });

  try {
    // Get all episode links
    const episodes = await getAllEpisodeLinks(page, seriesUrl);

    // Load progress
    const progress = loadProgress();
    console.log(
      `\nProgress loaded: ${progress.completed.length} completed, ${progress.failed.length} failed\n`
    );

    // Filter out already completed episodes
    const remainingEpisodes = episodes.filter(
      (ep) => !progress.completed.includes(ep.url)
    );
    console.log(`Episodes remaining: ${remainingEpisodes.length}\n`);

    // Download each episode
    for (let i = 0; i < remainingEpisodes.length; i++) {
      const episode = remainingEpisodes[i];
      console.log(
        `\n[${i + 1}/${remainingEpisodes.length}] Starting download...`
      );

      const success = await downloadEpisode(
        page,
        client,
        episode.url,
        episode.title,
        quality
      );

      if (success) {
        progress.completed.push(episode.url);
        // Remove from failed if it was there
        progress.failed = progress.failed.filter((url) => url !== episode.url);
      } else {
        if (!progress.failed.includes(episode.url)) {
          progress.failed.push(episode.url);
        }
      }

      // Save progress after each episode
      saveProgress(progress);

      // Delay between episodes (except after the last one)
      if (i < remainingEpisodes.length - 1) {
        console.log(
          `\nWaiting ${
            delayBetweenEpisodes / 1000
          } seconds before next episode...\n`
        );
        await delay(delayBetweenEpisodes);
      }
    }

    console.log("\n" + "=".repeat(60));
    console.log("ALL EPISODES PROCESSED!");
    console.log("=".repeat(60));
    console.log(`Total episodes: ${episodes.length}`);
    console.log(`Successfully downloaded: ${progress.completed.length}`);
    console.log(`Failed: ${progress.failed.length}`);

    if (progress.failed.length > 0) {
      console.log("\nFailed episodes:");
      progress.failed.forEach((url) => console.log(`  - ${url}`));
    }
  } catch (error) {
    console.error("Error occurred:", error.message);
  } finally {
    await browser.close();
  }
}

// Configuration
const seriesUrl = "https://cartoony.net/watch/1088"; // TV show home page
const quality = "FULL HD"; // Options: 'FULL HD', 'HD', 'SD', 'LOW'
const delayBetweenEpisodes = 3000; // 3 seconds delay between episodes

downloadAllEpisodes(seriesUrl, quality, delayBetweenEpisodes);
