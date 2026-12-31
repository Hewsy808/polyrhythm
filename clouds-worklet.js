// AudioWorkletProcessor for Clouds Granularizer stereo ring-buffer capture.
// Replaces the deprecated ScriptProcessorNode to run off the main thread with zero deprecation warnings.

class CloudsCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._chunkSize = 2048;
    this._bufL = new Float32Array(this._chunkSize);
    this._bufR = new Float32Array(this._chunkSize);
    this._pos = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    if (!inL) return true;

    const frames = inL.length;
    for (let i = 0; i < frames; i++) {
      this._bufL[this._pos] = Math.tanh(inL[i]);
      this._bufR[this._pos] = Math.tanh(inR[i]);
      this._pos++;
      if (this._pos >= this._chunkSize) {
        const outL = this._bufL;
        const outR = this._bufR;
        this.port.postMessage({ l: outL, r: outR }, [outL.buffer, outR.buffer]);
        this._bufL = new Float32Array(this._chunkSize);
        this._bufR = new Float32Array(this._chunkSize);
        this._pos = 0;
      }
    }
    return true;
  }
}

registerProcessor('clouds-capture-processor', CloudsCaptureProcessor);
