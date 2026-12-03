// What scripts/vercel-routes.mjs exports (read by tests).
export type OutputRoute = { src?: string; headers?: Record<string, string>; continue?: boolean; dest?: string; handle?: string }
export declare function outputRoutes(indexHtml: string): OutputRoute[]
