import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
C = {
 'h_10': 'Ten seconds.', 'h_20': 'Twenty seconds.', 'h_30': 'Thirty seconds.', 'h_40': 'Forty seconds.', 'h_50': 'Fifty seconds.', 'h_60': 'One minute.',
 'h_half': 'Halfway there.', 'h_tight': 'Stay tight. Keep breathing.', 'h_5more': 'Five more seconds.', 'h_target': 'Target reached! Keep going if you can.',
 'w_half': 'Halfway. Keep it smooth.', 'w_easy': 'Nice and easy. Warm up those joints.',
 'br_in': 'Breathe in as you lower.', 'br_push': 'Breathe out as you push.', 'br_pull': 'Breathe out as you pull.', 'br_stand': 'Breathe out as you stand.',
 'co_stop': 'Good effort. Logging it.', 'co_logged': 'Logged. Time to rest.',
 'tip_pullup_1': 'Tip: start every rep from a full hang, shoulders pulled down.', 'tip_pullup_2': 'Tip: no swinging. Keep your legs still.',
 'tip_row_1': 'Tip: keep your body straight, like a plank.', 'tip_row_2': 'Tip: pull your chest to the bar, elbows close to your sides.',
 'tip_pushup_1': 'Tip: keep a straight line from your head to your heels.', 'tip_pushup_2': 'Tip: elbows at about forty five degrees, not flared out.',
 'tip_dip_1': 'Tip: lean slightly forward and keep your shoulders down.', 'tip_dip_2': 'Tip: lower until your upper arms are level. No deeper if it hurts.',
 'tip_pike_1': 'Tip: hips high, look back at your feet.', 'tip_pike_2': 'Tip: lower your head in front of your hands, like a triangle.',
 'tip_squat_1': 'Tip: knees follow your toes.', 'tip_squat_2': 'Tip: heels down, chest up.',
 'tip_split_1': 'Tip: keep your front heel down and your body tall.', 'tip_split_2': 'Tip: lower straight down, back knee toward the floor.',
 'tip_rdl_1': 'Tip: push your hips back and keep your back flat.', 'tip_rdl_2': 'Tip: soft knees. Keep the weight close to your legs.',
 'pain_easier': 'Let\'s switch to an easier version. Stop if the pain is sharp.',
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
