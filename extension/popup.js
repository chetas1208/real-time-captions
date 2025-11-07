let isRecording = false;
let isProcessing = false;

// Get current tab
async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// Update UI based on status
function updateStatus(status, message) {
  const statusDiv = document.getElementById('status');
  const statusText = document.getElementById('statusText');
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const micContainer = document.getElementById('micContainer');

  statusDiv.className = `status-${status}`;
  statusText.textContent = message;

  if (status === 'recording') {
    startBtn.style.display = 'none';
    stopBtn.style.display = 'flex';
    stopBtn.disabled = false;
    micContainer.classList.add('recording');
    isRecording = true;
  } else {
    startBtn.style.display = 'flex';
    stopBtn.style.display = 'none';
    startBtn.disabled = isProcessing;
    micContainer.classList.remove('recording');
    isRecording = false;
  }
}

// Set button loading state
function setButtonLoading(button, isLoading) {
  if (isLoading) {
    button.disabled = true;
    button.style.opacity = '0.6';
    button.style.cursor = 'wait';
  } else {
    button.disabled = false;
    button.style.opacity = '1';
    button.style.cursor = 'pointer';
  }
}

// Check connection status
async function checkStatus() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'get_status' });
    if (!response) return;
    
    // Only update if we're not recording and not processing
    if (!isProcessing) {
      if (response.isRecording) {
        updateStatus('recording', 'Recording...');
      } else if (response.wsConnected) {
        updateStatus('connected', 'Ready to record');
      } else {
        updateStatus('disconnected', 'Server not connected');
      }
    }
  } catch (error) {
    if (!isProcessing) {
      updateStatus('disconnected', 'Error checking status');
    }
  }
}

// Start capture
async function startCapture() {
  if (isProcessing || isRecording) return;
  
  try {
    isProcessing = true;
    const startBtn = document.getElementById('startBtn');
    setButtonLoading(startBtn, true);
      updateStatus('connected', 'Starting...');
    
    const tab = await getCurrentTab();
    
    // Send message and wait for response
    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ 
        type: 'start_capture', 
        tabId: tab.id 
      }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
    
    if (response && response.success) {
      // Status will be updated by the capture_status message
      updateStatus('recording', 'Starting...');
    } else {
      throw new Error(response?.error || 'Failed to start capture');
    }
  } catch (error) {
    updateStatus('disconnected', 'Error: ' + error.message);
    isProcessing = false;
    setButtonLoading(document.getElementById('startBtn'), false);
  }
}

// Stop capture
async function stopCapture() {
  if (isProcessing) return;
  
  try {
    isProcessing = true;
    const stopBtn = document.getElementById('stopBtn');
    setButtonLoading(stopBtn, true);
      updateStatus('recording', 'Stopping...');
    
    // Send message and wait for response
    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'stop_capture' }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
    
    if (response && response.success) {
      updateStatus('connected', 'Stopped');
      isRecording = false;
    } else {
      throw new Error(response?.error || 'Failed to stop capture');
    }
  } catch (error) {
    updateStatus('disconnected', 'Error: ' + error.message);
  } finally {
    isProcessing = false;
    setButtonLoading(document.getElementById('stopBtn'), false);
  }
}

// Event listeners
document.getElementById('startBtn').addEventListener('click', startCapture);
document.getElementById('stopBtn').addEventListener('click', stopCapture);

// Listen for status updates from background script
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'ws_status') {
    // Only update if not recording and not processing
    if (!isRecording && !isProcessing) {
      if (message.connected) {
        updateStatus('connected', 'Ready to record');
      } else {
        updateStatus('disconnected', message.error || 'Server not connected');
      }
    }
  } else if (message.type === 'capture_status') {
    isProcessing = false;
    setButtonLoading(document.getElementById('startBtn'), false);
    setButtonLoading(document.getElementById('stopBtn'), false);
    
    if (message.status === 'recording') {
        updateStatus('recording', 'Recording...');
      isRecording = true;
    } else if (message.status === 'stopped') {
      updateStatus('connected', 'Stopped');
      isRecording = false;
    } else if (message.status === 'error') {
      updateStatus('disconnected', 'Error: ' + message.error);
      isRecording = false;
    }
  }
});

// Check status on load and update UI
async function initializeUI() {
  await checkStatus();
  
  // Check status periodically, but less frequently
  setInterval(checkStatus, 3000);
}

// Initialize when popup opens
initializeUI();

