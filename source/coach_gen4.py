import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
C = {
 "or_start": "After a long case. Five minutes for your neck, upper back and lower back.",
 "next_or-chin": "Next: chin tucks.",
 "cue_or-chin": "Glide your head straight back, making a double chin. Hold two seconds, release, repeat.",
 "next_or-roll": "Next: shoulder rolls and arm circles.",
 "cue_or-roll": "Roll your shoulders back and down, then make big slow arm circles.",
 "next_or-ext": "Next: standing back extension.",
 "cue_or-ext": "Hands on your lower back. Gently lean back and look up a little. Breathe."
}
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')
for cid, text in C.items():
    mp3 = os.path.join(out, cid + '.mp3')
    if os.path.exists(mp3): continue
    s, sr = k.create(text, voice='af_heart', speed=1.1, lang='en-us'); sf.write('/tmp/_c.wav', s, sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_c.wav', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
old = json.load(open(os.path.join(out, '_coach.json'))); old.update(C)
json.dump(old, open(os.path.join(out, '_coach.json'), 'w'), indent=0)
print(len(C), 'new clips')
