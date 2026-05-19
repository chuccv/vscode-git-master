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

    // Status bar item for feedback
    const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 10);
    statusBar.text = '$(git-branch) Git Master';
    statusBar.tooltip = 'Git Master active';
    statusBar.show();
    context.subscriptions.push(statusBar);

    context.subscriptions.push(annotateController);
}

export function deactivate(): void {}
