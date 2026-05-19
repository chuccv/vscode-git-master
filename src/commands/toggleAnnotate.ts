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
