# Copilot efficiency

- Optimize for low token usage: inspect only files and symbols relevant to the task, batch independent reads, and avoid broad scans or repeated searches.
- Prefer the smallest validation command or test that covers the change; do not run full suites when a targeted check is sufficient.
- Keep explanations, diffs, and status updates concise; include only information needed to verify or continue the work.

# Configuration tab behavior

Preserve the Configuration tab's app-and-branch based GitHub workflow:

- Load available applications and GitHub branches, defaulting to the repository's default branch.
- When the selected application or branch changes, list files with `getConfigFiles(appId, branch)` and read the chosen file with `getConfigFile(appId, filename, branch)`.
- Save the selected file with `saveConfigFile(appId, filename, { branch, content, message })`.
- Keep the selected branch and file consistent across list, read, and save operations. Do not replace this editor workflow with `/applications/{app_id}/config`; that endpoint is for runtime application configuration.
- Keep regression coverage for selecting an app/branch and for saving the selected file to that same branch.
- Per-user default applications are managed from the Users tab and must be selected from that user's assignments; the platform-wide default remains the fallback.
- Creating an application also initializes its config-repository folder with `config.json` through the API.
