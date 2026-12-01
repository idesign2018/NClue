// background.js — 记录活跃元素并填充密码
// 因为 popup 打开时 activeElement 会切换到 popup，
// 所以需要在 content script 记录最后聚焦的输入框，然后由这里转发填充指令。

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'FILL_PASSWORD') {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (!tabs || !tabs[0]) {
                sendResponse({ success: false });
                return;
            }
            chrome.scripting.executeScript({
                target: { tabId: tabs[0].id },
                func: (password) => {
                    // 尝试 content script 记录的最后聚焦元素
                    const el = window.__lastFocusedInput;
                    if (el && el.isConnected) {
                        try {
                            el.focus();
                            const setter = Object.getOwnPropertyDescriptor(
                                el.tagName === 'TEXTAREA'
                                    ? window.HTMLTextAreaElement.prototype
                                    : window.HTMLInputElement.prototype,
                                'value'
                            );
                            if (setter && setter.set) {
                                setter.set.call(el, password);
                            } else {
                                el.value = password;
                            }
                            el.dispatchEvent(new Event('input',  { bubbles: true }));
                            el.dispatchEvent(new Event('change', { bubbles: true }));
                            return true;
                        } catch (e) {
                            return false;
                        }
                    }
                    return false;
                },
                args: [message.password]
            }, (results) => {
                const success = results && results[0] && results[0].result === true;
                sendResponse({ success });
            });
        });
        return true; // 保持异步通道
    }
});
