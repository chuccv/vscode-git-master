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
