// 目前暂不做任何处理

// 存储API Key
chrome.storage.local.set({ 'glm4_api_key': '242151e2b2f74cf7825afa31decc47fc.FujKh6N3YRS79yJJ' });

// 监听来自sidebar的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_API_KEY') {
    chrome.storage.local.get(['glm4_api_key'], (result) => {
      sendResponse({ apiKey: result.glm4_api_key });
    });
    return true; // 保持消息通道开启
  }
});
