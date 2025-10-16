# Git Checkout Link

Open a repo and checkout a branch via `vscode://` links.

## Usage

- Example (macOS/Linux):
  `vscode://yourPublisher.git-checkout-link/checkout?repo=/Users/me/src/app&ref=feature%2Ffoo`

- Example (Windows; note the path must be URL-encoded):
  `vscode://yourPublisher.git-checkout-link/checkout?repo=C%3A%5Cdev%5Capp&ref=feature%2Ffoo`

- You can also pass a file/remote URI via `repoUri`:
  `vscode://yourPublisher.git-checkout-link/checkout?repoUri=file:///C:/dev/app&ref=feature%2Ffoo`

- Optional query params:
  - `newWindow=1` opens in a new window

Settings:

- Confirm before checkout (default on)
- Optional `pull --ff-only` and `submodule update` post-steps

Remote note:

- For `vscode-remote://` URIs, the extension opens the remote folder. Then
  run the command "Git Checkout Link: Checkout in Current Workspace" in that
  window to perform the checkout on the remote host.
