// 监听父页面的postMessage，自动填充输入框
window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'FILL_INPUTS') {
    document.getElementById('keyword').value = event.data.keyword || '';
    document.getElementById('context').value = event.data.context || '';
  }
});

// 添加重试机制的API调用函数
async function callGLM4API(prompt, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      // 从background.js获取API Key
      const keyResponse = await chrome.runtime.sendMessage({ type: 'GET_API_KEY' });
      if (!keyResponse || !keyResponse.apiKey) {
        throw new Error('无法获取API Key');
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30秒超时

      const resp = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': keyResponse.apiKey
        },
        body: JSON.stringify({
          model: 'glm-4',
          messages: [
            { role: 'user', content: prompt }
          ]
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!resp.ok) {
        throw new Error(`HTTP error! status: ${resp.status}`);
      }

      const data = await resp.json();
      if (data?.choices?.[0]?.message?.content) {
        return data.choices[0].message.content;
      } else {
        throw new Error('API返回格式错误');
      }
    } catch (e) {
      if (e.name === 'AbortError') {
        throw new Error('请求超时');
      }
      if (i === retries - 1) throw e;
      await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1))); // 指数退避重试
    }
  }
}

// 查询按钮点击后，调用智谱API
const queryBtn = document.getElementById('query-btn');
const output = document.getElementById('output');
queryBtn.addEventListener('click', async () => {
  const keyword = document.getElementById('keyword').value.trim();
  const context = document.getElementById('context').value.trim();
  if (!keyword || !context) {
    output.value = '请输入关键词和上下文';
    return;
  }

  const prompt = `你是一个精通语言的词典助手。你的任务是根据所提供的上下文，用中文简洁地解释特定关键词的含义。请不要进行任何额外的对话或说无关的话。\n\n[上下文]\n${context}\n\n[关键词]\n${keyword}\n\n请用中文解释在这个上下文中，"${keyword}"的意思是什么：`;
  
  output.value = '查询中...';
  try {
    const result = await callGLM4API(prompt);
    output.value = result;
  } catch (e) {
    output.value = '查询出错: ' + e.message;
  }
});

// 查询按钮暂不做任何处理 

document.getElementById('minimize-btn')?.addEventListener('click', () => {
  // 让content.js处理最小化逻辑（直接隐藏iframe即可）
  window.parent.postMessage({ type: 'MINIMIZE_SIDEBAR' }, '*');
}); 