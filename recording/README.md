# Recording the judge walkthrough

The app source is in this package. The recording uses the merchant and bill-payer app, its iPhone concept frame and its isolated judge session. The presentation captions outside the phone are added during capture.

## Run the interactive app

Use Node.js 22 or newer. From the extracted folder, run `npm ci --legacy-peer-deps`, then `npm run build` and `node server.mjs`. Open http://127.0.0.1:4817/ for the phone preview or http://127.0.0.1:4817/app?judge#/paymentmix to rehearse the judge actions.

## Reproduce the video

Use Windows with Microsoft Edge and the Microsoft Zira Desktop speech voice. Install FFmpeg with the H.264 and AAC encoders. Put ffmpeg.exe on PATH or set the FFMPEG environment variable to its absolute path. Keep the local app server running and run `node recording/record.cjs` in a second terminal from the package root.

The script renders twelve 15-second scenes, captures the running browser inside the iPhone frame, and mixes an English synthetic voiceover into a 1920 × 1080 MP4. An optional first argument selects the output filename. Intermediate WAV files are written into a new temporary directory. Edit recording/scenes.json to change the spoken script and presentation text. The example payment and pilot results are simulated.
