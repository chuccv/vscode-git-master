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
