# HYDRA Browser Helper

This Chrome/Edge extension lets HYDRA prepare a ChatGPT draft after two explicit confirmations. It only supports ChatGPT, fills an empty composer, never replaces an existing draft, and never presses Send.

## Install in Chrome or Edge

1. Download and extract the HYDRA repository ZIP from GitHub.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the `browser-extension` folder.
5. Reload the HYDRA Classic page.

## Use

Ask HYDRA in the form `say ChatGPT to shut up`. HYDRA shows the exact draft and a **Review & Prepare Draft** button. After you click it, the extension opens a separate review tab. Only after you confirm there will it focus an existing ChatGPT tab (or open ChatGPT), and fill the text into an empty message box. Review and send it yourself in ChatGPT if you want to.

If the ChatGPT composer already contains text, the extension leaves it untouched and reports that it did not change the tab.
