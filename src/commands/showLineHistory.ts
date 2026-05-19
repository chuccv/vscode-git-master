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
