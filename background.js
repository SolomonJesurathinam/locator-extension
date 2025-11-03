chrome.action.onClicked.addListener(async(tab) => {
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: [
      "utils.js",
      "locatorBuilder.js",
      "overlay.js",
      "ui.js",
      "locator.js",
      "NameGenerator.js",
      'xpath/start.js',
      'xpath/helpers1.js',
      'xpath/helpers2.js',
      'xpath/dom.js',
      'xpath/ancestor.js',
      'xpath/main.js',
      // 'xpath/end.js'
      'SmartXpathBuilder.js'
    ]
  });
  
  // try {
  //   const files = [
  //     'xpath/start.js',
  //     'xpath/helpers1.js',
  //     'xpath/helpers2.js',
  //     'xpath/dom.js',
  //     'xpath/ancestor.js',
  //     'xpath/main.js',
  //     'xpath/end.js'
  //   ];

  //   // ✅ await works here because the listener callback is async
  //   const texts = await Promise.all(
  //     files.map(f => fetch(chrome.runtime.getURL(f)).then(r => r.text()))
  //   );

  //   const combined = texts.join('\n\n');

  //   // Run inside the tab (content world) so DOM APIs are available
  //   await chrome.scripting.executeScript({
  //     target: { tabId: tab.id },
  //     func: (code) => {
  //       const blob = new Blob([code], { type: 'text/javascript' });
  //       const url = URL.createObjectURL(blob);
  //       const a = document.createElement('a');
  //       a.href = url;
  //       a.download = 'SmartXpathBuilderNew.js';
  //       a.click();
  //       URL.revokeObjectURL(url);
  //       console.log('✅ SmartXpathBuilderNew.js downloaded.');
  //     },
  //     args: [combined]
  //   });
  // } catch (err) {
  //   console.error('❌ Bundling failed:', err);
  // }

});
