let websocket = null;
let isRecording = false;
let audioChunkCount = 0;
let currentTabId = null;

const WS_URL = 'ws://localhost:8080';

// Forward transcript to content script on the recorded tab
async function forwardTranscriptToContentScript(text, isFinal = true) {
  try {
    // Use the tab that's being recorded, or fall back to active tab
    let targetTabId = currentTabId;
    
    if (!targetTabId) {
      // Fall back to active tab if no recording tab is set
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs.length > 0) {
        targetTabId = tabs[0].id;
      }
    }
    
    if (targetTabId) {
      // Send message to content script
      chrome.tabs.sendMessage(targetTabId, {
        type: 'update_subtitle',
        text: text
      }).then(() => {
        console.log('[Background] Successfully sent transcript to content script');
      }).catch(err => {
        // Content script might not be ready yet, try to inject it
        console.log('[Background] Could not send transcript to content script, attempting injection:', err.message);
        // Try to inject content script if it's not loaded
        chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          files: ['content.js']
        }).then(() => {
          console.log('[Background] Content script injected, retrying message send');
          // Retry sending the message after injection
          setTimeout(() => {
            chrome.tabs.sendMessage(targetTabId, {
              type: 'update_subtitle',
              text: text
            }).catch(retryErr => {
              console.error('[Background] Failed to send after injection:', retryErr);
            });
          }, 500);
        }).catch(injectErr => {
          console.error('[Background] Failed to inject content script:', injectErr);
        });
      });
    } else {
      console.warn('[Background] No target tab found for subtitle display');
    }
  } catch (error) {
    console.error('Error forwarding transcript:', error);
  }
}

// Connect to WebSocket server
function connectWebSocket() {
  // Close existing connection if it exists and is not open
  if (websocket) {
    if (websocket.readyState === WebSocket.OPEN) {
      return websocket;
    }
    // Close if connecting or closing
    if (websocket.readyState === WebSocket.CONNECTING || websocket.readyState === WebSocket.CLOSING) {
      try {
        websocket.close();
      } catch (e) {
        // Ignore errors
      }
    }
  }

  try {
    websocket = new WebSocket(WS_URL);

    websocket.onopen = () => {
      console.log('Connected to Node.js server');
      chrome.runtime.sendMessage({ type: 'ws_status', connected: true });
    };

    // Listen for transcript messages from server
    websocket.onmessage = (event) => {
      // Only process text messages (transcripts), ignore binary audio data
      if (typeof event.data === 'string') {
        try {
          const data = JSON.parse(event.data);
          console.log('[Background] Received WebSocket message:', data);
          if (data.type === 'transcript' && data.text) {
            const transcriptType = data.is_final ? 'final' : 'interim';
            console.log(`[Background] Processing ${transcriptType} transcript:`, data.text);
            // Forward transcript to content script on active tab
            // Both interim and final results are sent for faster display
            forwardTranscriptToContentScript(data.text, data.is_final);
          } else {
            console.log('[Background] Message type not transcript:', data.type);
          }
        } catch (error) {
          console.error('[Background] Error parsing WebSocket message:', error, 'Data:', event.data);
        }
      } else {
        // Binary message (audio data) - log occasionally for debugging
        if (Math.random() < 0.01) { // Log 1% of binary messages
          console.log('[Background] Received binary audio data, size:', event.data.byteLength || event.data.length);
        }
      }
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
      chrome.runtime.sendMessage({ type: 'ws_status', connected: false, error: 'Connection failed. Make sure Node.js server is running on port 8080.' });
    };

    websocket.onclose = (event) => {
      console.log('WebSocket connection closed', event.code, event.reason);
      chrome.runtime.sendMessage({ type: 'ws_status', connected: false });
      websocket = null; // Clear reference
    };

    return websocket;
  } catch (error) {
    console.error('Error creating WebSocket:', error);
    chrome.runtime.sendMessage({ type: 'ws_status', connected: false, error: error.message });
    return null;
  }
}

// Create or get offscreen document
async function setupOffscreenDocument() {
  // Check if offscreen document already exists
  const clients = await chrome.offscreen.hasDocument();
  if (clients) {
    return;
  }

  // Create offscreen document
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Processing tab audio for transcription'
  });

  console.log('Offscreen document created');
}

// Start capturing tab audio
async function startCapture(tabId) {
  try {
    // Stop any existing capture first to avoid "active stream" error
    if (isRecording) {
      console.log('Stopping existing capture before starting new one...');
      await stopCapture();
      // Wait longer for complete cleanup
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Reset state
    audioChunkCount = 0;
    isRecording = false;

    // Check if tabCapture API is available
    if (!chrome.tabCapture || !chrome.tabCapture.getMediaStreamId) {
      throw new Error('tabCapture API is not available. Make sure the extension has tabCapture permission.');
    }

    // Check for existing captures on this tab
    try {
      const capturedTabs = await chrome.tabCapture.getCapturedTabs();
      const existingCapture = capturedTabs.find(capture => capture.tabId === tabId);
      if (existingCapture && existingCapture.status !== 'stopped' && existingCapture.status !== 'error') {
        console.log('Found existing capture, waiting for it to be released...');
        // Wait and retry
        await new Promise(resolve => setTimeout(resolve, 1000));
        // Check again
        const capturedTabsRetry = await chrome.tabCapture.getCapturedTabs();
        const existingCaptureRetry = capturedTabsRetry.find(capture => capture.tabId === tabId);
        if (existingCaptureRetry && existingCaptureRetry.status !== 'stopped' && existingCaptureRetry.status !== 'error') {
          throw new Error('Tab still has an active capture. Please wait a moment and try again.');
        }
      }
    } catch (err) {
      // getCapturedTabs might not be available in all Chrome versions, ignore if it fails
      if (err.message && err.message.includes('active capture')) {
        throw err;
      }
      console.log('Could not check for existing captures:', err);
    }

    // Setup offscreen document if needed
    await setupOffscreenDocument();

    // Get media stream ID using getMediaStreamId (works in service workers)
    // Retry if it fails (might be because previous stream is still releasing)
    let streamId;
    let retries = 3;
    while (retries > 0) {
      try {
        streamId = await chrome.tabCapture.getMediaStreamId({
          targetTabId: tabId
        });
        
        if (streamId) {
          break;
        }
      } catch (err) {
        console.log(`Failed to get stream ID (${retries} retries left):`, err);
        if (retries > 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      retries--;
    }

    if (!streamId) {
      throw new Error('Failed to get media stream ID. The tab may still have an active capture. Please wait a moment and try again.');
    }

    // Connect to WebSocket
    const ws = connectWebSocket();
    
    if (!ws) {
      throw new Error('Failed to create WebSocket connection. Make sure the Node.js server is running.');
    }
    
    // Wait for WebSocket to be ready
    if (ws.readyState !== WebSocket.OPEN) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('WebSocket connection timeout. Make sure Node.js server is running on port 8080.'));
        }, 5000);
        
        // Store original handlers
        const originalOnOpen = ws.onopen;
        const originalOnError = ws.onerror;
        
        // Override handlers temporarily
        ws.onopen = (event) => {
          clearTimeout(timeout);
          ws.onopen = originalOnOpen; // Restore original
          ws.onerror = originalOnError;
          if (originalOnOpen) originalOnOpen(event);
          resolve();
        };
        
        ws.onerror = (error) => {
          clearTimeout(timeout);
          ws.onopen = originalOnOpen; // Restore original
          ws.onerror = originalOnError;
          if (originalOnError) originalOnError(error);
          reject(new Error('WebSocket connection failed. Check if server is running.'));
        };
      });
    }

    // Wait a moment for offscreen document to be ready, then send stream ID
    setTimeout(() => {
      chrome.runtime.sendMessage({
        type: 'start_audio_capture',
        streamId: streamId
      }).catch(err => {
        console.error('Error sending to offscreen:', err);
      });
    }, 200);

    isRecording = true;
    currentTabId = tabId;

    chrome.runtime.sendMessage({ 
      type: 'capture_status', 
      status: 'recording',
      tabId: tabId 
    });

    console.log('Audio capture started');
  } catch (error) {
    console.error('Error starting capture:', error);
    chrome.runtime.sendMessage({ 
      type: 'capture_status', 
      status: 'error',
      error: error.message 
    });
  }
}

// Stop capturing
async function stopCapture() {
  isRecording = false;
  audioChunkCount = 0; // Reset chunk counter
  
  // Clear subtitle on active tab
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length > 0) {
      chrome.tabs.sendMessage(tabs[0].id, {
        type: 'clear_subtitle'
      }).catch(() => {
        // Ignore errors
      });
    }
  } catch (error) {
    // Ignore errors
  }
  
  currentTabId = null;

  // Stop audio processing in offscreen document
  try {
    // Wait for offscreen to stop
    await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        type: 'stop_audio_capture'
      }, (response) => {
        // Wait a bit for cleanup to complete
        setTimeout(() => {
          resolve();
        }, 300);
      });
      
      // Timeout after 1 second
      setTimeout(() => {
        resolve();
      }, 1000);
    });
  } catch (err) {
    console.error('Error stopping offscreen capture:', err);
  }

  // Wait a bit more to ensure all resources are released
  await new Promise(resolve => setTimeout(resolve, 500));

  chrome.runtime.sendMessage({ 
    type: 'capture_status', 
    status: 'stopped' 
  });

  console.log('Audio capture stopped and cleaned up');
}

// Listen for messages from popup and offscreen document
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle async operations properly
  if (message.type === 'start_capture') {
    // Use a flag to ensure sendResponse is only called once
    let responded = false;
    const safeSendResponse = (response) => {
      if (!responded) {
        responded = true;
        try {
          sendResponse(response);
        } catch (e) {
          console.error('Error sending response:', e);
        }
      }
    };
    
    startCapture(message.tabId).then(() => {
      safeSendResponse({ success: true });
    }).catch((error) => {
      safeSendResponse({ success: false, error: error.message });
    });
    
    // Set a timeout to ensure response is sent even if promise hangs
    setTimeout(() => {
      safeSendResponse({ success: false, error: 'Operation timed out' });
    }, 10000);
    
    return true; // Indicate we will send response asynchronously
  } else if (message.type === 'stop_capture') {
    // Use a flag to ensure sendResponse is only called once
    let responded = false;
    const safeSendResponse = (response) => {
      if (!responded) {
        responded = true;
        try {
          sendResponse(response);
        } catch (e) {
          console.error('Error sending response:', e);
        }
      }
    };
    
    stopCapture().then(() => {
      safeSendResponse({ success: true });
    }).catch((error) => {
      safeSendResponse({ success: false, error: error.message });
    });
    
    // Set a timeout to ensure response is sent even if promise hangs
    setTimeout(() => {
      safeSendResponse({ success: false, error: 'Operation timed out' });
    }, 5000);
    
    return true; // Indicate we will send response asynchronously
  } else if (message.type === 'get_status') {
    // This is synchronous, so we can respond immediately
    sendResponse({ 
      isRecording,
      wsConnected: websocket && websocket.readyState === WebSocket.OPEN 
    });
    return false; // Synchronous response
  } else if (message.type === 'audio_chunk') {
    // Receive audio chunks from offscreen document and forward to WebSocket
    if (isRecording && websocket && websocket.readyState === WebSocket.OPEN) {
      try {
        // Convert array back to Uint8Array, then to ArrayBuffer for WebSocket
        const uint8Array = new Uint8Array(message.data);
        
        // Debug: log occasionally
        audioChunkCount++;
        if (audioChunkCount % 100 === 0) {
          console.log(`[Background] Forwarded ${audioChunkCount} chunks to WebSocket, size: ${uint8Array.length} bytes`);
        }
        
        websocket.send(uint8Array.buffer);
      } catch (error) {
        console.error('Error sending audio chunk:', error);
      }
    } else {
      if (!isRecording) console.warn('[Background] Not recording, ignoring audio chunk');
      if (!websocket) console.warn('[Background] No WebSocket, ignoring audio chunk');
      if (websocket && websocket.readyState !== WebSocket.OPEN) {
        console.warn(`[Background] WebSocket not open (state: ${websocket.readyState}), ignoring audio chunk`);
      }
    }
    // Don't send response for audio chunks to avoid overhead
    return false;
  } else if (message.type === 'audio_capture_started') {
    console.log('Audio capture started in offscreen document');
    sendResponse({ success: true });
    return false;
  } else if (message.type === 'audio_capture_error') {
    console.error('Audio capture error from offscreen:', message.error);
    chrome.runtime.sendMessage({ 
      type: 'capture_status', 
      status: 'error',
      error: message.error 
    });
    sendResponse({ success: true });
    return false;
  }
  return false;
});

