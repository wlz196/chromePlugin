const toggle = document.getElementById('toggle-sidebar');
const label = document.getElementById('status-label');

// 初始化读取状态
chrome.storage.local.get(['sidebarEnabled'], (result) => {
  toggle.checked = !!result.sidebarEnabled;
  label.textContent = toggle.checked ? '侧边栏已开启' : '侧边栏已关闭';
});

toggle.addEventListener('change', () => {
  const enabled = toggle.checked;
  chrome.storage.local.set({ sidebarEnabled: enabled });
  label.textContent = enabled ? '侧边栏已开启' : '侧边栏已关闭';
}); 