import * as path from 'path';
import simpleGit, { SimpleGit } from 'simple-git';

interface RepoEntry {
    rootPath: string;
    git: SimpleGit;
}

export class GitService {
    private repoCache = new Map<string, RepoEntry | null>();

    private async findRepo(filePath: string): Promise<RepoEntry | undefined> {
        let dir = path.dirname(filePath);

        while (true) {
            if (this.repoCache.has(dir)) {
                const cached = this.repoCache.get(dir);
                return cached ?? undefined;
            }

            try {
                const git = simpleGit(dir);
                const root = (await git.revparse(['--show-toplevel'])).trim();
                const entry: RepoEntry = { rootPath: root, git: simpleGit(root) };
                this.repoCache.set(dir, entry);
                this.repoCache.set(root, entry);
                return entry;
            } catch {
                this.repoCache.set(dir, null);
                const parent = path.dirname(dir);
                if (parent === dir) return undefined;
                dir = parent;
            }
        }
    }

    async isTracked(filePath: string): Promise<boolean> {
        const repo = await this.findRepo(filePath);
        if (!repo) return false;
        try {
            const result = await repo.git.raw(['ls-files', '--error-unmatch', '--', filePath]);
            return result.trim().length > 0;
        } catch {
            return false;
        }
    }

    async getHead(filePath: string): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return (await repo.git.revparse(['HEAD'])).trim();
        } catch {
            return undefined;
        }
    }

    async blame(filePath: string, follow = true): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        const args = ['blame', '--porcelain'];
        if (follow) args.push('--follow');
        args.push('--', filePath);
        try {
            return await repo.git.raw(args);
        } catch {
            return undefined;
        }
    }

    async log(filePath: string, maxCount = 100, skip = 0): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw([
                'log',
                `--max-count=${maxCount}`,
                `--skip=${skip}`,
                '--pretty=format:%H%x1f%an%x1f%ae%x1f%at%x1f%s',
                '--',
                filePath,
            ]);
        } catch {
            return undefined;
        }
    }

    async logRange(filePath: string, startLine: number, endLine: number, maxCount = 100): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw([
                'log',
                `--max-count=${maxCount}`,
                '--pretty=format:%H%x1f%an%x1f%ae%x1f%at%x1f%s',
                `-L${startLine},${endLine}:${filePath}`,
            ]);
        } catch {
            return undefined;
        }
    }

    async show(hash: string, filePath: string): Promise<string | undefined> {
        const repo = await this.findRepo(filePath);
        if (!repo) return undefined;
        try {
            return await repo.git.raw(['show', hash, '--', filePath]);
        } catch {
            return undefined;
        }
    }

    dispose(): void {
        this.repoCache.clear();
    }
}
