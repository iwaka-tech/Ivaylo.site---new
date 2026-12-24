/** The answer of /api/usage, shared by the worker and the admin panel. Sizes are in bytes. */
export type Usage = {
  database: { used: number; limit: number };
  /**
   * Null: no keys, or Cloudinary did not answer. Free plans count in credits, which cover files,
   * traffic and transformations together; older plans have a limit on the files themselves.
   */
  media: { unit: 'credits' | 'bytes'; used: number; limit: number | null; storage: number; bandwidth: number } | null;
};
