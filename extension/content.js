// Content script to display subtitles on web pages
// This script injects a subtitle overlay similar to YouTube

let subtitleContainer = null;
let currentSubtitle = '';
let subtitleTimeout = null;

// Create subtitle container
function createSubtitleContainer() {
  if (subtitleContainer) {
    return; // Already exists
  }

  subtitleContainer = document.createElement('div');
  subtitleContainer.id = 'real-time-captions-subtitle';
  subtitleContainer.setAttribute('style', `
    position: fixed !important;
    bottom: 80px !important;
    left: 50% !important;
    transform: translateX(-50%) !important;
    z-index: 2147483647 !important;
    pointer-events: none !important;
    max-width: 80% !important;
    text-align: center !important;
    font-family: 'YouTube Noto', Roboto, Arial, Helvetica, sans-serif !important;
    font-size: 20px !important;
    font-weight: 500 !important;
    line-height: 1.4 !important;
    color: #ffffff !important;
    text-shadow: 
      -1px -1px 0 #000,
      1px -1px 0 #000,
      -1px 1px 0 #000,
      1px 1px 0 #000,
      0 0 4px rgba(0, 0, 0, 0.8),
      0 2px 4px rgba(0, 0, 0, 0.8) !important;
    background: rgba(0, 0, 0, 0.7) !important;
    padding: 10px 20px !important;
    border-radius: 4px !important;
    word-wrap: break-word !important;
    opacity: 0 !important;
    transition: opacity 0.3s ease-in-out !important;
    display: block !important;
    visibility: visible !important;
  `);

  document.body.appendChild(subtitleContainer);
}

// Update subtitle text
function updateSubtitle(text) {
  if (!subtitleContainer) {
    createSubtitleContainer();
  }
  
  // Ensure container exists and is in DOM
  if (!subtitleContainer || !document.body.contains(subtitleContainer)) {
    subtitleContainer = null;
    createSubtitleContainer();
  }

  // Clear existing timeout
  if (subtitleTimeout) {
    clearTimeout(subtitleTimeout);
  }

  // Update text
  currentSubtitle = text.trim();
  
  if (currentSubtitle) {
    subtitleContainer.textContent = currentSubtitle;
    subtitleContainer.style.opacity = '1';
    subtitleContainer.style.display = 'block';
    subtitleContainer.style.visibility = 'visible';
    
    console.log('[Content Script] Subtitle updated:', currentSubtitle);
    
    // Auto-hide after 3 seconds of no new text
    subtitleTimeout = setTimeout(() => {
      subtitleContainer.style.opacity = '0';
    }, 3000);
  } else {
    subtitleContainer.style.opacity = '0';
  }
}

// Append to subtitle (for partial transcripts)
function appendSubtitle(text) {
  if (!subtitleContainer) {
    createSubtitleContainer();
  }

  // Clear existing timeout
  if (subtitleTimeout) {
    clearTimeout(subtitleTimeout);
  }

  // Append text
  if (text.trim()) {
    currentSubtitle += (currentSubtitle ? ' ' : '') + text.trim();
    subtitleContainer.textContent = currentSubtitle;
    subtitleContainer.style.opacity = '1';
    
    // Auto-hide after 3 seconds of no new text
    subtitleTimeout = setTimeout(() => {
      subtitleContainer.style.opacity = '0';
    }, 3000);
  }
}

// Clear subtitle
function clearSubtitle() {
  if (subtitleContainer) {
    subtitleContainer.style.opacity = '0';
    currentSubtitle = '';
  }
  if (subtitleTimeout) {
    clearTimeout(subtitleTimeout);
  }
}

// Initialize on page load
function initializeSubtitle() {
  if (document.body) {
    createSubtitleContainer();
  } else {
    document.addEventListener('DOMContentLoaded', createSubtitleContainer);
  }
}

// Initialize immediately
initializeSubtitle();

// Re-initialize on YouTube navigation (for SPA)
if (window.location.hostname.includes('youtube.com')) {
  // Watch for YouTube's navigation events
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      // Re-initialize subtitle container on navigation
      setTimeout(() => {
        if (!subtitleContainer || !document.body.contains(subtitleContainer)) {
          subtitleContainer = null;
          createSubtitleContainer();
        }
      }, 1000);
    }
  }).observe(document, { subtree: true, childList: true });
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Content Script] Received message:', message.type, message);
  if (message.type === 'update_subtitle') {
    updateSubtitle(message.text);
    sendResponse({ success: true });
  } else if (message.type === 'append_subtitle') {
    appendSubtitle(message.text);
    sendResponse({ success: true });
  } else if (message.type === 'clear_subtitle') {
    clearSubtitle();
    sendResponse({ success: true });
  }
  return true; // Keep channel open for async response
});

// Log that content script is loaded
console.log('[Content Script] Real-time captions content script loaded');

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
  if (subtitleContainer && subtitleContainer.parentNode) {
    subtitleContainer.parentNode.removeChild(subtitleContainer);
  }
});

