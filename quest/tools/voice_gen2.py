# Life Quest morning briefing + witness clips — Kokoro af_heart. Run from the folder with the Kokoro model files:
#   python3 voice_gen2.py <out_dir>
import os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = {2: 'twenty', 3: 'thirty', 4: 'forty', 5: 'fifty', 6: 'sixty'}
def word(n): return ONES[n] if n < 20 else TENS[n // 10] + ('' if n % 10 == 0 else ' ' + ONES[n % 10])
C = {
 'mb_morning': 'Good morning.',
 'mb_duty': 'Today is a duty day. Stay safe, and check in when you arrive at the hospital.',
 'mb_post': 'You are coming off duty. Rest, stretch, and take an easy walk.',
 'mb_free': 'Today is a free day. Train hard, and study well.',
 'mb_rust': 'These stats are starting to rust:',
 'mb_norust': 'None of your stats are rusting. Nice work.',
 'mb_streak': 'Your streak is',
 'mb_days': 'days.',
 'n_many': 'over sixty',
 'mb_witness': 'Your party is waiting for you to witness something.',
 'mb_boss': 'A boss fight is due this month.',
 'mb_weekly': 'Your weekly boss is still standing.',
 'mb_main': 'Your main quest: the path of the oncologist.',
 'mb_end': "Let's make today count.",
 'witness_ask': 'Your party needs a witness. Did you see it happen?',
 'st_STR': 'Strength.', 'st_INT': 'Intelligence.', 'st_DEX': 'Dexterity.', 'st_AGI': 'Agility.',
 'st_CHA': 'Charisma.', 'st_VIT': 'Vitality.', 'st_WIS': 'Wisdom.', 'st_LUK': 'Luck.',
}
for n in range(1, 61): C[f'n_{n}'] = word(n)
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')
for cid, text in C.items():
    mp3 = os.path.join(out, cid + '.mp3')
    if os.path.exists(mp3): continue
    s, sr = k.create(text, voice='af_heart', speed=1.0, lang='en-us'); sf.write('/tmp/_c.wav', s, sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_c.wav', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.25', '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
print(len(C), 'clips')
