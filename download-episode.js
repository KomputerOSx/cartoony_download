const puppeteer = require('puppeteer');
const path = require('path');

// Helper function to wait/delay
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function downloadEpisode(episodeUrl, quality = 'FULL HD') {
  const browser = await puppeteer.launch({
    headless: false, // Keep false to see what's happening
    defaultViewport: null,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Set download path
  const downloadPath = path.resolve(__dirname, 'downloads');
  const client = await page.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloadPath
  });

  // Track download completion
  let downloadCompleted = false;
  client.on('Browser.downloadProgress', (event) => {
    if (event.state === 'completed') {
      console.log('Download completed!');
      downloadCompleted = true;
    } else if (event.state === 'inProgress') {
      console.log(`Download progress: ${event.receivedBytes} bytes`);
    }
  });
  await client.send('Browser.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloadPath,
    eventsEnabled: true
  });

  try {
    console.log('Navigating to episode page...');
    await page.goto(episodeUrl, { waitUntil: 'networkidle2' });

    console.log('Clicking video player to start loading...');
    // Click on the play button overlay
    await page.waitForSelector('button.play-icon-button', { timeout: 10000 });
    await page.click('button.play-icon-button');

    // Mute the video
    await delay(500);
    await page.evaluate(() => {
      const video = document.querySelector('video');
      if (video) {
        video.muted = true;
      }
    });
    console.log('Video muted');

    console.log('Waiting for download button to enable...');
    // Wait for download button to become enabled (opacity changes from 0.5)
    await page.waitForFunction(
      () => {
        const btn = document.querySelector('button.download-button');
        return btn && window.getComputedStyle(btn).opacity !== '0.5';
      },
      { timeout: 30000 }
    );

    console.log('Download button is now enabled!');
    await delay(1000); // Small delay to ensure everything is ready

    console.log('Clicking download button...');
    await page.click('button.download-button');

    console.log('Waiting for modal to appear...');
    await page.waitForSelector('.dialog.rtl-dialog', { timeout: 5000 });
    await delay(500);

    console.log(`Selecting ${quality} quality...`);
    // Click on the quality button that has the matching label
    await page.evaluate((selectedQuality) => {
      const qualityButtons = document.querySelectorAll('.quality-item');
      for (const button of qualityButtons) {
        const label = button.querySelector('.quality-label');
        if (label && label.textContent.trim() === selectedQuality) {
          button.click();
          return;
        }
      }
    }, quality);

    console.log('Download initiated! Waiting for download to complete...');
    await delay(2000); // Give it a moment to start

    // Wait for download to complete (check every 2 seconds, max 10 minutes)
    let waitTime = 0;
    const maxWaitTime = 600000; // 10 minutes
    while (!downloadCompleted && waitTime < maxWaitTime) {
      await delay(2000);
      waitTime += 2000;
    }

    if (downloadCompleted) {
      console.log('Download complete! Check your downloads folder.');
    } else {
      console.log('Download timed out after 10 minutes. Check downloads folder manually.');
    }

  } catch (error) {
    console.error('Error occurred:', error.message);
  } finally {
    await browser.close();
  }
}

// Example usage
const episodeUrl = 'https://cartoony.net/watch/1087/13724'; // Episode 1
const quality = 'FULL HD'; // Options: 'FULL HD', 'HD', 'SD', 'LOW'

downloadEpisode(episodeUrl, quality);
