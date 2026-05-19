export function formatDate(timestamp: number, format: string = 'dd/MM/yy'): string {
    const d = new Date(timestamp * 1000);
    const dd = String(d.getDate()).padStart(2, '0');
    const MM = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return format.replace('dd', dd).replace('MM', MM).replace('yy', yy);
}

export function shortHash(hash: string): string {
    return hash.slice(0, 7);
}

export function shortAuthor(author: string): string {
    const name = author.split(' ')[0] ?? author;
    return name.length > 10 ? name.slice(0, 10) : name;
}

export function padEnd(str: string, len: number): string {
    if (str.length >= len) return str.slice(0, len);
    return str + ' '.repeat(len - str.length);
}
