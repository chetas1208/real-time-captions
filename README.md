# Real-Time Audio Transcription with Deepgram

A real-time audio transcription system that captures audio from browser tabs and displays live captions on web pages, similar to YouTube subtitles. Built with Deepgram's live transcription API, Node.js, and a Chrome extension.

## Features

- 🎙️ **Real-time audio capture** from any browser tab
- 📝 **Live transcription** using Deepgram's advanced speech recognition
- 💬 **On-screen subtitles** displayed directly on web pages (YouTube-style)
- 🔄 **Bidirectional WebSocket communication** for seamless data flow
- 🎯 **Works on any website** - YouTube, podcasts, video calls, and more

## Architecture

```
┌─────────────────┐      ┌──────────────┐      ┌─────────────┐
│  Chrome Tab     │─────▶│  Extension   │─────▶│  Node.js    │
│  (Audio Source) │      │  (Capture)   │      │  (Server)   │
└─────────────────┘      └──────────────┘      └─────────────┘
                                                       │
                                                       ▼
                                                 ┌─────────────┐
                                                 │  Deepgram   │
                                                 │  (Transcribe)│
                                                 └─────────────┘
                                                       │
                                                       ▼
┌─────────────────┐      ┌──────────────┐      ┌─────────────┐
│  Web Page       │◀─────│  Extension   │◀─────│  Node.js    │
│  (Subtitles)    │      │  (Display)   │      │  (Server)   │
└─────────────────┘      └──────────────┘      └─────────────┘
```

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Google Chrome browser
- Deepgram API key ([Get one here](https://console.deepgram.com/))

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/YuvrajGupta1808/real-time-captions.git
cd real-time-captions
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Deepgram API Key

Create a `.env` file in the project root:

```bash
cp .env.example .env
```

Then edit `.env` and add your Deepgram API key:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key_here
```

**Note:** The `.env` file is already in `.gitignore` and will not be committed to version control.

### 4. Install the Chrome Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **"Developer mode"** (toggle in the top right)
3. Click **"Load unpacked"**
4. Select the `extension` folder from this project
5. The extension icon should appear in your Chrome toolbar

### 5. Start the Server

```bash
npm start
```

Or directly:

```bash
node index.js
```

You should see:
```
WebSocket server listening on ws://localhost:8080
Start the Chrome extension and click 'Start Capturing Tab Audio'
```

## Usage

### Basic Usage

1. **Start the Node.js server** (if not already running):
   ```bash
   npm start
   ```

2. **Open any webpage with audio** (YouTube, podcast, video call, etc.)

3. **Click the extension icon** in your Chrome toolbar

4. **Click "Start Recording"** to begin capturing audio

5. **Speak or play audio** - Subtitles will appear at the bottom of the page in real-time!

6. **Click "Stop Recording"** when finished

### How It Works

1. **Audio Capture**: The extension captures audio from the active browser tab using Chrome's `tabCapture` API
2. **Audio Streaming**: Audio chunks are sent to the Node.js server via WebSocket
3. **Transcription**: The server forwards audio to Deepgram for real-time transcription
4. **Subtitle Display**: Transcripts are sent back to the extension and displayed as subtitles on the page

## Configuration

### Server Configuration (`index.js`)

You can modify the following settings:

Create a `.env` file with:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key_here
PORT=8080  # Optional, defaults to 8080
```

Or set environment variables directly:

```bash
export DEEPGRAM_API_KEY=your_api_key_here
export PORT=8080  # Optional
```

The server will read these values automatically. If `DEEPGRAM_API_KEY` is not set, the server will exit with an error message.

### Deepgram Connection Options

You can modify the Deepgram connection options in `index.js`:
{
  smart_format: true,                  // Enable smart formatting
  model: 'nova-2',                     // Model: 'nova-2', 'nova', 'base', etc.
  language: 'en-US',                   // Language code
  encoding: 'linear16',                // Audio encoding
  sample_rate: 16000,                  // Sample rate (Hz)
  channels: 1                          // Audio channels
}
```

### Extension Configuration

The extension automatically:
- Injects subtitle overlay on all web pages
- Displays subtitles at the bottom center of the page
- Auto-hides subtitles after 3 seconds of inactivity
- Handles YouTube's dynamic page navigation

## Features in Detail

### Real-Time Subtitles

- **YouTube-style appearance**: White text with black shadow, semi-transparent background
- **High z-index**: Always visible above page content
- **Auto-hide**: Subtitles fade out after 3 seconds of no new text
- **Responsive**: Works on any website, including YouTube, Netflix, and more

### Audio Processing

- **16kHz sample rate**: Optimized for speech recognition
- **PCM encoding**: Linear16 format for Deepgram compatibility
- **Low latency**: Real-time streaming with minimal delay

## Troubleshooting

### Subtitles Not Appearing

1. **Check the extension is loaded**:
   - Go to `chrome://extensions/`
   - Verify the extension is enabled

2. **Check the server is running**:
   - Verify Node.js server is running on port 8080
   - Check for connection errors in the browser console (F12)

3. **Check browser console**:
   - Open Developer Tools (F12)
   - Look for `[Content Script]` or `[Background]` messages
   - Check for any error messages

4. **Verify audio is playing**:
   - Make sure audio is actually playing in the tab
   - Check that the tab is not muted

### Server Connection Issues

- **"Not connected to server"**:**
  - Make sure the Node.js server is running
  - Check that port 8080 is not blocked by firewall
  - Verify WebSocket connection in browser console

- **"Failed to capture audio stream"**:**
  - Make sure audio is playing in the tab
  - Try refreshing the page and starting again
  - Check browser permissions for the extension

### Transcription Issues

- **No transcripts appearing**:**
  - Verify your Deepgram API key is correct
  - Check Deepgram account has available credits
  - Ensure audio is clear and not too quiet
  - Check server console for Deepgram errors

## Project Structure

```
real-time-captions/
├── extension/              # Chrome extension files
│   ├── background.js      # Service worker (handles WebSocket & audio routing)
│   ├── content.js         # Content script (displays subtitles)
│   ├── popup.html         # Extension popup UI
│   ├── popup.js           # Popup logic
│   ├── offscreen.js       # Offscreen document (audio processing)
│   ├── manifest.json      # Extension manifest
│   └── subtitles.css      # Subtitle styling
├── index.js               # Node.js server (WebSocket & Deepgram)
├── package.json           # Dependencies
└── README.md             # This file
```

## Development

### Running in Development Mode

1. Make changes to the code
2. Reload the extension in `chrome://extensions/`
3. Restart the Node.js server if you modified `index.js`

### Debugging

- **Extension logs**: Open `chrome://extensions/` → Click "service worker" link
- **Content script logs**: Open Developer Tools (F12) on any webpage
- **Server logs**: Check the terminal where Node.js is running

## API Reference

### Deepgram Models

- `nova-2`: Latest and most accurate (recommended)
- `nova`: Previous generation
- `base`: Faster but less accurate

### Supported Languages

- `en-US`: English (United States)
- `en-GB`: English (United Kingdom)
- `es`: Spanish
- `fr`: French
- [Full list](https://developers.deepgram.com/docs/languages-overview)

## Security Notes

⚠️ **Important**: 
- Never commit your Deepgram API key to version control
- The `.env` file is automatically excluded by `.gitignore`
- Always use `.env` for local development (copy from `.env.example`)
- For production, use secure environment variable management
- Never share your API key publicly

## License

ISC

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support

- **Issues**: [GitHub Issues](https://github.com/YuvrajGupta1808/real-time-captions/issues)
- **Deepgram Docs**: [Deepgram Documentation](https://developers.deepgram.com/)

## Acknowledgments

- Built with [Deepgram](https://www.deepgram.com/) for speech recognition
- Uses Chrome Extension APIs for audio capture
- WebSocket communication via [ws](https://github.com/websockets/ws)

