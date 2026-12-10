interface Storage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
/** A confirmed incoming workspace may already contain its drawings, so it
 * need not have taken the separate empty-chart restoration branch. */
export declare function markConfirmedDrawingReopen(payload: any): any;
export declare function rememberConfirmedDrawings(storage: Storage, key: string, payload: any): void;
export declare function restoreConfirmedDrawings(storage: Storage, key: string, payload: any): any | undefined;
export {};
