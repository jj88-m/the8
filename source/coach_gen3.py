import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
C = {
 "cooldown_start": "Cool-down time. Slow stretches, and breathe easy.",
 "recover_start": "Recovery day. Gentle stretches now, then an easy twenty to thirty minute walk.",
 "mini_start": "Duty mini set. About ten minutes, easy pace. Stop anytime you get called.",
 "stretch_done": "All done. Nice work. Drink some water.",
 "next_cd-chest": "Next: chest opener.",
 "cue_cd-chest": "Clasp your hands behind you. Lift your chest and squeeze your shoulder blades. Breathe slowly.",
 "next_cd-lat": "Next: lat and shoulder stretch.",
 "cue_cd-lat": "Hands on the chair, arms straight. Push your hips back and let your chest sink.",
 "next_cd-quad": "Next: standing quad stretch. Each side.",
 "cue_cd-quad": "Hold the wall. Pull your heel to your bottom, knees together, hips forward.",
 "next_cd-ham": "Next: hamstring stretch. Each side.",
 "cue_cd-ham": "Front heel down, leg straight. Hinge at the hips with a flat back until you feel the back of the leg.",
 "next_cd-hip": "Next: kneeling hip-flexor stretch. Each side.",
 "cue_cd-hip": "Back knee down. Squeeze that glute and shift your hips forward. Stay tall.",
 "next_cd-calf": "Next: wall calf stretch. Each side.",
 "cue_cd-calf": "Hands on the wall, back leg straight, heel pressed down. Lean in gently."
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
