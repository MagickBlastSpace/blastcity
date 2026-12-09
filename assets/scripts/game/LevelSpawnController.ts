export class LevelSpawnController {

    private refillPools: string[][] = [];

    init(pools: string[][] = []): void {
        this.refillPools = pools.map(
            (pool) => [...pool]
        );
    }

    hasAnyReserve(): boolean {
        return this.refillPools.some(
            (pool) => pool.length > 0
        );
    }

    hasReserve(col: number): boolean {
        return (this.refillPools[col]?.length ?? 0) > 0;
    }

    peekNext(col: number): string | null {
        return this.refillPools[col]?.[0] ?? null;
    }

    consumeNext(
        col: number,
        expectedId: string
    ): boolean {
        const pool = this.refillPools[col];

        if (!pool?.length || pool[0] !== expectedId) {
            return false;
        }

        pool.shift();

        return true;
    }

    getRemainingCount(col: number): number {
        return this.refillPools[col]?.length ?? 0;
    }

    getSnapshot(): string[][] {
        return this.refillPools.map(
            (pool) => [...pool]
        );
    }

    clear(): void {
        this.refillPools = [];
    }
}
