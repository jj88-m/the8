import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
NUM = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()
def word(n):
    if n <= 20: return NUM[n]
    return {2:"twenty",3:"thirty"}[n//10] + ("" if n%10==0 else " " + NUM[n%10])
C = {
 'cw_pull': 'Pull!', 'cw_push': 'Push!', 'cw_pushup': 'Push up!', 'cw_up': 'Up!', 'cw_standup': 'Stand up!', 'cw_drive': 'Drive up!',
 'cw_press': 'Press!', 'cw_lower': 'Lower slowly.', 'cw_slowdown': 'Slowly down.', 'cw_down': 'Down.', 'cw_sit': 'Sit down slowly.',
 'cw_hips': 'Hips back, lower.', 'cw_hipsfwd': 'Hips forward, stand tall.', 'cw_hold': 'Hold.', 'cw_squeeze': 'Squeeze.', 'cw_pause': 'Pause.',
 'cw_relax': 'Relax.', 'cw_head': 'Lower your head.', 'cw_shdown': 'Shoulders down.', 'cw_stepup': 'Step back up to the top.', 'cw_ready': 'Ready?',
 'su_bar': 'Hands on the bar.', 'su_bars': 'Hands on the bars.', 'su_floor': 'Hands on the floor, under your shoulders.', 'su_pike': 'Hips up, hands on the floor.',
 'su_stand': 'Stand tall, feet hip width apart.', 'su_split': 'Step into your split stance.', 'su_chair': 'Hands on the chair behind you.', 'su_jump': 'Jump up to the top.',
 'su_rows': 'Lie under the bars and grab them.', 'su_weights': 'Pick up your weights.',
 'more_2': 'Two more!', 'last_1': 'Last one!', 'set_great': 'Great set!',
}
for i in range(4, 9): C[f'n{i}'] = NUM[i].capitalize() + '.'
for n in range(1, 31): C[f'rp_{n}'] = f"That's {word(n)}."
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')
for cid, text in C.items():
    mp3 = os.path.join(out, cid + '.mp3')
    if os.path.exists(mp3): continue
    s, sr = k.create(text, voice='af_heart', speed=1.1, lang='en-us'); sf.write('/tmp/_c.wav', s, sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_c.wav', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
json.dump(C, open(os.path.join(out, '_coach.json'), 'w'), indent=0)
print(len(C), 'coach clips')
