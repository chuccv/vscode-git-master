# vscode-git-master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a VS Code extension replicating PhpStorm's Git UX — inline Blame annotation + File/Line History bottom panel.

**Architecture:** A VS Code extension (TypeScript) with a git access layer (`simple-git`), a decoration-based blame renderer, and a Webview panel for commit history with side-by-side diff. No React/Vue — webview uses plain HTML/CSS/JS embedded as template strings.

**Tech Stack:** TypeScript, VS Code Extension API ^1.75.0, simple-git ^3.x, no other runtime dependencies.

---

## File Map

| File | Responsibility |
|---|---|
| `package.json` | Manifest, contributes (views, commands, menus, keybinds, config) |
| `tsconfig.json` | TypeScript config |
| `src/extension.ts` | `activate()` — create services, register all commands and providers |
| `src/git/gitService.ts` | Repo detection + git command facade (blame, log, logRange, show, getHead, isTracked) |
| `src/git/blame.ts` | Parse `git blame --porcelain` → `BlameResult` |
| `src/git/log.ts` | Parse `git log` output → `LogEntry[]` |
| `src/git/diff.ts` | Extract unified diff from `git show` output |
| `src/annotate/annotateDecoration.ts` | Create/update/clear VS Code `TextEditorDecorationType` for blame |
| `src/annotate/annotateController.ts` | Per-editor on/off state, load blame, trigger re-render |
| `src/history/historyViewProvider.ts` | `WebviewViewProvider` — manages history panel lifecycle and HTML |
| `src/history/historyController.ts` | Load commits + diff on demand, relay to webview |
| `src/commands/toggleAnnotate.ts` | Toggle annotate for active editor |
| `src/commands/copyHash.ts` | Copy hash to clipboard |
| `src/commands/openCommitDetail.ts` | Open VS Code diff editor for a commit |
| `src/commands/showFileHistory.ts` | Open history panel for active file |
| `src/commands/showLineHistory.ts` | Open history panel filtered to selected lines |
| `src/utils/format.ts` | Date formatting, short hash, short author, padEnd |
| `src/utils/color.ts` | Commit hash → HSL color for annotation band |

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.vscodeignore`
- Create: `src/extension.ts` (stub)

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "vscode-git-master",
  "displayName": "Git Master",
  "description": "PhpStorm-style Git management: Blame + File/Line History",
  "version": "0.1.0",
  "publisher": "chuccv",
  "engines": { "vscode": "^1.75.0" },
  "categories": ["Other"],
  "activationEvents": ["onStartupFinished"],
  "main": "./out/extension.js",
  "contributes": {
    "commands": [
      {
        "command": "gitMaster.toggleAnnotate",
        "title": "Git Master: Toggle Annotate (Blame)"
      },
      {
        "command": "gitMaster.showFileHistory",
        "title": "Git Master: Show File History"
      },
      {
        "command": "gitMaster.showLineHistory",
        "title": "Git Master: Show History for Selection"
      },
      {
        "command": "gitMaster.openCommitDetail",
        "title": "Git Master: Open Commit Diff"
      },
      {
        "command": "gitMaster.copyHash",
        "title": "Git Master: Copy Commit Hash"
      }
    ],
    "keybindings": [
      {
        "command": "gitMaster.toggleAnnotate",
        "key": "ctrl+alt+a",
        "mac": "cmd+alt+a",
        "when": "editorTextFocus"
      },
      {
        "command": "gitMaster.showFileHistory",
        "key": "ctrl+alt+h",
        "mac": "cmd+alt+h",
        "when": "editorTextFocus"
      },
      {
        "command": "gitMaster.showLineHistory",
        "key": "ctrl+alt+shift+h",
        "mac": "cmd+alt+shift+h",
        "when": "editorTextFocus && editorHasSelection"
      }
    ],
    "menus": {
      "editor/context": [
        {
          "command": "gitMaster.showLineHistory",
          "when": "editorHasSelection",
          "group": "gitMaster@1"
        }
      ],
      "editor/lineNumber/context": [
        {
          "command": "gitMaster.toggleAnnotate",
          "group": "gitMaster@1"
        }
      ],
      "explorer/context": [
        {
          "command": "gitMaster.showFileHistory",
          "when": "resourceScheme == file",
          "group": "gitMaster@1"
        }
      ]
    },
    "views": {
      "panel": [
        {
          "id": "gitMasterHistory",
          "name": "Git History",
          "type": "webview"
        }
      ]
    },
    "configuration": {
      "title": "Git Master",
      "properties": {
        "gitMaster.annotate.followRenames": {
          "type": "boolean",
          "default": true,
          "description": "Use --follow when blaming renamed files"
        },
        "gitMaster.annotate.dateFormat": {
          "type": "string",
          "default": "dd/MM/yy",
          "description": "Date format in annotation column (dd/MM/yy or MM/dd/yy)"
        },
        "gitMaster.history.pageSize": {
          "type": "number",
          "default": 100,
          "description": "Commits per page in history panel"
        }
      }
    }
  },
  "scripts": {
    "compile": "tsc -p ./",
    "watch": "tsc -watch -p ./"
  },
  "devDependencies": {
    "@types/node": "^18.x",
    "@types/vscode": "^1.75.0",
    "typescript": "^5.x"
  },
  "dependencies": {
    "simple-git": "^3.x"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2020",
    "lib": ["ES2020"],
    "outDir": "out",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", ".vscode-test", "out"]
}
```

- [ ] **Step 3: Create `.gitignore`**

```
out/
node_modules/
*.vsix
.vscode-test/
```

- [ ] **Step 4: Create `.vscodeignore`**

```
.vscode/**
.vscode-test/**
src/**
.gitignore
tsconfig.json
**/*.map
**/*.ts
!src/history/webview/**
node_modules/**
```

- [ ] **Step 5: Create stub `src/extension.ts`**

```typescript
import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext): void {
    console.log('Git Master activated');
}

export function deactivate(): void {}
```

- [ ] **Step 6: Install dependencies**

Run: `cd /home/neil/Documents/projects/vscode-git-master && npm install`

Expected: `node_modules/` created, `simple-git` installed.

- [ ] **Step 7: Compile to verify scaffold**

Run: `npm run compile`

Expected: `out/extension.js` created, no TypeScript errors.

- [ ] **Step 8: Commit**

```bash
git add .
git commit -m "feat: scaffold vscode-git-master extension"
```

---

## Task 2: Utils Layer

**Files:**
- Create: `src/utils/format.ts`
- Create: `src/utils/color.ts`

- [ ] **Step 1: Create `src/utils/format.ts`**

```typescript
export function formatDate(timestamp: number, format: string = 'dd/MM/yy'): string {
    const d = new Date(timestamp * 1000);
    const dd = String(d.getDate()).padStart(2, '0');
    const MM = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return format.replace('dd', dd).replace('MM', MM).replace('yy', yy);
}

export function shortHash(hash: string): string {
    return hash.slice(0, 7);
}

export function shortAuthor(author: string): string {
    const name = author.split(' ')[0] ?? author;
    return name.length > 10 ? name.slice(0, 10) : name;
}

export function padEnd(str: string, len: number): string {
    if (str.length >= len) return str.slice(0, len);
    return str + ' '.repeat(len - str.length);
}
```

- [ ] **Step 2: Create `src/utils/color.ts`**

```typescript
export function hashToHsl(hash: string, darkTheme: boolean): string {
    let n = 0;
    for (let i = 0; i < Math.min(hash.length, 6); i++) {
        n = n * 31 + hash.charCodeAt(i);
    }
    const hue = Math.abs(n) % 360;
    return darkTheme
        ? `hsl(${hue}, 20%, 18%)`
        : `hsl(${hue}, 30%, 92%)`;
}
```

- [ ] **Step 3: Compile to verify**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/utils/
git commit -m "feat: add format and color utilities"
```

---

## Task 3: Git Blame Layer

**Files:**
- Create: `src/git/blame.ts`
- Create: `src/git/gitService.ts`

- [ ] **Step 1: Create `src/git/blame.ts`**

```typescript
export interface BlameLine {
    hash: string;
    author: string;
    authorEmail: string;
    authorTime: number;   // unix timestamp in seconds
    summary: string;
    finalLine: number;    // 1-indexed line number in current file
}

export interface BlameResult {
    lines: BlameLine[];   // ordered by finalLine ascending
    commits: Map<string, BlameLine>;
}

export function parseBlame(output: string): BlameResult {
    const lines: BlameLine[] = [];
    const commits = new Map<string, BlameLine>();

    const rows = output.split('\n');
    let i = 0;

    while (i < rows.length) {
        const headerMatch = rows[i].match(/^([0-9a-f]{40}) \d+ (\d+)/);
        if (!headerMatch) { i++; continue; }

        const hash = headerMatch[1];
        const finalLine = parseInt(headerMatch[2]);
        i++;

        if (!commits.has(hash)) {
            let author = '';
            let authorEmail = '';
            let authorTime = 0;
            let summary = '';

            while (i < rows.length && !rows[i].startsWith('\t')) {
                const line = rows[i];
                if (line.startsWith('author ') && !line.startsWith('author-')) {
                    author = line.slice(7);
                } else if (line.startsWith('author-mail ')) {
                    authorEmail = line.slice(12).replace(/[<>]/g, '');
                } else if (line.startsWith('author-time ')) {
                    authorTime = parseInt(line.slice(12));
                } else if (line.startsWith('summary ')) {
                    summary = line.slice(8);
                }
                i++;
            }

            const entry: BlameLine = { hash, author, authorEmail, authorTime, summary, finalLine };
            commits.set(hash, entry);
        } else {
            while (i < rows.length && !rows[i].startsWith('\t')) { i++; }
        }

        // Skip the tab-prefixed code line
        i++;

        const info = commits.get(hash)!;
        lines.push({ ...info, finalLine });
    }

    lines.sort((a, b) => a.finalLine - b.finalLine);
    return { lines, commits };
}
```

- [ ] **Step 2: Create `src/git/gitService.ts`**

```typescript
import * as path from 'path';
import simpleGit, { SimpleGit } from 'simple-git';

interface RepoEntry {
    rootPath: string;
    git: SimpleGit;
}

export class GitService {
    private repoCache = new Map<string, RepoEntry | null>();

    private async findRepo(filePath: string): Promise<RepoEntry | undefined> {
        let dir = path.dirname(filePath);

        while (true) {
            if (this.repoCache.has(dir)) {
                const cached = this.repoCache.get(dir);
                return cached ?? undefined;
            }

            try {
                const git = simpleGit(dir);
                const root = (await git.revparse(['--show-toplevel'])).trim();
                const entry: RepoEntry = { rootPath: root, git: simpleGit(root) };
                this.repoCache.set(dir, entry);
                this.repoCache.set(root, entry);
                return entry;
            } catch {
                this.repoCache.set(dir, null);
                const parent = path.dirname(dir);
                if (parent === dir) return undefined;
                dir = parent;
            }
        }
    }

    async isTracked(filePath: string): Promise<boolean> {
        const repo = await this.findRepo(filePath);
        if (!repo) return false;
        try {
            const result = await repo.git.raw(['ls-files', '--error-unmatch', '--', filePath]);
            return result.trim().length > 0;
        } catch {
            return false;
        }
    }

    async getHead(filePath: string): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return (await repo.git.revparse(['HEAD'])).trim();
        } catch {
            return undefined;
        }
    }

    async blame(filePath: string, follow = true): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        const args = ['blame', '--porcelain'];
        if (follow) args.push('--follow');
        args.push('--', filePath);
        try {
            return await repo.git.raw(args);
        } catch {
            return undefined;
        }
    }

    async log(filePath: string, maxCount = 100, skip = 0): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw([
                'log',
                `--max-count=${maxCount}`,
                `--skip=${skip}`,
                '--pretty=format:%H%x1f%an%x1f%ae%x1f%at%x1f%s',
                '--',
                filePath,
            ]);
        } catch {
            return undefined;
        }
    }

    async logRange(filePath: string, startLine: number, endLine: number, maxCount = 100): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw([
                'log',
                `--max-count=${maxCount}`,
                '--pretty=format:%H%x1f%an%x1f%ae%x1f%at%x1f%s',
                `-L${startLine},${endLine}:${filePath}`,
            ]);
        } catch {
            return undefined;
        }
    }

    async show(hash: string, filePath: string): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw(['show', hash, '--', filePath]);
        } catch {
            return undefined;
        }
    }

    dispose(): void {
        this.repoCache.clear();
    }
}
```

- [ ] **Step 3: Compile to verify**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/git/
git commit -m "feat: add git blame parser and GitService"
```

---

## Task 4: Log + Diff Parsers

**Files:**
- Create: `src/git/log.ts`
- Create: `src/git/diff.ts`

- [ ] **Step 1: Create `src/git/log.ts`**

```typescript
export interface LogEntry {
    hash: string;
    author: string;
    authorEmail: string;
    authorTime: number;  // unix timestamp in seconds
    subject: string;
}

export function parseLog(output: string): LogEntry[] {
    if (!output.trim()) return [];
    return output
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
            const parts = line.split('\x1f');
            return {
                hash:        parts[0] ?? '',
                author:      parts[1] ?? '',
                authorEmail: parts[2] ?? '',
                authorTime:  parseInt(parts[3] ?? '0', 10),
                subject:     parts[4] ?? '',
            };
        });
}
```

- [ ] **Step 2: Create `src/git/diff.ts`**

```typescript
export function extractDiff(showOutput: string): string {
    const idx = showOutput.indexOf('diff --git');
    return idx >= 0 ? showOutput.slice(idx) : '';
}
```

- [ ] **Step 3: Compile to verify**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/git/log.ts src/git/diff.ts
git commit -m "feat: add log and diff parsers"
```

---

## Task 5: Annotate Decoration + Controller

**Files:**
- Create: `src/annotate/annotateDecoration.ts`
- Create: `src/annotate/annotateController.ts`

- [ ] **Step 1: Create `src/annotate/annotateDecoration.ts`**

```typescript
import * as vscode from 'vscode';
import { BlameResult } from '../git/blame';
import { formatDate, shortAuthor, padEnd } from '../utils/format';
import { hashToHsl } from '../utils/color';

const COL_WIDTH = 22; // characters wide for annotation prefix

export class AnnotateDecoration {
    private decorationType: vscode.TextEditorDecorationType | undefined;

    render(editor: vscode.TextEditor, result: BlameResult): void {
        this.clear(editor);

        const isDark = vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Dark ||
                       vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrast;
        const dateFormat = vscode.workspace.getConfiguration('gitMaster').get<string>('annotate.dateFormat', 'dd/MM/yy');

        this.decorationType = vscode.window.createTextEditorDecorationType({
            before: {
                margin: '0 6px 0 0',
                fontStyle: 'normal',
                textDecoration: 'none; font-family: monospace; font-size: 11px;',
            },
        });

        const options: vscode.DecorationOptions[] = [];
        const { lines } = result;

        for (let i = 0; i < lines.length; i++) {
            const blame = lines[i];
            if (!blame) continue;

            const lineIndex = blame.finalLine - 1;
            if (lineIndex < 0 || lineIndex >= editor.document.lineCount) continue;

            const range = editor.document.lineAt(lineIndex).range;
            const isFirst = i === 0 || lines[i - 1]?.hash !== blame.hash;

            let text: string;
            if (blame.hash.startsWith('0000000')) {
                text = padEnd('* Uncommitted *', COL_WIDTH);
            } else if (isFirst) {
                const date = formatDate(blame.authorTime, dateFormat);
                const author = shortAuthor(blame.author);
                text = padEnd(`${date} ${author}`, COL_WIDTH);
            } else {
                text = ' '.repeat(COL_WIDTH);
            }

            const bgColor = blame.hash.startsWith('0000000')
                ? (isDark ? '#333333' : '#eeeeee')
                : hashToHsl(blame.hash, isDark);

            const hoverMd = buildHoverMessage(blame);

            options.push({
                range,
                hoverMessage: hoverMd,
                renderOptions: {
                    before: {
                        contentText: text,
                        backgroundColor: bgColor,
                        color: isDark ? '#888888' : '#666666',
                    },
                },
            });
        }

        editor.setDecorations(this.decorationType, options);
    }

    clear(editor: vscode.TextEditor): void {
        if (this.decorationType) {
            editor.setDecorations(this.decorationType, []);
            this.decorationType.dispose();
            this.decorationType = undefined;
        }
    }

    dispose(): void {
        this.decorationType?.dispose();
        this.decorationType = undefined;
    }
}

function buildHoverMessage(blame: import('../git/blame').BlameLine): vscode.MarkdownString {
    const { hash, author, authorEmail, authorTime, summary } = blame;
    const shortH = hash.slice(0, 7);
    const date = new Date(authorTime * 1000).toLocaleString();

    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = true;
    md.appendMarkdown(`**${shortH}** · ${author} <${authorEmail}>\n\n`);
    md.appendMarkdown(`${date}\n\n`);
    md.appendMarkdown(`_${summary}_\n\n`);
    md.appendMarkdown(
        `[Show in History](command:gitMaster.showFileHistory)` +
        `  |  ` +
        `[Copy Hash](command:gitMaster.copyHash?${encodeURIComponent(JSON.stringify([hash]))})` +
        `  |  ` +
        `[Open Diff](command:gitMaster.openCommitDetail?${encodeURIComponent(JSON.stringify([hash]))})`
    );
    return md;
}
```

- [ ] **Step 2: Create `src/annotate/annotateController.ts`**

```typescript
import * as vscode from 'vscode';
import { GitService } from '../git/gitService';
import { parseBlame } from '../git/blame';
import { AnnotateDecoration } from './annotateDecoration';

export class AnnotateController {
    private activeEditors = new Set<string>(); // editor document URIs with annotate ON
    private decoration = new AnnotateDecoration();
    private disposables: vscode.Disposable[] = [];

    constructor(private git: GitService) {
        this.disposables.push(
            vscode.workspace.onDidSaveTextDocument(doc => this.onSave(doc)),
            vscode.window.onDidChangeActiveTextEditor(editor => this.onEditorChange(editor)),
        );
    }

    async toggle(editor: vscode.TextEditor): Promise<void> {
        const key = editor.document.uri.toString();
        if (this.activeEditors.has(key)) {
            this.activeEditors.delete(key);
            this.decoration.clear(editor);
        } else {
            await this.load(editor);
        }
    }

    isActive(editor: vscode.TextEditor): boolean {
        return this.activeEditors.has(editor.document.uri.toString());
    }

    private async load(editor: vscode.TextEditor): Promise<void> {
        const filePath = editor.document.uri.fsPath;
        const tracked = await this.git.isTracked(filePath);

        if (!tracked) {
            vscode.window.showInformationMessage('Git Master: File is not tracked by git');
            return;
        }

        const follow = vscode.workspace.getConfiguration('gitMaster').get<boolean>('annotate.followRenames', true);
        const raw = await this.git.blame(filePath, follow);

        if (!raw) {
            vscode.window.showWarningMessage('Git Master: Failed to get blame for this file');
            return;
        }

        const result = parseBlame(raw);
        this.decoration.render(editor, result);
        this.activeEditors.add(editor.document.uri.toString());
    }

    private async onSave(doc: vscode.TextDocument): Promise<void> {
        const key = doc.uri.toString();
        if (!this.activeEditors.has(key)) return;

        const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === key);
        if (!editor) return;

        // Reload blame after save
        this.activeEditors.delete(key);
        await this.load(editor);
    }

    private async onEditorChange(editor: vscode.TextEditor | undefined): Promise<void> {
        if (!editor) return;
        const key = editor.document.uri.toString();
        if (!this.activeEditors.has(key)) return;

        // Re-render decorations when switching back to an annotated editor
        const follow = vscode.workspace.getConfiguration('gitMaster').get<boolean>('annotate.followRenames', true);
        const raw = await this.git.blame(editor.document.uri.fsPath, follow);
        if (raw) {
            const result = parseBlame(raw);
            this.decoration.render(editor, result);
        }
    }

    dispose(): void {
        this.disposables.forEach(d => d.dispose());
        this.decoration.dispose();
        this.activeEditors.clear();
    }
}
```

- [ ] **Step 3: Compile**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/annotate/
git commit -m "feat: add annotate decoration and controller"
```

---

## Task 6: Annotate Commands

**Files:**
- Create: `src/commands/toggleAnnotate.ts`
- Create: `src/commands/copyHash.ts`
- Create: `src/commands/openCommitDetail.ts`

- [ ] **Step 1: Create `src/commands/toggleAnnotate.ts`**

```typescript
import * as vscode from 'vscode';
import { AnnotateController } from '../annotate/annotateController';

export function registerToggleAnnotate(
    context: vscode.ExtensionContext,
    controller: AnnotateController,
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('gitMaster.toggleAnnotate', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) return;
            await controller.toggle(editor);
        }),
    );
}
```

- [ ] **Step 2: Create `src/commands/copyHash.ts`**

```typescript
import * as vscode from 'vscode';

export function registerCopyHash(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('gitMaster.copyHash', async (hash: string) => {
            if (!hash) return;
            await vscode.env.clipboard.writeText(hash);
            vscode.window.showInformationMessage(`Git Master: Copied ${hash.slice(0, 7)} to clipboard`);
        }),
    );
}
```

- [ ] **Step 3: Create `src/commands/openCommitDetail.ts`**

```typescript
import * as vscode from 'vscode';
import { GitService } from '../git/gitService';
import { extractDiff } from '../git/diff';

export function registerOpenCommitDetail(
    context: vscode.ExtensionContext,
    git: GitService,
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('gitMaster.openCommitDetail', async (hash: string) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || !hash) return;

            const filePath = editor.document.uri.fsPath;
            const raw = await git.show(hash, filePath);
            if (!raw) {
                vscode.window.showWarningMessage('Git Master: Could not load commit diff');
                return;
            }

            // Create a virtual document showing the diff
            const scheme = 'git-master-diff';
            const uri = vscode.Uri.parse(`${scheme}:${hash.slice(0, 7)}.diff`);

            const content = extractDiff(raw);
            const provider = new (class implements vscode.TextDocumentContentProvider {
                provideTextDocumentContent(): string { return content; }
            })();

            const reg = vscode.workspace.registerTextDocumentContentProvider(scheme, provider);
            context.subscriptions.push(reg);

            const doc = await vscode.workspace.openTextDocument(uri);
            await vscode.window.showTextDocument(doc, { preview: true, viewColumn: vscode.ViewColumn.Beside });
        }),
    );
}
```

- [ ] **Step 4: Compile**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/commands/toggleAnnotate.ts src/commands/copyHash.ts src/commands/openCommitDetail.ts
git commit -m "feat: add annotate commands (toggle, copyHash, openCommitDetail)"
```

---

## Task 7: History Panel (WebviewViewProvider + Webview HTML)

**Files:**
- Create: `src/history/historyViewProvider.ts`

- [ ] **Step 1: Create `src/history/historyViewProvider.ts`**

```typescript
import * as vscode from 'vscode';
import { GitService } from '../git/gitService';
import { parseLog, LogEntry } from '../git/log';
import { extractDiff } from '../git/diff';
import { formatDate, shortHash } from '../utils/format';

interface PanelState {
    filePath: string;
    title: string;
    entries: LogEntry[];
    skip: number;
}

export class HistoryViewProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'gitMasterHistory';

    private view: vscode.WebviewView | undefined;
    private state: PanelState | undefined;

    constructor(
        private readonly context: vscode.ExtensionContext,
        private readonly git: GitService,
    ) {}

    resolveWebviewView(
        webviewView: vscode.WebviewView,
        _ctx: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ): void {
        this.view = webviewView;
        webviewView.webview.options = { enableScripts: true };
        webviewView.webview.html = this.getHtml();

        webviewView.webview.onDidReceiveMessage(async msg => {
            switch (msg.type) {
                case 'selectCommit': await this.loadDiff(msg.hash); break;
                case 'openDiff':    await this.openFullDiff(msg.hash); break;
                case 'copyHash':    await vscode.commands.executeCommand('gitMaster.copyHash', msg.hash); break;
                case 'loadMore':    await this.loadMoreCommits(); break;
            }
        });

        // Restore state if panel was hidden and re-opened
        if (this.state) {
            this.postCommits(this.state.entries, this.state.title);
        }
    }

    async showFile(filePath: string, pageSize: number): Promise<void> {
        await this.focusPanel();
        const name = filePath.split('/').pop() ?? filePath;
        const raw = await this.git.log(filePath, pageSize, 0);
        const entries = parseLog(raw ?? '');

        this.state = { filePath, title: name, entries, skip: pageSize };
        this.postCommits(entries, name);
    }

    async showLineRange(filePath: string, startLine: number, endLine: number): Promise<void> {
        await this.focusPanel();
        const name = `${filePath.split('/').pop()}:${startLine}-${endLine}`;
        const raw = await this.git.logRange(filePath, startLine, endLine);
        const entries = parseLog(raw ?? '');

        this.state = { filePath, title: name, entries, skip: entries.length };
        this.postCommits(entries, name);
    }

    private async loadMoreCommits(): Promise<void> {
        if (!this.state) return;
        const { filePath, skip, entries } = this.state;
        const pageSize = vscode.workspace.getConfiguration('gitMaster').get<number>('history.pageSize', 100);
        const raw = await this.git.log(filePath, pageSize, skip);
        const more = parseLog(raw ?? '');
        if (more.length === 0) return;

        this.state.entries = [...entries, ...more];
        this.state.skip = skip + more.length;
        this.view?.webview.postMessage({ type: 'appendCommits', data: more.map(serialize) });
    }

    private async loadDiff(hash: string): Promise<void> {
        if (!this.state) return;
        const raw = await this.git.show(hash, this.state.filePath);
        const diff = extractDiff(raw ?? '');
        this.view?.webview.postMessage({ type: 'diff', data: diff, hash });
    }

    private async openFullDiff(hash: string): Promise<void> {
        if (!this.state) return;
        await vscode.commands.executeCommand('gitMaster.openCommitDetail', hash);
    }

    private postCommits(entries: LogEntry[], title: string): void {
        this.view?.webview.postMessage({
            type: 'commits',
            data: entries.map(serialize),
            title,
        });
    }

    private async focusPanel(): Promise<void> {
        await vscode.commands.executeCommand(`${HistoryViewProvider.viewType}.focus`);
    }

    private getHtml(): string {
        return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: var(--vscode-font-family); font-size: 12px; color: var(--vscode-foreground); background: var(--vscode-panel-background); display: flex; flex-direction: column; height: 100vh; overflow: hidden; }

#toolbar { padding: 4px 8px; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
#toolbar span { font-weight: 600; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#toolbar button { background: none; border: none; color: var(--vscode-foreground); cursor: pointer; padding: 2px 4px; font-size: 12px; opacity: 0.7; }
#toolbar button:hover { opacity: 1; }

#split { display: flex; flex-direction: column; flex: 1; overflow: hidden; }
#commits-pane { flex: 0 0 45%; overflow-y: auto; border-bottom: 1px solid var(--vscode-panel-border); }
#diff-pane { flex: 1; overflow: auto; }

table.commit-table { width: 100%; border-collapse: collapse; }
table.commit-table th { position: sticky; top: 0; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); padding: 4px 8px; text-align: left; font-weight: 600; cursor: default; }
table.commit-table td { padding: 3px 8px; border-bottom: 1px solid var(--vscode-panel-border, #333); white-space: nowrap; overflow: hidden; max-width: 0; }
table.commit-table tr { cursor: pointer; }
table.commit-table tr:hover { background: var(--vscode-list-hoverBackground); }
table.commit-table tr.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
.col-hash { width: 70px; font-family: monospace; }
.col-author { width: 120px; }
.col-date { width: 120px; }
.col-subject { width: auto; text-overflow: ellipsis; overflow: hidden; }

.load-more { text-align: center; padding: 8px; cursor: pointer; color: var(--vscode-textLink-foreground); }
.empty { padding: 16px; color: var(--vscode-descriptionForeground); }

table.diff-table { width: 100%; border-collapse: collapse; font-family: monospace; font-size: 11px; }
table.diff-table td { padding: 1px 8px; white-space: pre; }
.ln { width: 40px; text-align: right; color: var(--vscode-editorLineNumber-foreground); user-select: none; border-right: 1px solid var(--vscode-panel-border); }
.code { width: 50%; }
.removed { background: rgba(255, 0, 0, 0.12); }
.added { background: rgba(0, 255, 0, 0.10); }
.diff-hunk-header td { background: var(--vscode-editor-background); color: var(--vscode-descriptionForeground); padding: 2px 8px; }
</style>
</head>
<body>
<div id="toolbar">
  <span id="title">Git History</span>
  <button id="btn-close" title="Close">✕</button>
</div>
<div id="split">
  <div id="commits-pane">
    <div class="empty" id="empty-msg">No history loaded. Open a file and press Ctrl+Alt+H.</div>
    <table class="commit-table" id="commit-table" style="display:none">
      <thead><tr>
        <th class="col-hash">Hash</th>
        <th class="col-author">Author</th>
        <th class="col-date">Date</th>
        <th class="col-subject">Subject</th>
      </tr></thead>
      <tbody id="commit-tbody"></tbody>
    </table>
    <div class="load-more" id="load-more" style="display:none">Load more...</div>
  </div>
  <div id="diff-pane"><div class="empty" id="diff-empty">Click a commit to view diff</div></div>
</div>
<script>
const vscode = acquireVsCodeApi();
let selectedRow = null;

document.getElementById('btn-close').onclick = () => {
    vscode.postMessage({ type: 'close' });
};

document.getElementById('load-more').onclick = () => {
    vscode.postMessage({ type: 'loadMore' });
};

function formatDate(ts) {
    const d = new Date(ts * 1000);
    const dd = String(d.getDate()).padStart(2,'0');
    const MM = String(d.getMonth()+1).padStart(2,'0');
    const yy = String(d.getFullYear()).slice(-2);
    const hh = String(d.getHours()).padStart(2,'0');
    const mm = String(d.getMinutes()).padStart(2,'0');
    return dd+'/'+MM+'/'+yy+' '+hh+':'+mm;
}

function esc(s) {
    return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function makeRow(entry) {
    const tr = document.createElement('tr');
    tr.dataset.hash = entry.hash;
    tr.innerHTML =
        '<td class="col-hash">' + entry.hash.slice(0,7) + '</td>' +
        '<td class="col-author">' + esc(entry.author) + '</td>' +
        '<td class="col-date">' + formatDate(entry.authorTime) + '</td>' +
        '<td class="col-subject">' + esc(entry.subject) + '</td>';

    tr.onclick = () => {
        if (selectedRow) selectedRow.classList.remove('selected');
        tr.classList.add('selected');
        selectedRow = tr;
        vscode.postMessage({ type: 'selectCommit', hash: entry.hash });
    };
    tr.ondblclick = () => {
        vscode.postMessage({ type: 'openDiff', hash: entry.hash });
    };
    tr.oncontextmenu = (e) => {
        e.preventDefault();
        vscode.postMessage({ type: 'copyHash', hash: entry.hash });
    };
    return tr;
}

function renderSideBySide(unifiedDiff) {
    const lines = unifiedDiff.split('\\n');
    const rows = [];
    let leftNum = 0, rightNum = 0;

    let i = 0;
    while (i < lines.length && !lines[i].startsWith('@@')) i++;

    while (i < lines.length) {
        const line = lines[i];
        if (line.startsWith('@@')) {
            const m = line.match(/@@ -(\\d+)(?:,\\d+)? \\+(\\d+)(?:,\\d+)? @@/);
            if (m) { leftNum = parseInt(m[1]) - 1; rightNum = parseInt(m[2]) - 1; }
            rows.push({ type: 'hunk', text: line });
            i++; continue;
        }
        if (line.startsWith('-') || line.startsWith('+')) {
            const removed = [], added = [];
            const lStart = leftNum + 1, rStart = rightNum + 1;
            while (i < lines.length && (lines[i].startsWith('-') || lines[i].startsWith('+'))) {
                if (lines[i].startsWith('-')) { removed.push(lines[i].slice(1)); leftNum++; }
                else { added.push(lines[i].slice(1)); rightNum++; }
                i++;
            }
            const maxLen = Math.max(removed.length, added.length);
            for (let j = 0; j < maxLen; j++) {
                rows.push({
                    type: 'change',
                    leftNum:  removed[j] !== undefined ? lStart + j : null,
                    left:     removed[j],
                    rightNum: added[j]   !== undefined ? rStart + j : null,
                    right:    added[j],
                });
            }
            continue;
        }
        if (line.length > 0 && !line.startsWith('\\\\')) {
            leftNum++; rightNum++;
            rows.push({ type: 'ctx', leftNum, rightNum, text: line.slice(1) });
        }
        i++;
    }

    let html = '<table class="diff-table"><colgroup><col class="ln"><col class="code"><col class="ln"><col class="code"></colgroup><tbody>';
    for (const r of rows) {
        if (r.type === 'hunk') {
            html += '<tr class="diff-hunk-header"><td colspan="4">' + esc(r.text) + '</td></tr>';
        } else if (r.type === 'ctx') {
            html += '<tr><td class="ln">' + r.leftNum + '</td><td class="code">' + esc(r.text) +
                    '</td><td class="ln">' + r.rightNum + '</td><td class="code">' + esc(r.text) + '</td></tr>';
        } else {
            const lC = r.left  !== undefined ? 'removed' : '';
            const rC = r.right !== undefined ? 'added'   : '';
            html += '<tr>' +
                '<td class="ln ' + lC + '">' + (r.leftNum  ?? '') + '</td>' +
                '<td class="code ' + lC + '">' + (r.left  !== undefined ? esc(r.left)  : '') + '</td>' +
                '<td class="ln ' + rC + '">' + (r.rightNum ?? '') + '</td>' +
                '<td class="code ' + rC + '">' + (r.right !== undefined ? esc(r.right) : '') + '</td>' +
                '</tr>';
        }
    }
    html += '</tbody></table>';
    return html;
}

window.addEventListener('message', event => {
    const msg = event.data;

    if (msg.type === 'commits') {
        document.getElementById('title').textContent = msg.title;
        document.getElementById('empty-msg').style.display = 'none';
        const tbody = document.getElementById('commit-tbody');
        tbody.innerHTML = '';
        selectedRow = null;
        msg.data.forEach(e => tbody.appendChild(makeRow(e)));
        document.getElementById('commit-table').style.display = '';
        document.getElementById('load-more').style.display = msg.data.length >= 100 ? '' : 'none';
        document.getElementById('diff-empty').style.display = '';
        document.getElementById('diff-pane').innerHTML = '<div class="empty" id="diff-empty">Click a commit to view diff</div>';
    }

    if (msg.type === 'appendCommits') {
        const tbody = document.getElementById('commit-tbody');
        msg.data.forEach(e => tbody.appendChild(makeRow(e)));
        document.getElementById('load-more').style.display = msg.data.length >= 100 ? '' : 'none';
    }

    if (msg.type === 'diff') {
        const html = renderSideBySide(msg.data);
        document.getElementById('diff-pane').innerHTML = html;
    }
});
</script>
</body>
</html>`;
    }
}

function serialize(e: LogEntry): Record<string, unknown> {
    return {
        hash: e.hash,
        author: e.author,
        authorEmail: e.authorEmail,
        authorTime: e.authorTime,
        subject: e.subject,
    };
}
```

- [ ] **Step 2: Compile**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/history/historyViewProvider.ts
git commit -m "feat: add history panel WebviewViewProvider with embedded HTML"
```

---

## Task 8: History Commands

**Files:**
- Create: `src/commands/showFileHistory.ts`
- Create: `src/commands/showLineHistory.ts`

- [ ] **Step 1: Create `src/commands/showFileHistory.ts`**

```typescript
import * as vscode from 'vscode';
import { HistoryViewProvider } from '../history/historyViewProvider';

export function registerShowFileHistory(
    context: vscode.ExtensionContext,
    provider: HistoryViewProvider,
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('gitMaster.showFileHistory', async (uri?: vscode.Uri) => {
            let filePath: string | undefined;

            if (uri) {
                filePath = uri.fsPath;
            } else {
                filePath = vscode.window.activeTextEditor?.document.uri.fsPath;
            }

            if (!filePath) {
                vscode.window.showInformationMessage('Git Master: Open a file first');
                return;
            }

            const pageSize = vscode.workspace.getConfiguration('gitMaster').get<number>('history.pageSize', 100);
            await provider.showFile(filePath, pageSize);
        }),
    );
}
```

- [ ] **Step 2: Create `src/commands/showLineHistory.ts`**

```typescript
import * as vscode from 'vscode';
import { HistoryViewProvider } from '../history/historyViewProvider';

export function registerShowLineHistory(
    context: vscode.ExtensionContext,
    provider: HistoryViewProvider,
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('gitMaster.showLineHistory', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) return;

            const selection = editor.selection;
            if (selection.isEmpty) {
                vscode.window.showInformationMessage('Git Master: Select one or more lines first');
                return;
            }

            const filePath = editor.document.uri.fsPath;
            const startLine = selection.start.line + 1; // convert to 1-indexed
            const endLine   = selection.end.line + 1;

            await provider.showLineRange(filePath, startLine, endLine);
        }),
    );
}
```

- [ ] **Step 3: Compile**

Run: `npm run compile`

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/commands/showFileHistory.ts src/commands/showLineHistory.ts
git commit -m "feat: add history commands (showFileHistory, showLineHistory)"
```

---

## Task 9: Wire Up extension.ts

**Files:**
- Modify: `src/extension.ts`

- [ ] **Step 1: Replace stub `src/extension.ts` with full wire-up**

```typescript
import * as vscode from 'vscode';
import { GitService } from './git/gitService';
import { AnnotateController } from './annotate/annotateController';
import { HistoryViewProvider } from './history/historyViewProvider';
import { registerToggleAnnotate } from './commands/toggleAnnotate';
import { registerCopyHash } from './commands/copyHash';
import { registerOpenCommitDetail } from './commands/openCommitDetail';
import { registerShowFileHistory } from './commands/showFileHistory';
import { registerShowLineHistory } from './commands/showLineHistory';

export function activate(context: vscode.ExtensionContext): void {
    const git = new GitService();
    const annotateController = new AnnotateController(git);
    const historyProvider = new HistoryViewProvider(context, git);

    // Register history panel
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            HistoryViewProvider.viewType,
            historyProvider,
            { webviewOptions: { retainContextWhenHidden: true } },
        ),
    );

    // Register commands
    registerToggleAnnotate(context, annotateController);
    registerCopyHash(context);
    registerOpenCommitDetail(context, git);
    registerShowFileHistory(context, historyProvider);
    registerShowLineHistory(context, historyProvider);

    // Status bar item for non-git workspace feedback
    const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 10);
    statusBar.text = '$(git-branch) Git Master';
    statusBar.tooltip = 'Git Master active';
    statusBar.show();
    context.subscriptions.push(statusBar);

    context.subscriptions.push(annotateController);
}

export function deactivate(): void {}
```

- [ ] **Step 2: Compile full extension**

Run: `npm run compile`

Expected: no errors. `out/extension.js` is ~50KB.

- [ ] **Step 3: Manual smoke test in Extension Development Host**

Open `/home/neil/Documents/projects/vscode-git-master` in VS Code, press `F5` to launch Extension Development Host.

In the host window:
1. Open any PHP or XML file in a git-tracked Magento project
2. Press `Ctrl+Alt+A` → blame annotations appear at left of each line
3. Hover an annotation → popup shows hash, author, date, summary + action links
4. Press `Ctrl+Alt+H` → Git History panel appears at bottom
5. Click a commit → diff renders below the commit list

- [ ] **Step 4: Commit**

```bash
git add src/extension.ts
git commit -m "feat: wire up extension.ts — activate all commands and providers"
```

---

## Task 10: Connect Remote + Push

- [ ] **Step 1: Add remote**

```bash
git remote add origin git@github.com:chuccv/vscode-git-master.git
```

- [ ] **Step 2: Verify remote**

Run: `git remote -v`

Expected:
```
origin  git@github.com:chuccv/vscode-git-master.git (fetch)
origin  git@github.com:chuccv/vscode-git-master.git (push)
```

- [ ] **Step 3: Push**

```bash
git push -u origin main
```

Expected: all commits pushed, branch tracking set.

---

## Manual Test Checklist (post-push)

- [ ] Toggle Annotate on a `.php` file → annotations render with `dd/MM/yy <author>` prefix
- [ ] Annotation column: same commit = same color band, first line shows text, rest show space
- [ ] Hover annotation → popup: hash · author · date · summary · 3 action links
- [ ] "Copy Hash" link → hash in clipboard, notification toast
- [ ] "Open Diff" link → diff document opens in side panel
- [ ] `Ctrl+Alt+H` → Git History panel opens at bottom
- [ ] Click commit → side-by-side diff renders (removed = red left, added = green right)
- [ ] Double-click commit → diff document opens in editor
- [ ] Right-click commit → copies hash
- [ ] Select lines → `Ctrl+Alt+Shift+H` → history panel filtered to selected range
- [ ] Save file with annotation ON → annotation refreshes
- [ ] Open non-git folder → commands show info message, no crash
