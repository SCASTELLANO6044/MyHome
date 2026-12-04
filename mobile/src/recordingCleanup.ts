export type StoppableRecorder = { stop(): Promise<void> };

/** Use a cached path: Expo may release the native object during any await. */
export async function discardRecording(
  recorder: StoppableRecorder | null,
  uri: string | null,
  resetAudio: () => Promise<unknown>,
  deleteFile: (uri: string) => Promise<unknown>,
): Promise<void> {
  // Invoke stop immediately while a mounted screen still owns the recorder.
  // On unmount Expo owns disposal, so the caller passes null instead.
  try { if (recorder) await recorder.stop(); } catch { /* Already stopped or released. */ }
  try { await resetAudio(); } catch { /* Cleanup must never reject a fire-and-forget call. */ }
  if (uri) {
    try { await deleteFile(uri); } catch { /* The recording may already have been deleted. */ }
  }
}
