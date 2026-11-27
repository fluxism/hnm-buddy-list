(async function () {
  'use strict';

  const statusBox = document.getElementById('status-box');
  const onlineSection = document.getElementById('online-section');
  const onlineList = document.getElementById('online-list');
  const addInput = document.getElementById('quick-add-input');
  const addBtn = document.getElementById('quick-add-btn');
  const addFeedback = document.getElementById('add-feedback');
  const toggleBtn = document.getElementById('toggle-win-btn');
  const resetBtn = document.getElementById('reset-pos-btn');
  const openHnWrap = document.getElementById('open-hn-wrap');
  const openHnBtn = document.getElementById('open-hn-btn');
  const footerCount = document.getElementById('footer-count');

  let activeTabId = null;
  let onHN = false;

  let data = await HNAIM.Storage.loadData();
  footerCount.textContent = `${data.buddies.length} followed budd${data.buddies.length === 1 ? 'y' : 'ies'}`;

  async function sendToTab(payload) {
    if (activeTabId === null) return null;
    try {
      return await chrome.tabs.sendMessage(activeTabId, payload);
    } catch (_e) {
      return null;
    }
  }

  async function refreshTabStatus() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.url || !tab.url.startsWith('https://news.ycombinator.com')) {
      onHN = false;
      statusBox.textContent = 'Navigate to news.ycombinator.com to use the HNM Buddy List overlay.';
      toggleBtn.disabled = true;
      resetBtn.disabled = true;
      openHnWrap.style.display = 'block';
      onlineSection.style.display = 'none';
      return;
    }

    activeTabId = tab.id;
    onHN = true;
    openHnWrap.style.display = 'none';

    const res = await sendToTab({ type: 'HNAIM_GET_STATUS' });
    if (!res || !res.ok) {
      statusBox.textContent = 'Reload the Hacker News tab to activate HNM Buddy List.';
      toggleBtn.disabled = true;
      resetBtn.disabled = true;
      return;
    }

    toggleBtn.disabled = false;
    resetBtn.disabled = false;
    toggleBtn.textContent = res.visible ? 'Hide Buddy List' : 'Show Buddy List';

    if (res.isThread) {
      statusBox.textContent = `${res.online.length} of ${res.totalBuddies} buddies online in this thread.`;
      if (res.online.length > 0) {
        onlineSection.style.display = 'block';
        onlineList.innerHTML = '';
        for (const b of res.online) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'buddy-item';
          btn.innerHTML = '';
          const nameSpan = document.createElement('span');
          nameSpan.textContent = b.username;
          const cntSpan = document.createElement('span');
          cntSpan.textContent = `(${b.count})`;
          btn.appendChild(nameSpan);
          btn.appendChild(cntSpan);
          btn.addEventListener('click', async () => {
            await sendToTab({ type: 'HNAIM_JUMP_BUDDY', username: b.username });
            window.close();
          });
          onlineList.appendChild(btn);
        }
      } else {
        onlineSection.style.display = 'none';
      }
    } else {
      statusBox.textContent = 'On Hacker News front/list page. Open any thread to see online buddies.';
      onlineSection.style.display = 'none';
    }
  }

  async function doQuickAdd() {
    const raw = addInput.value.trim();
    if (!raw) return;
    data = await HNAIM.Storage.loadData();
    const res = HNAIM.Storage.addBuddy(data, raw, data.groups[0].id, '');
    if (!res.added) {
      addFeedback.textContent = res.error || 'Could not add buddy.';
      return;
    }
    data = res.data;
    await HNAIM.Storage.saveData(data);
    addInput.value = '';
    addFeedback.textContent = `Added ${res.buddy.username} to Buddy List!`;
    footerCount.textContent = `${data.buddies.length} followed budd${data.buddies.length === 1 ? 'y' : 'ies'}`;
    if (onHN) {
      setTimeout(refreshTabStatus, 120);
    }
  }

  addBtn.addEventListener('click', doQuickAdd);
  addInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doQuickAdd();
  });

  toggleBtn.addEventListener('click', async () => {
    const res = await sendToTab({ type: 'HNAIM_TOGGLE_WINDOW' });
    if (res && res.ok) {
      toggleBtn.textContent = res.visible ? 'Hide Buddy List' : 'Show Buddy List';
    }
  });

  resetBtn.addEventListener('click', async () => {
    await sendToTab({ type: 'HNAIM_RESET_WINDOW' });
    toggleBtn.textContent = 'Hide Buddy List';
  });

  openHnBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://news.ycombinator.com/' });
    window.close();
  });

  refreshTabStatus();
})();
