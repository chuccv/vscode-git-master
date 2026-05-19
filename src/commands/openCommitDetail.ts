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
