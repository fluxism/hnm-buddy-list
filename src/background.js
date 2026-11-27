'use strict';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'HNAIM_BADGE_UPDATE' && sender && sender.tab && sender.tab.id !== undefined) {
    const tabId = sender.tab.id;
    const count = Number(msg.onlineCount) || 0;
    const text = count > 0 ? String(count > 99 ? '99+' : count) : '';
    chrome.action.setBadgeText({ tabId, text }).catch(() => {});
    if (count > 0) {
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#0a246a' }).catch(() => {});
      if (chrome.action.setBadgeTextColor) {
        chrome.action.setBadgeTextColor({ tabId, color: '#ffd800' }).catch(() => {});
      }
    }
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
