export function extractDiff(showOutput: string): string {
    const idx = showOutput.indexOf('diff --git');
    return idx >= 0 ? showOutput.slice(idx) : '';
}
