interface Storage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
export declare function rememberConfirmedDrawings(storage: Storage, key: string, payload: any): void;
export declare function restoreConfirmedDrawings(storage: Storage, key: string, payload: any): any | undefined;
export {};
