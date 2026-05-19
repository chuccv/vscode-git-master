export interface LogEntry {
    hash: string;
    author: string;
    authorEmail: string;
    authorTime: number;  // unix timestamp in seconds
    subject: string;
}

export function parseLog(output: string): LogEntry[] {
    if (!output.trim()) return [];
    return output
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
            const parts = line.split('\x1f');
            return {
                hash:        parts[0] ?? '',
                author:      parts[1] ?? '',
                authorEmail: parts[2] ?? '',
                authorTime:  parseInt(parts[3] ?? '0', 10),
                subject:     parts[4] ?? '',
            };
        });
}
