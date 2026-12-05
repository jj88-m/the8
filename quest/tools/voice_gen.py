# Life Quest narrator clips — Kokoro af_heart. Run: python3 voice_gen.py <out_dir>  (needs kokoro-v1.0.onnx + voices-v1.0.bin in cwd)
import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro
out = sys.argv[1]
C = {
 'welcome': 'Welcome, hero. Your goals are now quests. Your habits are now stats. Let the adventure begin.',
 'levelup': 'Level up! You grow stronger.',
 'title': 'A new title is yours.',
 'quest_done': 'Quest complete. Well done.',
 'quest_accept': 'Quest accepted.',
 'boss_win': 'The boss has fallen. Victory is yours!',
 'boss_lose': 'The boss still stands. Learn from this, and strike again.',
 'gate_open': 'A new gate has opened.',
 'legend': 'Legendary quest complete. You have been accepted. The path of the oncologist begins.',
 'decay': 'Some of your stats are rusting. Train them today.',
 'achievement': 'Achievement unlocked.',
 'pb': 'New personal best!',
 'fortune': 'Fortune favors you today.',
 'raid': 'Weekly raid cleared. Wisdom gained.',
 'loot': 'Loot claimed. Enjoy your reward.',
 'party_join': 'A new hero has joined your party.',
 'time_up': 'Time!',
}
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')
for cid, text in C.items():
    mp3 = os.path.join(out, cid + '.mp3')
    if os.path.exists(mp3): continue
    s, sr = k.create(text, voice='af_heart', speed=1.0, lang='en-us'); sf.write('/tmp/_c.wav', s, sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_c.wav', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
json.dump(C, open(os.path.join(out, '_clips.json'), 'w'), indent=0)
print(len(C), 'clips')
