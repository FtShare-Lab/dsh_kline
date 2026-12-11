/** Host-wide notices live outside chart panels. No service worker / exit-time promise. */
export interface PriceNotice {
    kind?: 'test';
    id: string;
    symbol: string;
    direction: string;
    threshold: number;
    price: number;
    as_of: number;
    source: string;
    delivery: string;
    read_at?: number | null;
}
export declare function startPriceAlertNotices(options: {
    read(): Promise<PriceNotice[]>;
    claim(id: string): Promise<boolean>;
    show(event: PriceNotice, native: boolean): void;
    intervalMs?: number;
}): {
    poll: () => Promise<void>;
    stop(): void;
};
export declare function installPriceAlertNotices(): () => void;
