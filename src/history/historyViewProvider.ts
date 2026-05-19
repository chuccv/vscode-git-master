import * as vscode from 'vscode';
import { GitService } from '../git/gitService';
import { parseLog, LogEntry } from '../git/log';
import { extractDiff } from '../git/diff';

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
