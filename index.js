require('dotenv').config();
const { createClient, LiveTranscriptionEvents } = require("@deepgram/sdk");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;
const deepgramApiKey = process.env.DEEPGRAM_API_KEY;

if (!deepgramApiKey) {
  console.error('Error: DEEPGRAM_API_KEY is not set in environment variables.');
  console.error('Please create a .env file with your Deepgram API key:');
  console.error('DEEPGRAM_API_KEY=your_api_key_here');
  process.exit(1);
}

let deepgramConnection = null;
let extensionWs = null; // Store WebSocket connection for sending transcripts back

// Create Deepgram connection
function createDeepgramConnection() {
  // Initialize the Deepgram SDK
  const deepgram = createClient(deepgramApiKey);

  // Create a websocket connection to Deepgram
  const connection = deepgram.listen.live({
    smart_format: true,
    model: 'nova-2', // Use 'nova' or 'base' for faster but less accurate results
    language: 'en-US',
    encoding: 'linear16',
    sample_rate: 16000,
    channels: 1,
    interim_results: true, // Enable partial transcripts for faster display
    endpointing: 300, // Shorter endpointing (ms) = faster results
    vad_events: true, // Voice activity detection for faster response
  });

  // Listen for any transcripts received from Deepgram and write them to the console.
  connection.on(LiveTranscriptionEvents.Transcript, (data) => {
    // Extract and print only the transcript text
    if (data.channel?.alternatives?.[0]?.transcript) {
      const transcript = data.channel.alternatives[0].transcript;
      if (transcript.trim()) {
        const isFinal = data.is_final || false;
        const transcriptType = isFinal ? 'Final' : 'Interim';
        console.log(`${transcriptType} Transcript:`, transcript);
        
        // Send transcript back to extension via WebSocket
        // Process both interim and final results for faster display
        if (extensionWs && extensionWs.readyState === WebSocket.OPEN) {
          try {
            const message = JSON.stringify({
              type: 'transcript',
              text: transcript,
              is_final: isFinal // Indicate if this is a final or interim result
            });
            extensionWs.send(message);
            if (isFinal) {
              console.log('Sent final transcript to extension:', transcript);
            }
          } catch (error) {
            console.error('Error sending transcript to extension:', error);
          }
        } else {
          console.warn('Extension WebSocket not available or not open. State:', extensionWs ? extensionWs.readyState : 'null');
        }
      }
    }
  });

  // Listen for the connection to close.
  connection.on(LiveTranscriptionEvents.Close, () => {
    console.log("Deepgram connection closed. Will reconnect automatically.");
    deepgramConnection = null;
  });

  // Listen for errors
  connection.on(LiveTranscriptionEvents.Error, (error) => {
    console.error("Deepgram error:", error);
    // On error, reset connection so it can be recreated
    if (error.message && error.message.includes('closed')) {
      deepgramConnection = null;
    }
  });

  return connection;
}

// Get or create Deepgram connection
function getDeepgramConnection() {
  if (!deepgramConnection) {
    deepgramConnection = createDeepgramConnection();
  }
  return deepgramConnection;
}

// Initialize WebSocket server first
const wss = new WebSocket.Server({ port: PORT });

console.log(`WebSocket server listening on ws://localhost:${PORT}`);
console.log("Start the Chrome extension and click 'Start Capturing Tab Audio'");

wss.on("connection", (ws) => {
  console.log("Chrome extension connected");
  
  // Store WebSocket connection for sending transcripts back
  extensionWs = ws;

  // Create Deepgram connection
  const connection = createDeepgramConnection();
  deepgramConnection = connection;

  connection.on(LiveTranscriptionEvents.Open, () => {
    console.log("Connected to Deepgram. Ready to transcribe audio...");
  });

  // Forward audio chunks from extension to Deepgram
  ws.on("message", (audioData) => {
    try {
      // Get connection (will recreate if needed)
      let conn = getDeepgramConnection();
      
      if (conn) {
        conn.send(audioData);
      } else {
        console.error("Deepgram connection not available, reconnecting...");
        conn = createDeepgramConnection();
        deepgramConnection = conn;
        conn.send(audioData);
      }
    } catch (error) {
      console.error("Error sending audio to Deepgram:", error);
      // Try to recreate connection
      try {
        deepgramConnection = null;
        const newConn = createDeepgramConnection();
        deepgramConnection = newConn;
        newConn.send(audioData);
      } catch (reconnectError) {
        console.error("Failed to reconnect:", reconnectError);
      }
    }
  });

  ws.on("close", () => {
    console.log("Chrome extension disconnected");
    extensionWs = null; // Clear reference
    deepgramConnection = null; // Reset connection for next client
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error);
    extensionWs = null; // Clear reference on error
    deepgramConnection = null; // Reset connection on error
  });
});

wss.on("error", (error) => {
  console.error("WebSocket server error:", error);
});