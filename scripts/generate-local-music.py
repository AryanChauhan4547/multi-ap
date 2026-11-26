"""Generate instrumental audio with the locally cached MusicGen Small checkpoint."""
import argparse
import sys
import wave

import torch
from transformers import AutoProcessor, MusicgenForConditionalGeneration

parser = argparse.ArgumentParser()
parser.add_argument("output")
parser.add_argument("seconds", type=int, choices=range(5, 31))
parser.add_argument("--download", action="store_true")
args = parser.parse_args()
prompt = sys.stdin.read()
checkpoint = "facebook/musicgen-small"

torch.set_num_threads(4)
processor = AutoProcessor.from_pretrained(checkpoint, local_files_only=not args.download)
model = MusicgenForConditionalGeneration.from_pretrained(
    checkpoint, local_files_only=not args.download
)
inputs = processor(text=[prompt], padding=True, return_tensors="pt")
with torch.inference_mode():
    audio = model.generate(**inputs, max_new_tokens=args.seconds * 50 + 4)

sample_rate = model.config.audio_encoder.sampling_rate
samples = audio[0, 0, :args.seconds * sample_rate]
with wave.open(args.output, "wb") as output:
    output.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
    output.writeframes((samples.clamp(-1, 1) * 32767).to(torch.int16).numpy().tobytes())
