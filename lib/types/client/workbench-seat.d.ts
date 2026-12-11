export declare function subscribeWorkbenchSeats(listener: () => void): () => void;
export declare function workbenchSeat(host: object, conversationId?: string): HTMLElement | undefined;
export declare function offerWorkbenchSeat(host: object, conversationId: string | undefined, element: HTMLElement): () => void;
