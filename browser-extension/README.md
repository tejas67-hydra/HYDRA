# HYDRA Browser Helper

This Chrome/Edge extension lets HYDRA prepare text in a website tab you choose. It lists already-open HTTP/HTTPS tabs, requests permission only for the selected site's origin, then lets you choose a visible text field. It fills an empty field only, never replaces existing text, and never submits a form. Tab titles and URLs remain in the extension and are not sent to a server.

## Install in Chrome or Edge

1. Download and extract the HYDRA repository ZIP from GitHub.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the `browser-extension` folder.
5. Reload the HYDRA Classic page.

## Use

Ask HYDRA in the form `say ChatGPT to shut up` or `type hello into the open tab`. HYDRA shows the exact draft and a review button. The extension opens a separate page where you choose an already-open website, approve that site's permission, and select a text field. Only then will it fill the empty field. Review and submit it yourself on that website if you choose.

If the selected field already contains text, the extension leaves it untouched. Tab titles and URLs are used only to populate the local chooser and are not sent to HYDRA or a server.
