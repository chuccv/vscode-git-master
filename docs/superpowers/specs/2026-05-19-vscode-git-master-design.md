# vscode-git-master — Design Spec (MVP)

**Status:** Draft
**Date:** 2026-05-19
**Author:** chuccv (with Claude)
**Target:** VS Code extension for Git management with PhpStorm-like UX

---

## 1. Goal & Non-Goals

### Goal
Build a VS Code extension that replaces GitLens with a UX inspired by PhpStorm/JetBrains Git tooling. MVP focuses on the two features used most often during day-to-day Magento development:

1. **Annotate (inline Blame)** — gutter-prefix annotation showing `dd/MM/yy <author>` per line, click → commit detail popup.
2. **File / Line History** — bottom panel with commit list + side-by-side diff, exactly like PhpStorm's "Show History" tool window.

### Non-Goals (MVP)
- Commit Graph view (planned Phase 2)
- Stash Manager UI (planned Phase 2)
- Branch / rebase / cherry-pick UI (planned Phase 2)
- Interactive rebase editor
- Settings UI panel (settings only via `settings.json`)
- Unit / integration tests (manual test checklist only — consistent with sibling project `magento-helper`)

---

## 2. Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Language | TypeScript, target ES2020 | VS Code standard |
| Extension API | `^1.75.0` | Match `magento-helper` |
| Git access | `simple-git` (^3.x) + VS Code `vscode.git` extension API (hybrid) | `simple-git` for blame/log/show (full API); built-in API for repo detection + branch change events |
| Webview UI | Plain HTML / CSS / JS — no React/Vue | Keep bundle small (<2MB target) |
| Diff rendering | `diff2html` (^3.x) | Proven, ~50KB, side-by-side mode |
| Build | `tsc` → `out/` | Same as `magento-helper` |
| Package | `vsce package` | Standard |

**No** runtime dependencies beyond `simple-git` and `diff2html`.

---

## 3. Architecture

### 3.1 Folder Structure

```
vscode-git-master/
├── package.json
├── tsconfig.json
├── .vscodeignore
├── README.md
├── src/
│   ├── extension.ts                ; activate() — wire everything
│   │
│   ├── git/                        ; Git access layer
│   │   ├── gitService.ts           ; facade: repo detect, branch, exec wrapper
│   │   ├── blame.ts                ; parse `git blame --porcelain --follow`
│   │   ├── log.ts                  ; parse `git log` (file + line range)
│   │   └── diff.ts                 ; parse `git show <hash> -- <file>`
│   │
│   ├── annotate/                   ; Blame feature
│   │   ├── annotateController.ts   ; per-editor on/off state
│   │   ├── annotateDecoration.ts   ; TextEditorDecorationType renderer
│   │   └── annotateHover.ts        ; click → commit detail popup
│   │
│   ├── history/                    ; File/Line history panel
│   │   ├── historyViewProvider.ts  ; WebviewViewProvider (panel area)
│   │   ├── historyController.ts    ; orchestrate commits + diff loads
│   │   └── webview/
│   │       ├── index.html
│   │       ├── main.js             ; render commit table + diff
│   │       └── style.css
│   │
│   ├── commands/                   ; Command implementations
│   │   ├── toggleAnnotate.ts
│   │   ├── showFileHistory.ts
│   │   ├── showLineHistory.ts
│   │   └── openCommitDetail.ts
│   │
│   └── utils/
│       ├── format.ts               ; date `dd/MM/yy`, short hash, author short
│       └── color.ts                ; hash → HSL color band
│
├── docs/superpowers/specs/         ; design docs
└── out/                            ; compiled output (gitignored)
```

### 3.2 Contribution Points (`package.json`)

```jsonc
{
  "contributes": {
    "commands": [
      { "command": "gitMaster.toggleAnnotate",    "title": "Git Master: Toggle Annotate (Blame)" },
      { "command": "gitMaster.showFileHistory",   "title": "Git Master: Show File History" },
      { "command": "gitMaster.showLineHistory",   "title": "Git Master: Show History for Selection" },
      { "command": "gitMaster.openCommitDetail",  "title": "Git Master: Open Commit Detail" }
    ],
    "keybindings": [
      { "command": "gitMaster.toggleAnnotate",  "key": "ctrl+alt+a",       "when": "editorTextFocus" },
      { "command": "gitMaster.showFileHistory", "key": "ctrl+alt+h",       "when": "editorTextFocus" },
      { "command": "gitMaster.showLineHistory", "key": "ctrl+alt+shift+h", "when": "editorTextFocus && editorHasSelection" }
    ],
    "menus": {
      "editor/context": [
        { "command": "gitMaster.showLineHistory", "when": "editorHasSelection", "group": "gitMaster@1" }
      ],
      "editor/lineNumber/context": [
        { "command": "gitMaster.toggleAnnotate", "group": "gitMaster@1" }
      ],
      "explorer/context": [
        { "command": "gitMaster.showFileHistory", "when": "resourceScheme == file", "group": "gitMaster@1" }
      ]
    },
    "views": {
      "panel": [
        { "id": "gitMasterHistory", "name": "Git History", "type": "webview" }
      ]
    },
    "configuration": {
      "title": "Git Master",
      "properties": {
        "gitMaster.annotate.followRenames": { "type": "boolean", "default": true, "description": "Use --follow when blaming renamed files" },
        "gitMaster.annotate.dateFormat":    { "type": "string", "default": "dd/MM/yy", "description": "Date format in annotation column" },
        "gitMaster.history.pageSize":       { "type": "number", "default": 100, "description": "Number of commits per page" }
      }
    }
  },
  "activationEvents": [
    "onStartupFinished"
  ]
}
```

---

## 4. Feature Detail — Annotate (Blame)

### 4.1 Behavior

- **Toggle:** command `gitMaster.toggleAnnotate` (keybind `Ctrl+Alt+A`) or right-click on line number gutter → "Annotate".
- **State per editor:** each `TextEditor` keeps own on/off state; switching tabs preserves state.
- **Auto refresh:**
  - On `workspace.onDidSaveTextDocument` of annotated file → re-blame.
  - On `.git/HEAD` or `.git/refs/heads/*` change → invalidate cache + re-blame all annotated editors.

### 4.2 Render — `before` decoration

Format per line:
```
dd/MM/yy <author-short>   │  <code line>
```

- Width: fixed ~20 characters, monospace, padded.
- **Same-commit grouping:** within a contiguous block of lines sharing the same commit hash, only the **first line** shows text; subsequent lines render an empty `before` of equal width with the same color band.
- **Color band:** `hsl(hash % 360, 30%, 92%)` for light theme, `hsl(hash % 360, 20%, 18%)` for dark theme. Stored as background color on the decoration.
- **Uncommitted (local change):** text `* Uncommitted *`, gray color.
- **Not yet committed (staged):** hash `0000000`, same gray styling.

### 4.3 Hover → Commit Detail Popup

VS Code does not expose click events on decorations, so commit detail is shown via `HoverProvider` registered on the annotated line range. Hovering an annotation shows a `MarkdownString` tooltip with embedded command links (`command:gitMaster.openCommitDetail?args`):

```
a3f8c21 · chuccv
2026-05-19 14:32:10 +0700

fix: refund logic for partial items

Files changed: 3
[Show in History]  [Copy Hash]  [Open Diff]
```

- **Show in History** → opens history panel + scrolls to commit.
- **Open Diff** → opens VS Code native diff editor for `git show <hash>`.
- **Copy Hash** → copies full hash to clipboard.

Markdown action links require `isTrusted: true` on the `MarkdownString`.

### 4.4 Edge Cases

| Case | Behavior |
|---|---|
| File not tracked by git | Notification: "File not tracked by git" |
| Not a git repo | Command no-op, status bar: "Not a git repo" |
| `git blame` fails | Log to output channel, render no annotation |
| File > 5000 lines | Debounce render 300ms |
| File renamed (history) | Use `--follow` (default ON via setting) |
| Detached HEAD | Still works, uses current HEAD |

---

## 5. Feature Detail — History Panel

### 5.1 Position

Registered as Webview View at `contributes.views.panel.gitMasterHistory` → docked in the panel area (same row as Terminal / Problems / Output). Matches PhpStorm's bottom tool window pattern.

### 5.2 Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [File: OrderService.php]  [Branch: staging ▾]  [×] [↻]       │ ← toolbar
├──────────────────────────────────────────────────────────────┤
│ Hash    │ Author  │ Date           │ Subject                  │
│ a3f8c21 │ chuccv  │ 19/05/26 14:32 │ fix: refund logic        │ ← selected
│ b9deae5 │ chuccv  │ 15/05/26 13:19 │ chore: release v1.0.1    │
│ 731fffa │ onesh   │ 14/05/26 09:00 │ feat: detect modules     │
│ ...                                                           │
├──────────────────────────────────────────────────────────────┤
│ Diff (side-by-side, rendered by diff2html)                    │
│  before              │  after                                 │
│  function refund(){  │  function refund($id){                 │
│      return false;   │      $this->validate($id);             │
│  }                   │      return true;                      │
│                      │  }                                     │
└──────────────────────────────────────────────────────────────┘
```

### 5.3 Interactions

| Action | Result |
|---|---|
| Single click commit row | Load diff into bottom pane |
| Double click commit row | Open full diff in editor area (VS Code native) |
| Right click commit row | Context menu (MVP: Copy Hash only; Phase 2: Checkout / Revert / Cherry-pick) |
| Click file name in toolbar | Open file in editor |
| Click `×` | Hide panel |
| Click `↻` | Refetch log + invalidate cache |
| Branch selector | Filter commits by branch (`--branches=<name>`) |
| Scroll to bottom of list | Load next page |

### 5.4 Show Line History

Triggered by selection + `Ctrl+Alt+Shift+H`. Same panel opens but:
- Title bar: `OrderService.php:42-58`
- Git command: `git log -L 42,58:OrderService.php`
- Diff pane shows only the line-range hunks

---

## 6. Data Flow & Caching

```
User action → Command → Controller → GitService → exec git → parse → cache → render
                                          ↓
                                    simple-git
```

### 6.1 Cache (in-memory, per workspace, no disk)

| Key | TTL | Invalidate on |
|---|---|---|
| `blame:<file>:<head-sha>` | session | file save, HEAD change |
| `log:<file>` | 5 min | new commit detected |
| `log:<file>:L<start>-<end>` | 5 min | new commit detected |
| `commit:<hash>` | session | never (immutable) |
| `diff:<hash>:<file>` | session | never (immutable) |

### 6.2 Git Change Detection

- `FileSystemWatcher` on `.git/HEAD` and `.git/refs/heads/*` → fire `onGitRefChanged` event.
- `workspace.onDidSaveTextDocument` → invalidate `blame:<file>:*`.
- Listeners in `annotateController` + `historyController` react.

### 6.3 Performance

- Blame render: `requestIdleCallback`-style batching via `setImmediate` to avoid blocking UI thread.
- Log load: paginate (default 100/page, configurable).
- Webview ↔ extension messaging via `postMessage` JSON — no synchronous bridges.

---

## 7. Error Handling

| Situation | Response |
|---|---|
| Not a git repo | Status bar item: "Not a git repo"; commands no-op silently |
| `git` binary missing | One-time notification on first command: "git not found in PATH" |
| File not tracked | Inline notification: "File not tracked by git" |
| `git blame` failure | Log to `Git Master` output channel, render empty annotation |
| Webview load failure | Show fallback message in panel: "Failed to load history. [Retry]" |
| `simple-git` exception | Catch, log to output channel, surface short error toast |

**Output Channel:** `Git Master` — logs every git command executed + stderr for debugging.

---

## 8. Testing Strategy

**No automated tests in MVP.** Rationale: consistent with sibling project `magento-helper` (no test suite), and the cost of building a test harness for git operations outweighs MVP value.

**Manual test checklist** (to be added to README):

- [ ] Open .php file in a git-tracked repo → run `Toggle Annotate` → annotations render with correct date + author
- [ ] Click annotation → popup shows commit hash, author, date, subject
- [ ] Run `Show File History` → panel opens at bottom, lists commits
- [ ] Click a commit → diff renders below
- [ ] Double click commit → VS Code diff editor opens
- [ ] Select 3+ lines → `Show History for Selection` → list filtered to commits touching range
- [ ] Save file → annotation refreshes
- [ ] Switch branch externally → annotation refreshes
- [ ] Open non-git folder → commands no-op, status bar shows "Not a git repo"
- [ ] Test inside a Magento 2 project (paths under `app/code`, `vendor/magento`)

---

## 9. Out of Scope (Phase 2+)

- Commit Graph (webview + SVG/canvas branch graph)
- Stash Manager (TreeView + apply/pop/drop/diff)
- Branch operations UI (rebase / cherry-pick / merge)
- Interactive Rebase editor
- Conflict resolution UI (VS Code built-in 3-way merge editor is good enough)
- Local History (VS Code Timeline view covers this)
- Multi-repo workspace (MVP: single primary repo)
- Submodules

---

## 10. Repository

- Local path: `/home/neil/Documents/projects/vscode-git-master`
- Remote: `git@github.com:chuccv/vscode-git-master.git`
- Branch: `main`
- Release: TBD — initial commit after MVP code passes manual checklist
