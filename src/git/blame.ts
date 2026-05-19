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
