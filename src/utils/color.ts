export function hashToHsl(hash: string, darkTheme: boolean): string {
    let n = 0;
    for (let i = 0; i < Math.min(hash.length, 6); i++) {
        n = n * 31 + hash.charCodeAt(i);
    }
    const hue = Math.abs(n) % 360;
    return darkTheme
        ? `hsl(${hue}, 20%, 18%)`
        : `hsl(${hue}, 30%, 92%)`;
}
