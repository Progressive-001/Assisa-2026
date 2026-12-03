// What scripts/security-headers.mjs exports (read by tests).
export declare const REPORT_PATH: string
export declare const PERMISSIONS_POLICY: string
export declare const COMMON_HEADERS: Record<string, string>
export declare function inlineScriptHashes(html: string): string[]
export declare function pagePolicy(scriptHashes?: string[]): string
export declare function headerRoutes(scriptHashes?: string[]): { src: string; headers: Record<string, string>; continue: boolean }[]
export declare const INLINE_SCRIPTS: number
export declare function countInlineScripts(html: string): number
