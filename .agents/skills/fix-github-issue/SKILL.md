---
name: fix-github-issue
description: Resolves a specific LineUp GitHub issue when the user provides an issue number, URL, or description. Reproduces bugs locally and verifies the result against the acceptance criteria.
---

# Fix a LineUp GitHub issue

## Read the issue and create its branch

- Record the start time when you begin investigating the issue so you can report elapsed time in the pull request.
- Read the issue and relevant comments through the GitHub integration or with `gh issue view NUMBER --comments`. Use the Git remote to resolve a bare issue number. If GitHub access is unavailable, work from the supplied issue details and identify any gaps that affect the outcome.
- Record the expected behavior, actual behavior, and acceptance criteria. For a feature request, check the existing workflow and identify how to verify the requested behavior.
- Run `git status --short` before switching branches. Start every new issue on a fresh issue-specific branch from `main`, such as `issue/123-short-description`. Fetch `origin/main` when available and use it as the base. If the fetch fails, use the latest locally available `main` ref and report which one you used. Reserve existing issue branches for continuing the same issue.
- If the checkout has uncommitted changes, create the new branch in a separate worktree so those changes stay in place. Record the branch name and starting commit before reproducing the issue.

## Reproduce and fix the issue locally

- Reproduce the bug before editing the code. Follow the workflow in the issue and record the inputs, user role, test data, and settings that affect the result. Capture what happened using the failed assertion, HTTP response, or visible UI state.
- For manual reproduction, follow the local setup in [README.md](../../../README.md). Use a local SQLite test database with test data. Follow the example in [api.test.ts](../../../apps/api/src/api.test.ts) for API integration tests with a temporary SQLite file and `app.inject()`.
- For UI changes, capture a **Before** screenshot of the affected screen or interaction on the starting commit. Use test data and record the viewport size and steps so you can reproduce the view.
- Add or extend a focused regression test when the bug can be captured reliably. Run it before the fix and confirm that it fails for the reported reason. For UI behavior best verified manually, record the steps and what appeared on screen. If reproduction remains blocked, state the specific reason and use the best available local check.
- Fix the cause in the affected workspace. When changing a shared schema or interface, check the affected API and web callers.
- Add short English code comments where they help explain the cause, a workaround, an edge case, or a regression test setup that takes context to understand. Use comments to capture the reasoning behind the code.

## Verify the fix

- Repeat the same test or manual steps after the fix under comparable conditions. Check related cases when the fix changes shared behavior.
- For UI changes, capture an **After** screenshot using the same workflow, viewport, and test data so reviewers can compare the result directly.
- Run focused Vitest tests with `npm run test --workspace=@teamplaner/api -- src/api.test.ts`, substituting the relevant workspace and test path. For code changes, consult the checks in [ci.yml](../../../.github/workflows/ci.yml). CI uses Node.js 22 and runs `npm install`, `npm run db:generate --workspace=@teamplaner/api`, `npm run build`, `npm run lint`, and `npm run test` in that order. The build generates `packages/shared/dist`, which the API and web workspaces import.
- When the user requests issue comments, write concise English updates at meaningful milestones such as reproduction, the fix, and verification.

## Open a pull request against main

- Once the fix is complete and verified, review the diff against `main`, commit the issue changes, and push the issue branch. Open a pull request with `main` as the base and the issue branch as the head. For example, use `gh pr create --base main --head BRANCH --title TITLE --body-file FILE`. If an open pull request already uses those branches, use that pull request.
- Write the title and description in English. Link the issue, summarize the cause and fix, and include the **Before** and **After** observations, the verification commands and results, and any checks that remain open.
- Include these fields in the pull request description.
  - **Elapsed time** — Wall-clock time from the start of the investigation until the pull request is ready to open. Label the duration as approximate if the start time was reconstructed.
  - **Token usage** — The measured token count for the issue, if the runtime exposes it. Include input and output counts when available and label partial counts with what they cover. Use `Unavailable` if no issue-specific count is available.
  - **Confidence and human review** — Rate confidence as high, medium, or low. Explain it using the reproduction, test results, and remaining gaps. State whether you recommend focused human review before merge and which behavior or risk the reviewer should check.
- For UI changes, embed both screenshots in the pull request description under adjacent **Before** and **After** labels. Use GitHub attachments or image URLs accessible to pull request reviewers, and check that both images render. Report the specific blocker if either screenshot cannot be captured or embedded.
- Include the pull request URL, branch name, and starting commit in the handoff. If creating the pull request is blocked, report the specific blocker and the branch's current state.
