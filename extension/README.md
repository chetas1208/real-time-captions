# Chrome Extension - Real-Time Audio Transcription Extension

This Chrome extension captures audio from browser tabs, streams it to a Node.js server for transcription, and displays real-time subtitles directly on web pages.

## Features

- 🎙️ Captures audio from any browser tab
- 📡 Streams audio to Node.js server via WebSocket
- 💬 Displays real-time subtitles on web pages (YouTube-style)
- 🎯 Works on any website (YouTube, Netflix, podcasts, etc.)
- 🔄 Handles dynamic page navigation (YouTube SPA support)

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **"Developer mode"** (toggle in the top right)
3. Click **"Load unpacked"**
4. Select the `extension` folder from this project
5. The extension icon should appear in your Chrome toolbar

**Note:** Icon files are optional. If you don't have icon files in the `icons/` folder, Chrome will use a default icon. The extension will work fine without custom icons.

## Usage

1. **Start the Node.js server** (must be running first):
   ```bash
   npm start
   ```

2. **Navigate to any webpage with audio** (YouTube, podcast, video call, etc.)

3. **Click the extension icon** in your Chrome toolbar

4. **Click "Start Recording"** to begin capturing audio

5. **Speak or play audio** - Subtitles will appear at the bottom of the page in real-time!

6. **Click "Stop Recording"** when finished

## How It Works

### Audio Capture Flow

1. **Background Script** (`background.js`):
   - Manages WebSocket connection to Node.js server
   - Handles audio capture requests
   - Routes audio chunks to the server
   - Receives transcripts and forwards to content script

2. **Offscreen Document** (`offscreen.js`):
   - Processes audio from `chrome.tabCapture` API
   - Converts audio to PCM format (16kHz, linear16)
   - Sends audio chunks to background script

3. **Content Script** (`content.js`):
   - Injects subtitle overlay on web pages
   - Receives transcript messages from background script
   - Updates subtitle display in real-time
   - Handles YouTube's dynamic navigation

4. **Popup UI** (`popup.html`/`popup.js`):
   - Provides start/stop controls
   - Shows connection status
   - Displays recording state

## File Structure

```
extension/
├── manifest.json       # Extension configuration and permissions
├── background.js       # Service worker (WebSocket & audio routing)
├── content.js          # Content script (subtitle display)
├── popup.html          # Extension popup UI
├── popup.js            # Popup logic and controls
├── offscreen.html      # Offscreen document HTML
├── offscreen.js        # Audio processing in offscreen context
├── subtitles.css       # Subtitle styling
└── icons/              # Extension icons (optional)
```

## Permissions

The extension requires the following permissions:

- **`tabCapture`**: To capture audio from browser tabs
- **`tabs`**: To access tab information and send messages
- **`activeTab`**: To interact with the current active tab
- **`offscreen`**: To process audio in an offscreen document
- **`scripting`**: To inject content scripts dynamically
- **`<all_urls>`**: To inject content scripts on all websites

## Subtitle Display

### Styling

Subtitles are displayed with:
- **Position**: Fixed at bottom center (80px from bottom)
- **Style**: White text with black shadow, semi-transparent background
- **Font**: YouTube Noto, Roboto, or system fonts
- **Size**: 20px font size
- **Z-index**: Maximum (2147483647) to ensure visibility
- **Auto-hide**: Fades out after 3 seconds of no new text

### Customization

To customize subtitle appearance, edit `subtitles.css` or modify the inline styles in `content.js`.

## Troubleshooting

### Subtitles Not Appearing

1. **Check extension is loaded**:
   - Go to `chrome://extensions/`
   - Verify extension is enabled

2. **Check server connection**:
   - Ensure Node.js server is running on port 8080
   - Check browser console (F12) for connection errors
   - Look for `[Background]` messages in service worker console

3. **Check content script**:
   - Open Developer Tools (F12) on any webpage
   - Look for `[Content Script]` messages
   - Verify subtitle container exists in DOM

4. **Verify audio is playing**:
   - Make sure audio is actually playing in the tab
   - Check that the tab is not muted

### Connection Issues

- **"Not connected to server"**:
  - Make sure Node.js server is running
  - Check that port 8080 is not blocked
  - Verify WebSocket connection in browser console

- **"Failed to capture audio stream"**:
  - Make sure audio is playing in the tab
  - Try refreshing the page and starting again
  - Check browser permissions for the extension

### Debugging

1. **Service Worker Console**:
   - Go to `chrome://extensions/`
   - Find your extension
   - Click "service worker" link to open console
   - Look for `[Background]` prefixed messages

2. **Content Script Console**:
   - Open Developer Tools (F12) on any webpage
   - Check Console tab
   - Look for `[Content Script]` prefixed messages

3. **Popup Console**:
   - Right-click extension icon → "Inspect popup"
   - Check console for popup-related messages

## Technical Details

### Audio Processing

- **Sample Rate**: 16kHz (optimized for speech recognition)
- **Encoding**: Linear16 PCM
- **Channels**: Mono (1 channel)
- **Chunk Size**: 4096 samples per chunk

### WebSocket Communication

- **Protocol**: WebSocket (ws://)
- **Port**: 8080 (configurable in server)
- **Message Types**:
  - Binary: Audio chunks (extension → server)
  - JSON: Transcripts (server → extension)

### Content Script Injection

- **Injection**: Automatic on all URLs via manifest
- **Timing**: `document_idle` (after page loads)
- **Re-injection**: Automatic on YouTube navigation changes

## Browser Compatibility

- ✅ Chrome (recommended)
- ✅ Edge (Chromium-based)
- ✅ Brave
- ⚠️ Firefox (not tested, may require modifications)
- ❌ Safari (not supported)

## Security Considerations

- The extension requires broad permissions to capture audio from any tab
- Audio data is sent to your local Node.js server (not to external services)
- Deepgram API key is stored in the Node.js server (not in the extension)
- No data is stored locally by the extension

## License

ISC

