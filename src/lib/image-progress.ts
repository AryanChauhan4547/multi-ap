/** Decode mflux's stderr tqdm frames, including frames split across chunks. */
export function createImageStepTracker(totalSteps: number, onProgress?: (event: { progress: number; message: string }) => void) {
  let buffer = ''
  let completed = 0
  return (chunk: string) => {
    buffer += chunk
    const frames = buffer.split(/[\r\n]/)
    buffer = frames.pop()!.slice(-2048)
    for (const frame of frames) {
      const match = frame.match(/\b(\d+)\s*\/\s*(\d+)\s*\[/)
      if (!match || Number(match[2]) !== totalSteps) continue
      const step = Number(match[1])
      if (step <= completed || step > totalSteps) continue
      completed = step
      onProgress?.({
        progress: Math.min(0.98, step / totalSteps * 0.98),
        message: step === totalSteps
          ? `All ${totalSteps} sampling steps complete; decoding image…`
          : `Sampling step ${step} of ${totalSteps} complete`,
      })
    }
  }
}
