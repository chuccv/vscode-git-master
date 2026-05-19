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
