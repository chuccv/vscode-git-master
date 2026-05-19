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
