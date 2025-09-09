// 检查是否已插入侧边栏，避免重复插入
console.log('content.js loaded');
if (!window.__sidebar_injected) {
  window.__sidebar_injected = true;
  const iframe = document.createElement('iframe');
  iframe.src = chrome.runtime.getURL('sidebar.html');
  iframe.id = '__chrome_plugin_sidebar';
  iframe.style.position = 'fixed';
  iframe.style.top = '0';
  iframe.style.right = '0';
  iframe.style.width = '300px';
  iframe.style.height = '100vh';
  iframe.style.zIndex = '999999';
  iframe.style.border = 'none';
  iframe.style.background = 'transparent';
  iframe.style.transition = 'width 0.2s';
  document.body.appendChild(iframe);

  // 可调节宽度
  const resizer = document.createElement('div');
  resizer.style.position = 'fixed';
  resizer.style.top = '0';
  resizer.style.right = '300px';
  resizer.style.width = '6px';
  resizer.style.height = '100vh';
  resizer.style.cursor = 'ew-resize';
  resizer.style.zIndex = '1000000';
  resizer.style.background = 'rgba(0,0,0,0.01)';
  document.body.appendChild(resizer);

  let isResizing = false;
  resizer.addEventListener('mousedown', (e) => {
    isResizing = true;
    document.body.style.userSelect = 'none';
  });
  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    if (newWidth >= 200 && newWidth <= 600) {
      iframe.style.width = newWidth + 'px';
      resizer.style.right = newWidth + 'px';
    }
  });
  document.addEventListener('mouseup', () => {
    isResizing = false;
    document.body.style.userSelect = '';
  });
}

function setSidebarMargin(width) {
  document.documentElement.style.transition = 'all 0.2s';
  document.body.style.transition = 'all 0.2s';
  document.documentElement.style.overflowX = 'auto';
  document.body.style.width = `calc(100vw - ${width})`;
  document.body.style.marginRight = '0';

  // 兼容百度等特殊结构：为body下所有一级可见div设置margin-right
  Array.from(document.body.children).forEach(child => {
    if (child.nodeType === 1 && child.tagName !== 'SCRIPT' && child.tagName !== 'IFRAME') {
      child.style.transition = 'margin-right 0.2s';
      child.style.marginRight = width;
    }
  });
}

function resetSidebarMargin() {
  document.body.style.width = '';
  document.body.style.marginRight = '';
  document.documentElement.style.overflowX = '';
  Array.from(document.body.children).forEach(child => {
    if (child.nodeType === 1 && child.tagName !== 'SCRIPT' && child.tagName !== 'IFRAME') {
      child.style.marginRight = '';
    }
  });
}

function getSidebarWidth() {
  const iframe = document.getElementById('__chrome_plugin_sidebar');
  return iframe ? iframe.style.width || '300px' : '300px';
}

function updateSidebarStyle(width) {
  let styleElement = document.getElementById('my-extension-sidebar-styles');
  if (!styleElement) {
    styleElement = document.createElement('style');
    styleElement.id = 'my-extension-sidebar-styles';
    document.head.appendChild(styleElement);
  }
  
  // 使用更具体的选择器和!important来避免样式冲突
  styleElement.textContent = `
    html {
      overflow-x: auto !important;
    }
    body {
      width: calc(100vw - ${width}) !important;
      margin-right: ${width} !important;
      transition: margin-right 0.3s ease-in-out !important;
      overflow-x: visible !important;
    }
    /* 处理常见的固定定位元素 */
    body > .fixed-right,
    body > .position-fixed,
    body > [style*="position: fixed"],
    body > [style*="position:fixed"] {
      right: ${width} !important;
      transition: right 0.3s ease-in-out !important;
    }
    /* 处理常见的绝对定位元素 */
    body > .absolute-right,
    body > .position-absolute,
    body > [style*="position: absolute"],
    body > [style*="position:absolute"] {
      right: ${width} !important;
      transition: right 0.3s ease-in-out !important;
    }
  `;

  // 创建MutationObserver监听DOM变化
  if (!window.__sidebar_observer) {
    window.__sidebar_observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === 1) { // 元素节点
              // 检查新添加的固定定位元素
              if (window.getComputedStyle(node).position === 'fixed' ||
                  window.getComputedStyle(node).position === 'absolute') {
                const right = window.getComputedStyle(node).right;
                if (right !== 'auto' && right !== 'initial' && right !== 'inherit') {
                  node.style.right = `calc(${right} + ${width})`;
                }
              }
            }
          });
        }
      });
    });

    // 开始观察
    window.__sidebar_observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

function removeSidebarStyle() {
  const styleElement = document.getElementById('my-extension-sidebar-styles');
  if (styleElement) {
    styleElement.remove();
  }
  // 停止观察DOM变化
  if (window.__sidebar_observer) {
    window.__sidebar_observer.disconnect();
    window.__sidebar_observer = null;
  }
}

let sidebarState = 'normal'; // normal or minimized
let sidebarPos = { top: 100, left: null, right: 0 };

// --- 持久化sidebarPos ---
function saveSidebarPos() {
  chrome.storage.local.set({ __chrome_plugin_sidebar_pos: sidebarPos });
}
function loadSidebarPos(callback) {
  chrome.storage.local.get(['__chrome_plugin_sidebar_pos'], (result) => {
    if (result.__chrome_plugin_sidebar_pos) {
      const pos = result.__chrome_plugin_sidebar_pos;
      if (typeof pos.top === 'number' && (typeof pos.right === 'number' || pos.right === null)) {
        sidebarPos = pos;
      }
    }
    if (callback) callback();
  });
}

// 拖动相关全局变量
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let currentDragBar = null;
let currentIframe = null;

// 只绑定一次全局事件
if (!window.__sidebar_drag_events_bound) {
  window.__sidebar_drag_events_bound = true;
  document.addEventListener('mousemove', (e) => {
    if (!isDragging || !currentDragBar || !currentIframe) return;
    const dx = e.clientX - dragOffsetX;
    const dy = e.clientY - dragOffsetY;
    const curTop = parseInt(currentIframe.style.top) || 0;
    const curRight = parseInt(currentIframe.style.right) || 0;
    let newTop = curTop + dy;
    let newRight = curRight - dx;
    newTop = Math.max(0, Math.min(window.innerHeight - 64, newTop));
    newRight = Math.max(0, Math.min(window.innerWidth - 100, newRight));
    currentIframe.style.top = newTop + 'px';
    currentIframe.style.right = newRight + 'px';
    currentDragBar.style.top = newTop + 'px';
    currentDragBar.style.right = newRight + 'px';
    sidebarPos.top = newTop;
    sidebarPos.right = newRight;
    saveSidebarPos();
    dragOffsetX = e.clientX;
    dragOffsetY = e.clientY;
  });
  document.addEventListener('mouseup', () => {
    isDragging = false;
    document.body.style.userSelect = '';
    currentDragBar = null;
    currentIframe = null;
  });
}

function injectSidebar() {
  // 先移除miniIcon，避免重复
  const miniIcon = document.getElementById('__chrome_plugin_sidebar_miniicon');
  if (miniIcon) miniIcon.remove();
  if (document.getElementById('__chrome_plugin_sidebar')) return;
  // --- 加载持久化位置 ---
  loadSidebarPos(() => {
    // 主悬浮窗
    const iframe = document.createElement('iframe');
    iframe.src = chrome.runtime.getURL('sidebar.html');
    iframe.id = '__chrome_plugin_sidebar';
    iframe.style.position = 'fixed';
    iframe.style.top = sidebarPos.top + 'px';
    iframe.style.right = sidebarPos.right !== null ? sidebarPos.right + 'px' : '';
    iframe.style.left = sidebarPos.left !== null ? sidebarPos.left + 'px' : '';
    iframe.style.width = '300px';
    iframe.style.height = '500px';
    iframe.style.zIndex = '999999';
    iframe.style.border = 'none';
    iframe.style.background = 'transparent';
    iframe.style.transition = 'width 0.2s, top 0.2s, left 0.2s, right 0.2s, height 0.2s, opacity 0.2s';
    iframe.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
    document.body.appendChild(iframe);

    // 拖动条
    const dragBar = document.createElement('div');
    dragBar.id = '__chrome_plugin_sidebar_dragbar';
    dragBar.style.position = 'fixed';
    dragBar.style.top = sidebarPos.top + 'px';
    dragBar.style.right = sidebarPos.right !== null ? sidebarPos.right + 'px' : '';
    dragBar.style.left = sidebarPos.left !== null ? sidebarPos.left + 'px' : '';
    dragBar.style.width = '300px';
    dragBar.style.height = '32px';
    dragBar.style.zIndex = '1000001';
    dragBar.style.cursor = 'move';
    dragBar.style.background = 'rgba(0,0,0,0.05)';
    dragBar.style.borderTopLeftRadius = '8px';
    dragBar.style.borderTopRightRadius = '8px';
    dragBar.style.userSelect = 'none';
    dragBar.style.display = 'flex';
    dragBar.style.alignItems = 'center';
    dragBar.style.justifyContent = 'flex-end';
    document.body.appendChild(dragBar);

    // 只绑定一次 mousedown，拖动时记录当前 dragBar 和 iframe
    dragBar.addEventListener('mousedown', (e) => {
      isDragging = true;
      dragOffsetX = e.clientX;
      dragOffsetY = e.clientY;
      document.body.style.userSelect = 'none';
      currentDragBar = dragBar;
      currentIframe = iframe;
    });
  });
}

function showMiniIcon() {
  if (document.getElementById('__chrome_plugin_sidebar_miniicon')) return;
  const miniIcon = document.createElement('div');
  miniIcon.id = '__chrome_plugin_sidebar_miniicon';
  miniIcon.style.position = 'fixed';
  miniIcon.style.width = '40px';
  miniIcon.style.height = '40px';
  miniIcon.style.borderRadius = '50%';
  miniIcon.style.background = '#1976d2';
  miniIcon.style.color = '#fff';
  miniIcon.style.display = 'flex';
  miniIcon.style.alignItems = 'center';
  miniIcon.style.justifyContent = 'center';
  miniIcon.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
  miniIcon.style.zIndex = '1000002';
  miniIcon.style.top = (sidebarPos.top + 20) + 'px';
  miniIcon.style.right = (sidebarPos.right + 10) + 'px';
  miniIcon.style.cursor = 'pointer';
  miniIcon.innerText = '→';
  document.body.appendChild(miniIcon);

  // 拖动小图标
  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  miniIcon.addEventListener('mousedown', (e) => {
    isDragging = true;
    dragOffsetX = e.clientX;
    dragOffsetY = e.clientY;
    document.body.style.userSelect = 'none';
  });
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragOffsetX;
    const dy = e.clientY - dragOffsetY;
    const curTop = parseInt(miniIcon.style.top) || 0;
    const curRight = parseInt(miniIcon.style.right) || 0;
    let newTop = curTop + dy;
    let newRight = curRight - dx;
    newTop = Math.max(0, Math.min(window.innerHeight - 40, newTop));
    newRight = Math.max(0, Math.min(window.innerWidth - 40, newRight));
    miniIcon.style.top = newTop + 'px';
    miniIcon.style.right = newRight + 'px';
    sidebarPos.top = newTop - 20;
    sidebarPos.right = newRight - 10;
    dragOffsetX = e.clientX;
    dragOffsetY = e.clientY;
  });
  document.addEventListener('mouseup', () => {
    isDragging = false;
    document.body.style.userSelect = '';
  });

  // 还原逻辑
  miniIcon.addEventListener('click', () => {
    const iframe = document.getElementById('__chrome_plugin_sidebar');
    if (iframe) {
      iframe.style.display = '';
      iframe.style.top = sidebarPos.top + 'px';
      iframe.style.right = sidebarPos.right + 'px';
      sidebarState = 'normal';
    }
    miniIcon.remove();
  });
}

function removeSidebar() {
  const iframe = document.getElementById('__chrome_plugin_sidebar');
  if (iframe) iframe.remove();
  const dragBar = document.getElementById('__chrome_plugin_sidebar_dragbar');
  if (dragBar) dragBar.remove();
  const miniIcon = document.getElementById('__chrome_plugin_sidebar_miniicon');
  if (miniIcon) miniIcon.remove();
  removeSidebarStyle();
  resetSidebarMargin();
}

// 监听选中事件，将内容发送到iframe
function getSelectionInfo() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) return null;
  const keyword = selection.toString();
  let context = '';
  if (selection.anchorNode) {
    let node = selection.anchorNode;
    // 找到包含该节点的段落
    while (node && node.nodeType !== 1) {
      node = node.parentNode;
    }
    if (node) {
      // 尝试获取段落文本
      context = node.innerText || node.textContent || '';
    }
  }
  return { keyword, context };
}
document.addEventListener('mouseup', () => {
  const info = getSelectionInfo();
  if (info && info.keyword) {
    const iframe = document.getElementById('__chrome_plugin_sidebar');
    if (iframe) {
      iframe.contentWindow.postMessage({
        type: 'FILL_INPUTS',
        keyword: info.keyword,
        context: info.context
      }, '*');
    }
  }
});

// 根据开关状态注入或移除侧边栏
function updateSidebarByStatus(enabled) {
  if (enabled) {
    injectSidebar();
  } else {
    removeSidebar();
  }
}

// 初始化，根据存储状态决定是否显示侧边栏
chrome.storage.local.get(['sidebarEnabled'], (result) => {
  updateSidebarByStatus(!!result.sidebarEnabled);
});

// 监听开关变化
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.sidebarEnabled) {
    updateSidebarByStatus(changes.sidebarEnabled.newValue);
  }
});

window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'MINIMIZE_SIDEBAR') {
    const iframe = document.getElementById('__chrome_plugin_sidebar');
    if (iframe) {
      iframe.style.display = 'none';
      showMiniIcon();
      sidebarState = 'minimized';
    }
  }
}); 