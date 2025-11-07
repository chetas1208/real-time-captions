// Offscreen document for audio processing
// This runs in a separate context where getUserMedia is available

let audioContext = null;
let audioProcessor = null;
let outputAudioContext = null;
let outputSource = null;
let mediaStream = null;

// Listen for messages from service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'start_audio_capture') {
    // Handle async operation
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
    
    startAudioCapture(message.streamId).then(() => {
      safeSendResponse({ success: true });
    }).catch((error) => {
      safeSendResponse({ success: false, error: error.message });
    });
    
    return true; // Async response
  } else if (message.type === 'stop_audio_capture') {
    stopAudioCapture();
    sendResponse({ success: true });
    return false; // Synchronous response
  }
  return false;
});

async function startAudioCapture(streamId) {
  // Stop any existing capture first and wait for cleanup
  stopAudioCapture();
  
  // Wait for cleanup to complete
  await new Promise(resolve => setTimeout(resolve, 500));
  
  try {
    // Use getUserMedia with the stream ID to get the actual stream
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId
        }
      },
      video: false
    });

    if (!mediaStream) {
      throw new Error('Failed to get media stream');
    }

    // Create output AudioContext FIRST to preserve audio playback
    // This is critical - must be done before any processing
    outputAudioContext = new AudioContext();
    outputSource = outputAudioContext.createMediaStreamSource(mediaStream);
    // Connect directly to destination to play audio to user (this preserves system audio)
    outputSource.connect(outputAudioContext.destination);
    
    // Resume if suspended (required for autoplay policies)
    if (outputAudioContext.state === 'suspended') {
      await outputAudioContext.resume();
    }

    // Now create separate AudioContext for processing/transcription at 16kHz
    // We can use the same MediaStream in multiple contexts
    audioContext = new AudioContext({ sampleRate: 16000 });
    const source = audioContext.createMediaStreamSource(mediaStream);
    
    // Create a ScriptProcessorNode to get raw audio data for transcription
    // Smaller buffer size (2048) = lower latency but slightly more CPU usage
    // 4096 = balanced, 2048 = faster, 1024 = fastest but more CPU intensive
    audioProcessor = audioContext.createScriptProcessor(2048, 1, 1);
    
    let chunkCount = 0;
    audioProcessor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Convert Float32Array to Int16Array (PCM format)
      const int16Array = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        // Clamp and convert to 16-bit integer
        const s = Math.max(-1, Math.min(1, inputData[i]));
        int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      // Send audio data back to service worker for transcription
      // Convert ArrayBuffer to Uint8Array for proper transmission
      const uint8Array = new Uint8Array(int16Array.buffer);
      chunkCount++;
      
      // Log every 100 chunks (roughly every 2-3 seconds at 16kHz)
      if (chunkCount % 100 === 0) {
        console.log(`[Offscreen] Sent ${chunkCount} audio chunks, size: ${uint8Array.length} bytes`);
      }
      
      chrome.runtime.sendMessage({
        type: 'audio_chunk',
        data: Array.from(uint8Array) // Convert to regular array for message passing
      });
    };

    // Connect source to processor for transcription
    source.connect(audioProcessor);
    // Also connect processor to destination to keep the processing chain active
    audioProcessor.connect(audioContext.destination);
    
    // Resume processing context if suspended
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    // Notify service worker that capture started
    chrome.runtime.sendMessage({
      type: 'audio_capture_started'
    });

    console.log('Audio capture started in offscreen document');
  } catch (error) {
    console.error('Error starting audio capture:', error);
    chrome.runtime.sendMessage({
      type: 'audio_capture_error',
      error: error.message
    });
  }
}

function stopAudioCapture() {
  try {
    // Stop and disconnect audio processor first
    if (audioProcessor) {
      try {
        audioProcessor.disconnect();
      } catch (e) {
        console.error('Error disconnecting processor:', e);
      }
      audioProcessor = null;
    }

    // Stop and disconnect output source
    if (outputSource) {
      try {
        outputSource.disconnect();
      } catch (e) {
        console.error('Error disconnecting output source:', e);
      }
      outputSource = null;
    }

    // Close audio contexts
    if (audioContext) {
      try {
        audioContext.close().catch(e => console.error('Error closing audioContext:', e));
      } catch (e) {
        console.error('Error closing audioContext:', e);
      }
      audioContext = null;
    }

    if (outputAudioContext) {
      try {
        outputAudioContext.close().catch(e => console.error('Error closing outputAudioContext:', e));
      } catch (e) {
        console.error('Error closing outputAudioContext:', e);
      }
      outputAudioContext = null;
    }

    // Stop all media stream tracks
    if (mediaStream) {
      try {
        mediaStream.getTracks().forEach(track => {
          try {
            track.stop();
          } catch (e) {
            console.error('Error stopping track:', e);
          }
        });
      } catch (e) {
        console.error('Error stopping media stream:', e);
      }
      mediaStream = null;
    }

    console.log('Audio capture stopped and cleaned up in offscreen document');
  } catch (error) {
    console.error('Error in stopAudioCapture:', error);
  }
}

