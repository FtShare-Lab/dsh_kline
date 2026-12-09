export declare class ChartServiceUnavailable extends Error {
    readonly reason: string;
    constructor(reason: string);
}
export interface ServiceLocator extends Record<string, unknown> {
    ok: true;
    process_id: number;
    host_process_id: number;
    session: string;
    service_url: string;
    service_token: string;
    published_at: number;
    instance_id?: string;
}
export interface RuntimeDiagnostic {
    stage: string;
    python: {
        status: string;
        minimum: '3.11';
        version?: string;
    };
    dependencies: string;
    failure_code?: string;
}
/** A diagnostic is advisory and only belongs to a live launcher of this host. */
export declare function readRuntimeDiagnostic(path: string, hostPid: number): Promise<RuntimeDiagnostic | undefined>;
export declare function readServiceLocator(path: string, hostPid: number): Promise<ServiceLocator>;
export declare function probeChartService(locator: ServiceLocator, timeoutMs?: number): Promise<void>;
export declare function unavailableService(reason?: string): {
    ok: boolean;
    error: string;
    reason: string;
    message: string;
};
