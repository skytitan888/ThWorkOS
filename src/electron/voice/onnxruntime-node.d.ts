/**
 * Minimal type declarations for onnxruntime-node.
 * The actual package provides its own types when installed via npm.
 * This stub allows tsc to pass before `npm install` is run.
 */
declare module "onnxruntime-node" {
  export class InferenceSession {
    static create(
      modelPath: string,
      options?: { executionMode?: string },
    ): Promise<InferenceSession>;
    run(feeds: Record<string, unknown>): Promise<Record<string, unknown>>;
    end(): void;
  }
}
